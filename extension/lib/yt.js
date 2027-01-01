// YouTube data client. Runs in the service worker; other surfaces reach it through lib/rpc.js.
import * as P from './parse.js';
import { get } from './store.js';
import { isoDuration, median, parseTarget } from './format.js';

const HOUR = 36e5;
const CLIENT = { clientName: 'WEB', clientVersion: '2.20261215.01.00', hl: 'en' };
/** YouTube's current web version, read from YouTube itself each day so this never goes out of date. */
export const webVersion = () => cached('ver', 24 * HOUR, async () => {
  const t = await fetch('https://www.youtube.com/sw.js_data', { credentials: 'omit', signal: AbortSignal.timeout(8000) }).then((r) => (r.ok ? r.text() : ''), () => '');
  const v = t.match(/\b2\.20\d{6}\.\d{2}\.\d{2}\b/)?.[0];
  return v && v > CLIENT.clientVersion ? v : CLIENT.clientVersion;
});

/* ---- request queue and cache ---- */
let active = 0;
const waiting = [];
async function slot(fn) {
  if (active >= 4) await new Promise((r) => waiting.push(r));
  active++;
  try { return await fn(); } finally { active--; waiting.shift()?.(); }
}
const inflight = new Map();
export async function cached(key, ttl, fn) {
  const k = 'c:' + key;
  const hit = (await chrome.storage.local.get(k))[k];
  if (hit && Date.now() - hit.t < ttl) return hit.v;
  if (inflight.has(k)) return inflight.get(k);
  const p = fn().then(async (v) => {
    if (v != null) await chrome.storage.local.set({ [k]: { t: Date.now(), ttl, v } });
    return v;
  }).catch((e) => { if (e.limited && hit) return hit.v; throw e; }) // older results beat none while searches are paused
    .finally(() => inflight.delete(k));
  inflight.set(k, p);
  return p;
}
export async function pruneCache(all = false) {
  const data = await chrome.storage.local.get(null);
  const dead = Object.keys(data).filter((k) => k.startsWith('c:') && (all || Date.now() - data[k].t > data[k].ttl));
  if (dead.length) await chrome.storage.local.remove(dead);
  return dead.length;
}

async function request(url, opts = {}, tries = 2) {
  let res;
  try {
    res = await slot(() => fetch(url, { credentials: 'omit', signal: AbortSignal.timeout(20000), ...opts }));
  } catch (e) {
    // Wait before retrying, or a split-second network drop uses up every try.
    if (tries > 0) { await new Promise((r) => setTimeout(r, 500 * (3 - tries) ** 2)); return request(url, opts, tries - 1); }
    throw new Error(e.name === 'TimeoutError' ? 'YouTube took too long to answer. Try again.' : "Couldn't reach YouTube. Check your connection and try again.");
  }
  if (res.ok) return res;
  if (res.status === 429 || res.status >= 500) {
    if (tries > 0) { await new Promise((r) => setTimeout(r, 900 * (3 - tries))); return request(url, opts, tries - 1); }
    throw Object.assign(new Error(res.status === 429 ? 'YouTube is asking us to slow down. Wait a minute and try again.' : `YouTube had a problem (${res.status}). Try again shortly.`), { status: res.status });
  }
  throw Object.assign(new Error(`YouTube refused the request (${res.status}).`), { status: res.status });
}
async function tube(endpoint, body) {
  const { region } = await get('settings'), clientVersion = await webVersion();
  const res = await request(`https://www.youtube.com/youtubei/v1/${endpoint}?prettyPrint=false`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ context: { client: { ...CLIENT, clientVersion, gl: region || 'US' } }, ...body }),
  });
  return res.json();
}
// YouTube blocks searches from a connection that sends too many. Asking again keeps the block going, so stop for a while.
const PAUSE = 15 * 60e3;
const limited = (until) => Object.assign(new Error(`YouTube has paused searches from your internet connection because there were a lot in a short time. This clears by itself. You can try again in ${Math.max(1, Math.ceil((until - Date.now()) / 60e3))} min. Channel and video pages still work.`), { limited: true });
async function searchCall(body) {
  const { searchPause = 0 } = await chrome.storage.session.get('searchPause');
  if (Date.now() < searchPause) throw limited(searchPause);
  try { return await tube('search', body); } catch (e) {
    if (e.status !== 403 && e.status !== 429) throw e;
    const until = Date.now() + PAUSE;
    await chrome.storage.session.set({ searchPause: until });
    throw limited(until);
  }
}
async function dataApi(path, params) {
  const { dataApiKey } = await get('settings');
  const res = await slot(() => fetch(`https://www.googleapis.com/youtube/v3/${path}?${new URLSearchParams({ ...params, key: dataApiKey })}`));
  const json = await res.json();
  if (!res.ok) throw new Error(json.error?.message || `YouTube Data API error ${res.status}`);
  return json;
}

