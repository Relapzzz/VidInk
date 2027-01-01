// The daily brief: what is trending on the internet today that fits this channel. Runs in the service worker.
import * as yt from './yt.js';
import * as fresh from './fresh.js';
import { channelTopics } from './topics.js';
import { get, set, update } from './store.js';
import { risingTopics } from './grow.js';
import { nicheProfile, launchState } from './learn.js';
import { overlap, keywords, tokens, sameScript } from './words.js';
import { dayKey, mult, uniq } from './format.js';
import { outlier } from './score.js';

/** Finished livestreams gather views in a different way from uploads, so comparing them gives meaningless multiples. */
export const isUpload = (v) => !v.live && !v.streamed;
/** This week's videos on a topic, each compared with its own channel, plus what they have in common. Saved so other pages can use it. */
export async function niche(topic, sample = '') {
  const [top, recent, month] = await Promise.all([yt.search(topic, 'weekTop', 2), yt.search(topic, 'week', 1), yt.search(topic, 'monthTop', 2)]), seen = new Set();
  const vids = sameScript([...top.videos, ...recent.videos], sample).filter((v) => isUpload(v) && v.views >= 1000 && v.channelId && !seen.has(v.id) && seen.add(v.id)).slice(0, 50);
  const base = new Map(await Promise.all(uniq(vids.map((v) => v.channelId)).map(async (id) => [id, await yt.baseline(id).catch(() => null)])));
  const now = vids.map((v) => { const b = base.get(v.channelId); return { ...v, x: b?.n >= 5 ? outlier(v.views, b.median) : null, med: b?.median ?? null, subs: b?.subs ?? null }; }).filter((v) => v.x != null).sort((a, b) => b.x - a.x);
  const before = sameScript(month.videos, sample).filter((v) => isUpload(v) && v.views >= 1000 && v.ageHours > 192), profile = nicheProfile(topic, now);
  await update('niches', (n) => Object.fromEntries([[topic.toLowerCase(), profile], ...Object.entries(n).filter(([k]) => k !== topic.toLowerCase())].slice(0, 12)));
  return { videos: now, topics: risingTopics(now, before, topic), profile };
}

/** Everything trending outside YouTube for a set of topics. One source failing doesn't hide the others. */
export async function internet(topics, region, vocab = [], sample = '') {
  const lang = (await fresh.language(sample || topics.join('. '))) || 'en', t = topics.slice(0, 3);
  const [searches, top, wiki, ...own] = await Promise.allSettled([yt.trends(region), fresh.topNews(region, lang), fresh.wiki(region), ...t.map((x) => fresh.news(x, region, lang))]);
  const ok = (r) => (r.status === 'fulfilled' ? r.value : null), fits = (s) => topics.find((k) => k.length > 3 && overlap(k, s) === 1) || null;
  // A one-word topic like "productivity" matches stories about anything. Keep those that also touch what the channel talks about.
  const known = new Set(vocab), near = (n) => keywords(n.title).filter((w) => known.has(w) && !tokens(n.topic).includes(w)).length, useful = (n) => !known.size || n.topic.includes(' ') || near(n) > 0;
  const seen = new Set(), news = own.flatMap((r, i) => (ok(r) || []).map((n) => ({ ...n, topic: t[i] }))).filter((n) => !seen.has(n.title) && seen.add(n.title) && useful(n)).sort((a, b) => b.outlets + near(b) * 2 - (a.outlets + near(a) * 2) || (b.at || 0) - (a.at || 0));
  return {
    lang, news: news.slice(0, 12), newsError: t.length && own.every((r) => r.status === 'rejected') ? own[0].reason.message : null,
    searches: ok(searches)?.map((s) => ({ ...s, fits: fits(`${s.title} ${s.news.map((n) => n.title).join(' ')}`) })) ?? null, searchError: searches.reason?.message,
    top: ok(top)?.map((n) => ({ ...n, fits: fits(n.title) })) ?? null, topError: top.reason?.message, wiki: ok(wiki)?.map((a) => ({ ...a, fits: fits(a.title) })) ?? null, wikiError: wiki.reason?.message,
  };
}

