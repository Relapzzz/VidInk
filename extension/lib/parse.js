// Pure parsers for YouTube's web responses. No network, no chrome.*: fully unit-testable.
import { parseCount, parseAge, parseDuration } from './format.js';
import { keywords } from './words.js';

/** Collect every value stored under `key`, anywhere in the tree. */
export function findAll(o, key, out = []) {
  if (o && typeof o === 'object') {
    for (const k in o) {
      if (k === key) out.push(o[k]);
      findAll(o[k], key, out);
    }
  }
  return out;
}
export const findFirst = (o, key) => {
  if (!o || typeof o !== 'object') return undefined;
  if (key in o) return o[key];
  for (const k in o) {
    const r = findFirst(o[k], key);
    if (r !== undefined) return r;
  }
  return undefined;
};
export const text = (t) => (typeof t === 'string' ? t : t?.simpleText ?? t?.content ?? t?.runs?.map((r) => r.text).join('') ?? '');
const https = (u) => (u?.startsWith('//') ? 'https:' + u : u || '');
export const thumb = (id, size = 'mqdefault') => `https://i.ytimg.com/vi/${id}/${size}.jpg`;

const withVelocity = (v) => {
  v.vph = v.views != null && v.ageHours ? v.views / Math.max(v.ageHours, 1) : null;
  return v;
};

export function parseVideoRenderer(r) {
  const channel = r.ownerText || r.longBylineText || r.shortBylineText;
  const ageText = text(r.publishedTimeText);
  return withVelocity({
    id: r.videoId,
    title: text(r.title),
    channel: text(channel),
    channelId: channel?.runs?.[0]?.navigationEndpoint?.browseEndpoint?.browseId || '',
    avatar: https(findFirst(r.channelThumbnailSupportedRenderers, 'thumbnails')?.[0]?.url),
    verified: !!r.ownerBadges?.some((b) => /VERIFIED/.test(b.metadataBadgeRenderer?.style)),
    views: parseCount(text(r.viewCountText)),
    ageText,
    ageHours: parseAge(ageText),
    seconds: parseDuration(text(r.lengthText)),
    live: /watching/i.test(text(r.viewCountText)),
    streamed: /^streamed/i.test(ageText),
    snippet: text(r.detailedMetadataSnippets?.[0]?.snippetText),
  });
}

export function parseLockup(l) {
  if (!l.contentId || (l.contentType && !/VIDEO|SHORT/.test(l.contentType))) return null;
  const meta = l.metadata?.lockupMetadataViewModel;
  const parts = (meta?.metadata?.contentMetadataViewModel?.metadataRows || []).flatMap((r) => r.metadataParts || []).map((p) => text(p.text));
  const badges = findAll(l.contentImage, 'thumbnailBadgeViewModel').map((b) => b.text);
  const viewsText = parts.find((p) => /view|watching/i.test(p));
  const ageText = parts.find((p) => /ago/i.test(p)) || '';
  return withVelocity({
    id: l.contentId,
    title: text(meta?.title),
    views: parseCount(viewsText),
    ageText,
    ageHours: parseAge(ageText),
    seconds: parseDuration(badges.find((b) => /^\d+:\d/.test(b || ''))),
    live: /watching/i.test(viewsText || ''),
    streamed: /^streamed/i.test(ageText),
    upcoming: badges.some((b) => /upcoming|premiere/i.test(b || '')),
  });
}

/** Channel name and ID from a card in the newer format. */
export function lockupChannel(l) {
  const id = findAll(l, 'browseId').find((b) => /^UC[\w-]{22}$/.test(b)) || '';
  const first = text(l.metadata?.lockupMetadataViewModel?.metadata?.contentMetadataViewModel?.metadataRows?.[0]?.metadataParts?.[0]?.text);
  return { channelId: id, channel: /\bviews?\b|\bago\b/i.test(first) ? '' : first };
}

export function parseShort(s) {
  const id = s.onTap?.innertubeCommand?.reelWatchEndpoint?.videoId || s.entityId?.replace('shorts-shelf-item-', '');
  const row = (s.overlayMetadata?.secondRow?.metadataParts || []).map((p) => text(p.text)).join(' ') || text(s.overlayMetadata?.secondaryText);
  return withVelocity({ id, title: text(s.overlayMetadata?.primaryText), views: parseCount(row), ageText: '', ageHours: parseAge(row), seconds: null, short: true });
}