/* ---- official API as a backup ----
 * With a free Data API key, these take over when YouTube's own pages refuse, change or come back empty. */
const ageOf = (d) => Math.max((Date.now() - new Date(d)) / HOUR, 0.1);
const words = (h) => (h < 24 ? `${Math.max(1, Math.round(h))} hours ago` : h < 24 * 60 ? `${Math.round(h / 24)} days ago` : h < 8766 ? `${Math.round(h / 730.5)} months ago` : `${Math.round(h / 8766)} years ago`);
const hasKey = async () => !!(await get('settings')).dataApiKey;
async function backup(main, official) {
  let out, err;
  try { out = await main(); } catch (e) { err = e; }
  const empty = !err && (out == null || (Array.isArray(out.videos) && !out.videos.length && !out.shorts?.length && !out.channels?.length));
  if ((!err && !empty) || !(await hasKey())) { if (err) throw err; return out; }
  try { return await official(); } catch (e) { if (err) throw Object.assign(new Error(`${err.message} The official API didn't work either: ${e.message}`), { limited: err.limited }); return out; }
}
async function apiVideos(ids) {
  const out = [];
  for (let i = 0; i < ids.length; i += 50) {
    const j = await dataApi('videos', { part: 'snippet,statistics,contentDetails,liveStreamingDetails', id: ids.slice(i, i + 50).join(',') });
    out.push(...j.items.map((x) => {
      const ageHours = ageOf(x.snippet.publishedAt), views = +x.statistics.viewCount || 0;
      return {
        id: x.id, title: x.snippet.title, channel: x.snippet.channelTitle, channelId: x.snippet.channelId, description: x.snippet.description,
        tags: x.snippet.tags || [], publishedAt: x.snippet.publishedAt, ageHours, ageText: words(ageHours), views, vph: views / Math.max(ageHours, 1),
        likes: x.statistics.likeCount != null ? +x.statistics.likeCount : null, comments: +x.statistics.commentCount || 0, seconds: isoDuration(x.contentDetails.duration), live: x.snippet.liveBroadcastContent === 'live', streamed: !!x.liveStreamingDetails?.actualEndTime,
      };
    }));
  }
  return out;
}
async function apiSearch(q, filter) {
  const { region } = await get('settings'), days = { week: 7, weekTop: 7, month: 30, monthTop: 30, yearTop: 365 }[filter];
  const j = await dataApi('search', { part: 'snippet', q, maxResults: 50, regionCode: region || 'US', type: filter === 'channels' ? 'channel' : 'video', order: /Top$/.test(filter) ? 'viewCount' : 'relevance', ...(days && { publishedAfter: new Date(Date.now() - days * 864e5).toISOString() }) });
  if (filter === 'channels') return { videos: [], shorts: [], channels: j.items.map((x) => ({ id: x.id.channelId, title: x.snippet.title, handle: '', subs: null, avatar: x.snippet.thumbnails?.default?.url || '' })), total: null };
  const byId = new Map((await apiVideos(j.items.map((x) => x.id.videoId))).map((v) => [v.id, v]));
  return { videos: j.items.map((x) => byId.get(x.id.videoId)).filter(Boolean).map((v) => ({ ...v, verified: false })), shorts: [], channels: [], total: j.pageInfo?.totalResults || null, official: true };
}
async function apiChannel(id, pages) {
  const c = (await dataApi('channels', { part: 'snippet,statistics,contentDetails,brandingSettings', id })).items?.[0];
  if (!c) throw new Error("This channel doesn't exist or is unavailable.");
  const ids = [];
  let token = '';
  for (let i = 0; i < pages; i++) { const j = await dataApi('playlistItems', { part: 'contentDetails', playlistId: c.contentDetails.relatedPlaylists.uploads, maxResults: 50, ...(token && { pageToken: token }) }); ids.push(...j.items.map((x) => x.contentDetails.videoId)); token = j.nextPageToken; if (!token) break; }
  const all = (await apiVideos(ids)).map(({ description, tags, ...v }) => v), isShort = (v) => v.seconds != null && v.seconds <= 60, d = c.snippet.description || '';
  return { id, title: c.snippet.title, description: d, fullDescription: d, handle: c.snippet.customUrl || '', subs: c.statistics.hiddenSubscriberCount ? null : +c.statistics.subscriberCount, totalViews: +c.statistics.viewCount, videoCount: +c.statistics.videoCount, avatar: c.snippet.thumbnails?.medium?.url || '', keywords: P.parseKeywords(c.brandingSettings?.channel?.keywords), banner: !!c.brandingSettings?.image?.bannerExternalUrl, tabs: ['Videos'], country: c.snippet.country || '', joined: c.snippet.publishedAt, links: null, videos: all.filter((v) => !isShort(v)), shorts: all.filter(isShort).map((v) => ({ ...v, short: true })), hasMore: !!token, official: true };
}

