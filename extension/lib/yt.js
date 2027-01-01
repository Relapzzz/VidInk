// YouTube data client. Runs in the service worker; other surfaces reach it through lib/rpc.js.
import * as P from './parse.js';
import { get } from './store.js';
import { isoDuration, median, parseTarget } from './format.js';

const HOUR = 36e5;
const CLIENT = { clientName: 'WEB', clientVersion: '2.20261215.01.00', hl: 'en' };

/* ---- request queue and cache ---- */
let active = 0;
const waiting = [];
async function slot(fn) {
  if (active >= 4) await new Promise((r) => waiting.push(r));
  active++;
  try { return await fn(); } finally { active--; waiting.shift()?.(); }
}
const inflight = new Map();
async function cached(key, ttl, fn) {
  const k = 'c:' + key;
  const hit = (await chrome.storage.local.get(k))[k];
  if (hit && Date.now() - hit.t < ttl) return hit.v;
  if (inflight.has(k)) return inflight.get(k);
  const p = fn().then(async (v) => {
    if (v != null) await chrome.storage.local.set({ [k]: { t: Date.now(), ttl, v } });
    return v;
  }).finally(() => inflight.delete(k));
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
    if (tries > 0) return request(url, opts, tries - 1);
    throw new Error(e.name === 'TimeoutError' ? 'YouTube took too long to answer. Try again.' : "Couldn't reach YouTube. Check your connection and try again.");
  }
  if (res.ok) return res;
  if (res.status === 429 || res.status >= 500) {
    if (tries > 0) { await new Promise((r) => setTimeout(r, 900 * (3 - tries))); return request(url, opts, tries - 1); }
    throw new Error(res.status === 429 ? 'YouTube is asking us to slow down. Wait a minute and try again.' : `YouTube had a problem (${res.status}). Try again shortly.`);
  }
  throw Object.assign(new Error(`YouTube refused the request (${res.status}).`), { status: res.status });
}
async function tube(endpoint, body) {
  const { region } = await get('settings');
  const res = await request(`https://www.youtube.com/youtubei/v1/${endpoint}?prettyPrint=false`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ context: { client: { ...CLIENT, gl: region || 'US' } }, ...body }),
  });
  return res.json();
}
async function dataApi(path, params) {
  const { dataApiKey } = await get('settings');
  const res = await slot(() => fetch(`https://www.googleapis.com/youtube/v3/${path}?${new URLSearchParams({ ...params, key: dataApiKey })}`));
  const json = await res.json();
  if (!res.ok) throw new Error(json.error?.message || `YouTube Data API error ${res.status}`);
  return json;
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
  return cached(`s:${region}:${filter}:${pages}:${q.toLowerCase()}`, 6 * HOUR, async () => {
    const first = P.parseSearch(await tube('search', { query: q, params: FILTERS[filter] }));
    let token = first.continuation;
    for (let i = 1; i < pages && token; i++) {
      const more = P.parseSearch(await tube('search', { continuation: token }));
      const have = new Set(first.videos.map((v) => v.id));
      first.videos.push(...more.videos.filter((v) => !have.has(v.id)));
      token = more.continuation;
    }
    delete first.continuation;
    return first;
  });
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
  return cached(`v:${id}`, 1 * HOUR, async () => {
    const v = P.parsePlayer(await tube('player', { videoId: id }));
    if (!v) throw new Error("This video is private, removed, or doesn't exist.");
    return v;
  });
}
/** Extra context from the watch page: heatmap, chapters, subscriber count. */
export const watch = (id) => cached(`w:${id}`, 6 * HOUR, async () => P.parseNext(await tube('next', { videoId: id })));

/** Details for many videos. One Data API call per 50 when a key is set, otherwise one request each. */
export async function videos(ids) {
  const { dataApiKey } = await get('settings');
  if (dataApiKey) {
    const out = [];
    for (let i = 0; i < ids.length; i += 50) {
      const j = await dataApi('videos', { part: 'snippet,statistics,contentDetails', id: ids.slice(i, i + 50).join(',') });
      out.push(...j.items.map((x) => {
        const ageHours = (Date.now() - new Date(x.snippet.publishedAt)) / 36e5, views = +x.statistics.viewCount || 0;
        return {
          id: x.id, title: x.snippet.title, channel: x.snippet.channelTitle, channelId: x.snippet.channelId, description: x.snippet.description,
          tags: x.snippet.tags || [], publishedAt: x.snippet.publishedAt, ageHours, views, vph: views / Math.max(ageHours, 1),
          likes: x.statistics.likeCount != null ? +x.statistics.likeCount : null, comments: +x.statistics.commentCount || 0, seconds: isoDuration(x.contentDetails.duration),
        };
      }));
    }
    return out;
  }
  const r = await Promise.allSettled(ids.map(video));
  return r.filter((x) => x.status === 'fulfilled').map((x) => x.value);
}

const TAB = { videos: 'EgZ2aWRlb3PyBgQKAjoA', shorts: 'EgZzaG9ydHPyBgUKA5oBAA==' };
/** Channel profile plus its latest uploads. `pages` of 30 videos each. */
export async function channel(input, pages = 1) {
  const id = await resolve(input);
  return cached(`ch:${id}:${pages}`, 6 * HOUR, async () => {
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
    const settled = (a) => a.filter((v) => !v.live && (v.ageHours == null || v.ageHours > 72)).slice(0, 30).map((v) => v.views);
    const out = { ...ch, ...about, videos: vids, shorts: shorts.map(overlay), hasMore: !!token };
    out.medianViews = median(settled(vids)) ?? median(vids.map((v) => v.views));
    out.medianShortViews = median(settled(shorts));
    return out;
  });
}
export const feed = async (id) => P.parseFeed(await (await request(`https://www.youtube.com/feeds/videos.xml?channel_id=${id}`)).text());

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