export function parseSearch(json) {
  const seen = new Set();
  const once = (v) => v?.id && v.title && !seen.has(v.id) && seen.add(v.id);
  let videos = findAll(json, 'videoRenderer').map(parseVideoRenderer).filter(once);
  // YouTube is moving its pages to a newer card format. Read that too, so search survives the switch.
  if (!videos.length) videos = findAll(json, 'lockupViewModel').map((l) => { const v = parseLockup(l); return v && { ...v, ...lockupChannel(l), verified: false }; }).filter(once);
  return {
    videos,
    shorts: findAll(json, 'shortsLockupViewModel').map(parseShort),
    channels: findAll(json, 'channelRenderer').map((c) => {
      // YouTube swapped these two fields, so look for the text that says "subscribers".
      const a = text(c.subscriberCountText), b = text(c.videoCountText);
      const subs = [a, b].find((t) => /subscriber/i.test(t));
      return { id: c.channelId, title: text(c.title), handle: [a, b].find((t) => t.startsWith('@')) || '', subs: parseCount(subs), avatar: https(c.thumbnail?.thumbnails?.at(-1)?.url) };
    }),
    total: +json.estimatedResults || null,
    continuation: lastContinuation(json),
  };
}

export function lastContinuation(json) {
  return findAll(json, 'continuationItemRenderer').map((c) => findFirst(c, 'continuationCommand')?.token).filter(Boolean).at(-1) || null;
}

export function parsePlayer(json) {
  const v = json.videoDetails, m = json.microformat?.playerMicroformatRenderer;
  if (!v) return null;
  const publishedAt = m?.publishDate || m?.uploadDate || null;
  const ageHours = publishedAt ? Math.max((Date.now() - new Date(publishedAt)) / 36e5, 0.1) : null;
  return withVelocity({
    id: v.videoId,
    title: v.title,
    channel: v.author,
    channelId: v.channelId,
    description: text(m?.description) || v.shortDescription || '',
    tags: v.keywords || [],
    views: +v.viewCount || 0,
    likes: m?.likeCount != null ? +m.likeCount : null,
    seconds: +v.lengthSeconds || null,
    category: m?.category || '',
    publishedAt,
    ageHours,
    live: !!v.isLiveContent,
    short: !!m?.isShortsEligible || /\/shorts\//.test(m?.canonicalUrl || ''),
    familySafe: m?.isFamilySafe ?? null,
    countries: m?.availableCountries?.length ?? null,
    unlisted: !!m?.isUnlisted,
  });
}

export function parseNext(json) {
  const owner = findFirst(json, 'videoOwnerRenderer');
  const heat = findAll(json, 'macroMarkersListEntity').find((m) => /HEATMAP/.test(m.markersList?.markerType))?.markersList?.markers;
  const section = findAll(json, 'itemSectionRenderer').find((s) => s.sectionIdentifier === 'comment-item-section');
  const likes = findFirst(json, 'likeCountEntity');
  const related = findAll(json, 'lockupViewModel').map(parseLockup).filter((v) => v?.title);
  const descPanel = findFirst(json, 'structuredDescriptionContentRenderer');
  return {
    subs: parseCount(text(owner?.subscriberCountText)),
    avatar: owner?.thumbnail?.thumbnails?.at(-1)?.url || '',
    likes: parseCount(text(likes?.expandedLikeCountIfIndifferent)),
    chapters: uniqBy(findAll(json, 'macroMarkersListItemRenderer').map((c) => ({ title: text(c.title), time: parseDuration(text(c.timeDescription)) })), (c) => c.time),
    heat: heat?.map((h) => ({ t: +h.startMillis / 1000, v: h.intensityScoreNormalized })) || null,
    hasTranscript: !!findFirst(json, 'getTranscriptEndpoint'),
    commentToken: section ? findFirst(section, 'continuationCommand')?.token : null,
    related: related.slice(0, 12),
    hasStructured: !!descPanel,
  };
}
const uniqBy = (a, f) => { const s = new Set(); return a.filter((x) => !s.has(f(x)) && s.add(f(x))); };