/* ---- public methods ---- */
export async function suggest(q) {
  const { region } = await get('settings');
  return cached(`sg:${region}:${q.toLowerCase()}`, 24 * HOUR, async () => {
    const r = await request(`https://suggestqueries-clients6.youtube.com/complete/search?client=youtube&ds=yt&hl=en&gl=${region}&q=${encodeURIComponent(q)}`);
    return P.parseSuggest(await r.text());
  });
}

const FILTERS = { any: 'EgIQAQ==', week: 'EgQIAxAB', month: 'EgQIBBAB', weekTop: 'CAMSBAgDEAE=', monthTop: 'CAMSBAgEEAE=', yearTop: 'CAMSBAgFEAE=', channels: 'EgIQAg==' };
export async function search(q, filter = 'any', pages = 1) {
  const { region } = await get('settings');
  return cached(`s:${region}:${filter}:${pages}:${q.toLowerCase()}`, 6 * HOUR, () => backup(async () => {
    const first = P.parseSearch(await searchCall({ query: q, params: FILTERS[filter] }));
    let token = first.continuation;
    for (let i = 1; i < pages && token; i++) {
      const more = P.parseSearch(await searchCall({ continuation: token }));
      const have = new Set(first.videos.map((v) => v.id));
      first.videos.push(...more.videos.filter((v) => !have.has(v.id)));
      token = more.continuation;
    }
    delete first.continuation;
    return first;
  }, () => apiSearch(q, filter)));
}

export async function resolve(input) {
  const t = typeof input === 'string' ? parseTarget(input) : input;
  if (!t) throw new Error('Enter a channel link, @handle or name.');
  if (t.type === 'channel' && t.id) return t.id;
  if (t.type === 'video') return (await video(t.id)).channelId;
  if (t.type === 'channel') {
    return cached(`r:${t.handle.toLowerCase()}`, 720 * HOUR, async () => {
      const j = await tube('navigation/resolve_url', { url: `https://www.youtube.com/${t.handle}` }).catch(() => null);
      const id = j?.endpoint?.browseEndpoint?.browseId;
      if (!id?.startsWith('UC')) throw new Error(`No channel found at ${t.handle}.`);
      return id;
    });
  }
  const hit = (await search(t.q, 'channels')).channels[0];
  if (!hit) throw new Error(`No channel found for "${t.q}".`);
  return hit.id;
}

/** Full details for one video: stats, tags, description, publish time. */
export function video(id) {
  return cached(`v:${id}`, 1 * HOUR, () => backup(async () => {
    const v = P.parsePlayer(await tube('player', { videoId: id }));
    if (!v) throw new Error("This video is private, removed, or doesn't exist.");
    return v;
  }, async () => { const v = (await apiVideos([id]))[0]; if (!v) throw new Error("This video is private, removed, or doesn't exist."); return v; }));
}
/** Extra context from the watch page: heatmap, chapters, subscriber count. */
export const watch = (id) => cached(`w:${id}`, 6 * HOUR, async () => P.parseNext(await tube('next', { videoId: id })));

/** Details for many videos. One Data API call per 50 when a key is set, otherwise one request each. */
export async function videos(ids) {
  if (await hasKey()) { const a = await apiVideos(ids).catch(() => null); if (a) return a; }
  const r = await Promise.allSettled(ids.map(video));
  return r.filter((x) => x.status === 'fulfilled').map((x) => x.value);
}

