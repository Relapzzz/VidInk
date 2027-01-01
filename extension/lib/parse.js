// Pure parsers for YouTube's web responses. No network, no chrome.*: fully unit-testable.
import { parseCount, parseAge, parseDuration } from './format.js';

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
    upcoming: badges.some((b) => /upcoming|premiere/i.test(b || '')),
  });
}

export function parseShort(s) {
  const id = s.onTap?.innertubeCommand?.reelWatchEndpoint?.videoId || s.entityId?.replace('shorts-shelf-item-', '');
  const row = (s.overlayMetadata?.secondRow?.metadataParts || []).map((p) => text(p.text)).join(' ') || text(s.overlayMetadata?.secondaryText);
  return withVelocity({ id, title: text(s.overlayMetadata?.primaryText), views: parseCount(row), ageText: '', ageHours: parseAge(row), seconds: null, short: true });
}

export function parseSearch(json) {
  const seen = new Set();
  const videos = findAll(json, 'videoRenderer').map(parseVideoRenderer).filter((v) => v.id && !seen.has(v.id) && seen.add(v.id));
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
