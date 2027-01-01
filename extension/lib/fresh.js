// Live knowledge VidInk refreshes on its own, so it doesn't go stale between releases. Runs in the service worker.
// Every source here is public, needs no key, and has a fallback when it can't be reached.
import { cached } from './yt.js';
import { parseNews, parseWiki, parseRules, clusterNews } from './parse.js';
import { PARTNER } from './grow.js';

const HOUR = 36e5;
async function grab(url, who) {
  const res = await fetch(url, { credentials: 'omit', signal: AbortSignal.timeout(25000) }).catch(() => { throw new Error(`Couldn't reach ${who}. Check your connection and try again.`); });
  if (!res.ok) throw Object.assign(new Error(`${who} isn't answering right now (${res.status}).`), { status: res.status });
  return res;
}

// Languages Google News publishes in.
const EDITIONS = new Set('en hi bn mr ta te ml gu kn pa ur ar de es fr it pt nl pl ru uk ja ko zh id ms vi th tr sv no da fi cs el he hu ro sr bg lt lv sk sl'.split(' '));
/** The language of some text as a two-letter code, or null when it isn't clear. Needs a few titles, not one phrase. */
export async function language(text) {
  const r = await new Promise((ok) => chrome.i18n.detectLanguage(text, ok)).catch(() => null);
  const top = r?.languages?.[0];
  const code = top?.language.slice(0, 2);
  // Hindi and others typed in English letters search best in English.
  return r?.isReliable && top.percentage >= 50 && !/Latn/.test(top.language) && EDITIONS.has(code) ? code : null;
}
const edition = (region, lang) => `hl=${lang}-${region}&gl=${region}&ceid=${region}:${lang}`;

/** Stories about a topic from the past week, grouped so one event covered by many outlets counts once. */
export const news = (topic, region, lang = 'en') => cached(`nw:${region}:${lang}:${topic.toLowerCase()}`, 3 * HOUR, async () => {
  const list = parseNews(await (await grab(`https://news.google.com/rss/search?q=${encodeURIComponent(`${topic} when:7d`)}&${edition(region, lang)}`, 'Google News')).text());
  return clusterNews(list).slice(0, 12);
});
export const topNews = (region, lang = 'en') => cached(`nt:${region}:${lang}`, HOUR, async () => clusterNews(parseNews(await (await grab(`https://news.google.com/rss?${edition(region, lang)}`, 'Google News')).text())).slice(0, 15));

/** Most-read Wikipedia articles in a country, marking those that weren't popular the day before. */
export const wiki = (region) => cached(`wk:${region}`, 6 * HOUR, async () => {
  const day = (back) => new Date(Date.now() - back * 864e5).toISOString().slice(0, 10).replace(/-/g, '/');
  const read = async (back) => parseWiki(await (await grab(`https://wikimedia.org/api/rest_v1/metrics/pageviews/top-per-country/${region}/all-access/${day(back)}`, 'Wikipedia')).json());
  // The newest day is published some hours after it ends.
  for (let back = 1; back <= 4; back++) {
    try {
      const now = await read(back), before = new Set((await read(back + 1).catch(() => [])).slice(0, 150).map((a) => a.url));
      return now.slice(0, 40).map((a) => ({ ...a, fresh: before.size > 0 && !before.has(a.url) })).sort((a, b) => b.fresh - a.fresh || b.views - a.views).slice(0, 15);
    } catch (e) { if (e.status !== 404 || back === 4) throw e; }
  }
});

/** YouTube's own monetization thresholds, read from its Help page every few days. `live` says whether that worked. */
export const rules = () => cached('rules', 3 * 24 * HOUR, async () => {
  const levels = parseRules(await (await grab('https://support.google.com/youtube/answer/72857?hl=en', 'YouTube Help')).text());
  return { live: !!levels, at: Date.now(), levels: levels || PARTNER };
}).catch(() => ({ live: false, at: null, levels: PARTNER }));