const TAB = { videos: 'EgZ2aWRlb3PyBgQKAjoA', shorts: 'EgZzaG9ydHPyBgUKA5oBAA==' };
/** Channel profile plus its latest uploads. `pages` of 30 videos each. */
export async function channel(input, pages = 1) {
  const id = await resolve(input);
  return cached(`ch:${id}:${pages}`, 6 * HOUR, async () => medians(await backup(async () => {
    const json = await tube('browse', { browseId: id, params: TAB.videos });
    const ch = P.parseChannel(json);
    if (!ch) throw new Error("This channel doesn't exist or is unavailable.");
    const list = P.parseVideoList(json);
    const [about, recent, shorts] = await Promise.all([
      ch.aboutToken ? tube('browse', { continuation: ch.aboutToken }).then(P.parseAbout).catch(() => ({})) : {},
      feed(id).catch(() => []),
      ch.tabs.includes('Shorts') ? tube('browse', { browseId: id, params: TAB.shorts }).then((j) => P.parseVideoList(j).videos).catch(() => []) : [],
    ]);
    let token = ch.tabs.includes('Videos') ? list.continuation : null;
    let vids = ch.tabs.includes('Videos') ? list.videos.filter((v) => !v.short) : [];
    for (let i = 1; i < pages && token; i++) {
      const more = P.parseVideoList(await tube('browse', { continuation: token }));
      vids.push(...more.videos);
      token = more.continuation;
    }
    // The feed has exact numbers for recent uploads; lay them over the rounded ones.
    const exact = new Map(recent.map((v) => [v.id, v]));
    const overlay = (v) => { const e = exact.get(v.id); return e ? { ...v, views: e.views, likes: e.likes, publishedAt: e.publishedAt, ageHours: e.ageHours, vph: e.vph } : v; };
    vids = vids.filter((v) => !v.upcoming).map(overlay);
    delete ch.aboutToken;
    return { ...ch, ...about, videos: vids, shorts: shorts.map(overlay), hasMore: !!token };
  }, () => apiChannel(id, pages))));
}
function medians(ch) {
  const settled = (a) => a.filter((v) => !v.live && (v.ageHours == null || v.ageHours > 72)).slice(0, 30).map((v) => v.views);
  ch.medianViews = median(settled(ch.videos)) ?? median(ch.videos.map((v) => v.views));
  ch.medianShortViews = median(settled(ch.shorts));
  return ch;
}
export const feed = async (id) => P.parseFeed(await (await request(`https://www.youtube.com/feeds/videos.xml?channel_id=${id}`)).text());

/** What a country is searching for today, from Google Trends' public feed. */
export const trends = (region) => cached(`tr:${region}`, HOUR / 2, async () => {
  const res = await fetch(`https://trends.google.com/trending/rss?geo=${encodeURIComponent(region)}`, { credentials: 'omit', signal: AbortSignal.timeout(15000) }).catch(() => { throw new Error("Couldn't reach Google Trends. Check your connection and try again."); });
  if (!res.ok) throw new Error(`Google Trends isn't answering for this country right now (${res.status}).`);
  return P.parseTrends(await res.text());
});

/** Just the typical-views baseline, kept for a day. Used by the badges on cards. */
export const baseline = (id) => cached(`b:${id}`, 24 * HOUR, async () => {
  const json = await tube('browse', { browseId: id, params: TAB.videos });
  const vids = P.parseVideoList(json).videos.filter((v) => !v.short && !v.live && !v.upcoming);
  const old = vids.filter((v) => v.ageHours > 72);
  return { median: median((old.length >= 3 ? old : vids).map((v) => v.views)), n: vids.length, subs: P.parseChannel(json)?.subs ?? null };
});

export async function comments(id, max = 200, newest = false) {
  return cached(`cm:${id}:${max}:${newest}`, 2 * HOUR, async () => {
    let token = (await watch(id)).commentToken;
    if (!token) return { total: 0, comments: [], disabled: true };
    let first = P.parseComments(await tube('next', { continuation: token }));
    if (newest && first.newestToken) first = { ...P.parseComments(await tube('next', { continuation: first.newestToken })), total: first.total };
    const all = first.comments;
    token = first.continuation;
    while (token && all.length < max) {
      const more = P.parseComments(await tube('next', { continuation: token }));
      if (!more.comments.length) break;
      all.push(...more.comments);
      token = more.continuation;
    }
    return { total: first.total, comments: all.slice(0, max) };
  });
}
/** Position of a video for a keyword in neutral search results. null = not in the results we checked. */
export async function rank(keyword, videoId, pages = 3) {
  const { videos } = await search(keyword, 'any', pages);
  const i = videos.findIndex((v) => v.id === videoId);
  return { pos: i < 0 ? null : i + 1, checked: videos.length };
}
/** Fetch a thumbnail as a data URL so canvases can read its pixels. */
export async function image(url) {
  if (!/^https:\/\/i\.ytimg\.com\//.test(url)) throw new Error('Unsupported image address.');
  const blob = await (await request(url)).blob();
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let s = '';
  for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return `data:${blob.type};base64,${btoa(s)}`;
}