export function parseComments(json) {
  const header = findFirst(json, 'commentsHeaderRenderer');
  return {
    total: header ? parseCount(text(header.countText)) : null,
    newestToken: findFirst(header, 'sortFilterSubMenuRenderer')?.subMenuItems?.[1]?.serviceEndpoint?.continuationCommand?.token || null,
    comments: findAll(json, 'commentEntityPayload').map((c) => ({
      id: c.properties?.commentId,
      text: text(c.properties?.content),
      author: c.author?.displayName || '',
      authorId: c.author?.channelId || '',
      avatar: c.author?.avatarThumbnailUrl || '',
      creator: !!c.author?.isCreator,
      likes: parseCount(c.toolbar?.likeCountNotliked?.trim()) || 0,
      replies: parseCount(c.toolbar?.replyCount) || 0,
      when: c.properties?.publishedTime || '',
    })),
    // Each comment carries its own "show replies" continuation; the page-level one is last and much longer.
    continuation: lastContinuation(json),
  };
}

export function parseChannel(json) {
  const meta = findFirst(json, 'channelMetadataRenderer');
  if (!meta) return null;
  const header = findFirst(json, 'pageHeaderViewModel');
  const parts = (header?.metadata?.contentMetadataViewModel?.metadataRows || []).flatMap((r) => r.metadataParts || []).map((p) => text(p.text));
  const tabs = findAll(json, 'tabRenderer').map((t) => t.title);
  return {
    id: meta.externalId,
    title: meta.title,
    description: meta.description || '',
    handle: parts.find((p) => p?.startsWith('@')) || (meta.vanityChannelUrl || '').split('/').pop() || '',
    subs: parseCount(parts.find((p) => /subscriber/i.test(p))),
    videoCount: parseCount(parts.find((p) => /video/i.test(p))),
    avatar: meta.avatar?.thumbnails?.at(-1)?.url || '',
    keywords: parseKeywords(meta.keywords),
    banner: !!findFirst(header, 'imageBannerViewModel'),
    tabs,
    aboutToken: findAll(json, 'showEngagementPanelEndpoint').map((x) => findFirst(x, 'continuationCommand')?.token).find(Boolean) || null,
  };
}
export const parseKeywords = (s) => (s?.match(/"[^"]+"|\S+/g) || []).map((k) => k.replace(/"/g, ''));

export function parseAbout(json) {
  const a = findFirst(json, 'aboutChannelViewModel');
  if (!a) return {};
  const joined = text(a.joinedDateText).replace(/^Joined\s*/, '');
  return {
    fullDescription: a.description || '',
    country: a.country || '',
    totalViews: parseCount(a.viewCountText),
    videoCount: parseCount(a.videoCountText),
    joined: joined && !isNaN(new Date(joined)) ? new Date(joined).toISOString() : null,
    links: (a.links || []).length,
  };
}

export function parseVideoList(json) {
  return {
    videos: [
      ...findAll(json, 'lockupViewModel').map(parseLockup).filter((v) => v && v.title),
      ...findAll(json, 'shortsLockupViewModel').map(parseShort),
    ],
    continuation: lastContinuation(json),
  };
}