/** Build today's brief once a day. `force` rebuilds it. */
export async function today(force = false) {
  const { myChannel, region, topics: chosen } = await get('settings'), old = await get('brief');
  if (!myChannel && !chosen.length) return null;
  const key = `${myChannel || ''}|${region}|${chosen.join()}`;
  if (!force && old?.day === dayKey() && old.key === key) return old;
  return navigator.locks.request('vidink:brief', async () => {
    const again = await get('brief');
    if (!force && again?.day === dayKey() && again.key === key) return again;
    const { topics, vocab, sample } = myChannel ? await channelTopics(yt, myChannel, chosen) : { topics: chosen, vocab: [], sample: '' };
    if (!topics.length) return null;
    const [net, n] = await Promise.all([internet(topics, region, vocab, sample), niche(topics[0], sample).catch((e) => ({ error: e.message, topics: [], videos: [] }))]);
    const items = [
      ...n.topics.filter((t) => t.state !== 'steady').slice(0, 3).map((t) => ({ kind: 'niche', title: t.phrase, why: `${t.channels} channels in your niche used it this week${t.lift >= 1.2 ? `, at ${mult(t.lift)} their usual views` : ''}.`, q: t.phrase })),
      ...[...(net.searches || []).filter((s) => s.fits).map((s) => ({ kind: 'search', title: s.title, why: `${s.traffic || 'Many'} Google searches today.`, q: s.title, url: s.news[0]?.url })), ...(net.wiki || []).filter((a) => a.fits && a.fresh).map((a) => ({ kind: 'wiki', title: a.title, why: 'Suddenly popular on Wikipedia.', q: a.title, url: a.url }))].slice(0, 3),
      ...net.news.slice(0, 4).map((s) => ({ kind: 'news', title: s.title, why: `${s.outlets > 1 ? `${s.outlets} outlets` : s.source} covering "${s.topic}" this week.`, q: s.topic, url: s.url })),
    ].slice(0, 6);
    // There is always something to learn from: new videos that are beating their own channel.
    const once = new Set();
    for (const v of n.videos.filter((x) => x.x >= 2 && x.med >= 300 && x.channelId !== myChannel && !once.has(x.channelId) && once.add(x.channelId)).slice(0, items.length < 3 ? 3 : 1)) items.push({ kind: 'video', title: v.title, why: `${v.channel} got ${mult(v.x)} its usual views with this, ${v.ageText || 'this week'}.`, q: topics[0], id: v.id });
    const out = { day: dayKey(), at: Date.now(), key, topics, items, hot: n.videos.slice(0, 3).map(({ id, title, channel, views, x }) => ({ id, title, channel, views, x })), error: n.error || null };
    await set('brief', out);
    return out;
  });
}

const show = (id, title, message) => chrome.notifications.create(id, { type: 'basic', iconUrl: chrome.runtime.getURL('icons/128.png'), title, message });
/** Called on a timer: make the brief and say so once a day. */
export async function daily() {
  const had = (await get('brief'))?.day === dayKey(), b = await today(), s = await get('settings');
  if (had || !b?.items.length || !s.notifyTrends) return;
  show('brief:today', `Trending for you: ${b.items[0].title}`.slice(0, 90), b.items.length > 1 ? `And ${b.items.length - 1} more that fit your channel. Open VidInk to see them.` : b.items[0].why);
}

/** Hourly while a new upload is young: one small request, then a comparison with earlier launches. */
export async function launch() {
  const s = await get('settings');
  if (!s.myChannel) return null;
  const rec = (await get('channels'))[s.myChannel];
  if (!rec) return null;
  const feed = await yt.feed(s.myChannel), now = Date.now();
  if (!feed.some((v) => v.ageHours < 96)) return null;
  let said = null;
  await update('channels', (all) => {
    const c = all[s.myChannel];
    if (!c) return all;
    for (const v of feed.filter((x) => x.ageHours < 96)) {
      const r = (c.videos[v.id] ||= { id: v.id, publishedAt: v.publishedAt, short: v.short, title: v.title, points: [] }), last = r.points.at(-1);
      r.views = v.views;
      if (!last || now - last[0] > 30 * 6e4) r.points = [...r.points, [now, v.views]].slice(-120);
    }
    const l = launchState(c.videos, now), v = l && c.videos[l.id];
    if (l?.x != null && l.hours >= 20 && !v.launchSaid && (l.x >= 1.5 || l.x < 0.6)) { v.launchSaid = true; said = l; }
    return all;
  });
  if (said && s.notifyLaunch) show(`v:${said.id}:l`, said.x >= 1.5 ? 'Your new video is ahead of your usual' : 'Your new video is behind your usual', `${said.title}: ${mult(said.x)} what your earlier videos had at this age.${said.x < 1 ? ' A clearer title or thumbnail is the first thing to try.' : ''}`);
  return said;
}