const unxml = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, '&');
/** Channel RSS: exact views, likes and publish times for the latest 15 uploads. (Service workers have no DOMParser.) */
/** Google Trends' daily list: [{ title, traffic, at, news: [{ title, url, source }] }]. `at` is when the list was made, not when a search took off. */
export function parseTrends(xml) {
  const g = (s, tag) => unxml((s.match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`))?.[1] || '').replace(/^\s*<!\[CDATA\[|\]\]>\s*$/g, '')).trim();
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(([, e]) => {
    const at = Date.parse(g(e, 'pubDate'));
    const news = [...e.matchAll(/<ht:news_item>([\s\S]*?)<\/ht:news_item>/g)].map(([, n]) => ({ title: g(n, 'ht:news_item_title'), url: g(n, 'ht:news_item_url'), source: g(n, 'ht:news_item_source') }));
    return { title: g(e, 'title'), traffic: g(e, 'ht:approx_traffic'), at: Number.isFinite(at) ? at : null, news: news.filter((n) => n.title && /^https:\/\//.test(n.url)) };
  }).filter((t) => t.title);
}
/** Google News feed: [{ title, source, url, at }] */
export function parseNews(xml) {
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(([, e]) => {
    const g = (tag) => unxml(unxml((e.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`))?.[1] || '').replace(/^<!\[CDATA\[|\]\]>$/g, ''))).trim(), source = g('source'), at = Date.parse(g('pubDate'));
    const title = g('title');
    return { title: source && title.endsWith(` - ${source}`) ? title.slice(0, -source.length - 3) : title, source, url: g('link'), at: Number.isFinite(at) ? at : null };
  }).filter((n) => n.title && /^https:\/\//.test(n.url));
}
/** Put headlines about the same event together, biggest story first. */
export function clusterNews(list) {
  const groups = [];
  for (const n of list) {
    const k = new Set(keywords(n.title)), g = k.size >= 3 && groups.find((x) => { const same = [...k].filter((w) => x.words.has(w)).length; return same >= 3 && same / Math.min(k.size, x.words.size) >= 0.5; });
    if (g) { g.items.push(n); } else groups.push({ words: k, items: [n] });
  }
  return groups.map(({ items }) => ({ ...items[0], at: Math.max(...items.map((i) => i.at || 0)) || null, outlets: new Set(items.map((i) => i.source)).size })).sort((a, b) => b.outlets - a.outlets || (b.at || 0) - (a.at || 0));
}
/** Wikipedia's most-read list, without site pages and adult titles. */
export function parseWiki(json) {
  return (json.items?.[0]?.articles || []).filter((a) => !/^(Main_Page|.*Main_Page|-|\.)|^(Special|Wikipedia|Portal|File|Category|Help|Template|User|Talk|Draft)([ _]talk)?:|xxx|porn|hentai|sex(ual)?_|xnxx|xhamster/i.test(a.article) && /^[a-z-]+\.wikipedia$/.test(a.project || 'en.wikipedia'))
    .map((a) => ({ title: a.article.replace(/_/g, ' '), views: a.views_ceil ?? a.views ?? 0, url: `https://${a.project || 'en.wikipedia'}.org/wiki/${encodeURIComponent(a.article)}` }));
}
/** Partner Program minimums from YouTube's Help page. Returns null unless every number is found and makes sense. */
export function parseRules(html) {
  const t = html.replace(/<(script|style)[\s\S]*?<\/\1>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|[\u200b-\u200d\ufeff]/g, ' ').replace(/\s+/g, ' ');
  const num = (s) => { const m = s?.match(/([\d.,]+)\s*(million|billion)?/i); return m ? parseFloat(m[1].replace(/,/g, '')) * (/million/i.test(m[2] || '') ? 1e6 : /billion/i.test(m[2] || '') ? 1e9 : 1) : null; };
  // The name also appears in running text, so take the mention that is followed straight away by a subscriber count.
  const level = (from) => { const i = [...t.matchAll(new RegExp(from, 'g'))].map((m) => m.index).find((x) => /^.{0,60}?[\d.,]+ subscribers/.test(t.slice(x + from.length, x + from.length + 90))); if (i == null) return null; const s = t.slice(i, i + 420), f = (re) => num(s.match(re)?.[1]); return { subs: f(/([\d.,]+) subscribers/), uploads: f(/([\d.,]+) (?:valid )?public uploads/), hours: f(/([\d.,]+) qualified (?:public )?watch hours/), shorts: f(/([\d.,]+ (?:million|billion)?) ?qualified (?:public )?Shorts views/) }; };
  const a = level('Channel memberships'), b = level('Ad revenue'), ok = (l) => l && l.subs >= 1 && l.subs <= 1e5 && l.hours >= 1 && l.hours <= 1e5 && l.shorts >= 1000 && l.shorts <= 1e9;
  return ok(a) && ok(b) && a.subs <= b.subs ? [{ name: 'Memberships and fan funding', ...a, uploads: a.uploads || 0 }, { name: 'Ad revenue', ...b, uploads: b.uploads || 0 }] : null;
}
export function parseFeed(xml) {
  return [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map(([, e]) => {
    const g = (re) => e.match(re)?.[1];
    const publishedAt = g(/<published>([^<]+)/);
    return withVelocity({
      id: g(/<yt:videoId>([^<]+)/),
      title: unxml(g(/<title>([^<]*)/) || ''),
      publishedAt,
      ageHours: (Date.now() - new Date(publishedAt)) / 36e5,
      views: +g(/<media:statistics views="(\d+)"/) || 0,
      likes: +g(/<media:starRating count="(\d+)"/) || 0,
      description: unxml(g(/<media:description>([\s\S]*?)<\/media:description>/) || ''),
      short: /\/shorts\//.test(g(/<link rel="alternate" href="([^"]+)/) || ''),
    });
  });
}

/** JSONP from YouTube's autocomplete. */
export function parseSuggest(body) {
  const m = body.match(/\((\[[\s\S]*\])\)\s*;?\s*$/);
  try { return JSON.parse(m ? m[1] : body)[1].map((x) => (Array.isArray(x) ? x[0] : x)); } catch { return []; }
}
