// Learns what works from live results instead of fixed rules, so the advice fits any niche and changes as viewers do.
// Pure functions: data in, findings out.
import { median, clamp } from './format.js';
import { lengthBands } from './score.js';

const wide = /[\u1100-\u11ff\u2e80-\u9fff\uac00-\ud7af\uff00-\uff60]/u;
/** Length as it looks on screen: Chinese, Japanese and Korean characters take about twice the room. */
export const displayLength = (t) => [...t].reduce((n, c) => n + (/\p{M}/u.test(c) ? 0 : wide.test(c) ? 2 : 1), 0);
/** Things about a title that can be seen in any language. */
export const TRAITS = [
  ['a number', (t) => /\p{N}/u.test(t)], ['a question', (t) => /[?？؟]/.test(t)], ['brackets', (t) => /[([（【「]/.test(t)], ['an emoji', (t) => /\p{Extended_Pictographic}/u.test(t)],
  ['a word in capitals', (t) => /\b[A-Z]{3,}\b/.test(t)], ['an exclamation mark', (t) => /[!！]/.test(t)], ['a divider (| or :)', (t) => /[|:：｜]/.test(t)], ['under 45 characters', (t) => displayLength(t) < 45],
];
/**
 * How sure we can be that two groups really differ: a rank test (Mann-Whitney), which one runaway hit can't swing.
 * Above 2 or below -2 is unlikely to be chance.
 */
export function rankZ(a, b) {
  const all = [...a.map((v) => [v, 1]), ...b.map((v) => [v, 0])].sort((p, q) => p[0] - q[0]), n = a.length, m = b.length;
  if (!n || !m) return 0;
  let sum = 0;
  for (let i = 0; i < all.length;) { let j = i; while (j < all.length && all[j][0] === all[i][0]) j++; for (let k = i; k < j; k++) if (all[k][1]) sum += (i + j + 1) / 2; i = j; }
  return (sum - (n * (n + m + 1)) / 2) / Math.sqrt((n * m * (n + m + 1)) / 12);
}
/** Channels with almost no views turn any small success into a huge multiple, so they can't be used to compare formats. */
const comparable = (v) => v.x != null && (v.med == null || v.med >= 300);
/** For each trait, how videos with it did against videos without it. Only differences too big to be luck are kept. */
export function traitLift(vids, min = 6) {
  const a = vids.filter(comparable);
  if (a.length < 20) return [];
  return TRAITS.map(([name, test]) => {
    const w = a.filter((v) => test(v.title)), o = a.filter((v) => !test(v.title)), base = median(o.map((v) => v.x));
    if (w.length < min || o.length < min || !(base > 0) || Math.abs(rankZ(w.map((v) => v.x), o.map((v) => v.x))) < 2) return null;
    const x = median(w.map((v) => v.x));
    return { name, n: w.length, x, base, lift: x / base };
  }).filter((t) => t && Number.isFinite(t.lift)).sort((p, q) => Math.abs(Math.log(q.lift || 0.01)) - Math.abs(Math.log(p.lift || 0.01)));
}
/** What recent videos on a topic have in common when they beat their own channel. */
export function nicheProfile(topic, vids) {
  const a = vids.filter((v) => v.x != null), long = a.filter((v) => v.seconds > 60 && comparable(v));
  const bands = lengthBands(long.map((v) => ({ ...v, views: v.x }))).filter((b) => b.n >= 4).map((b) => ({ label: b.label, n: b.n, x: b.views })).sort((p, q) => q.x - p.x), all = median(long.map((v) => v.x));
  const top = bands[0], inTop = (v) => lengthBands([v])[0]?.label === top?.label, sure = bands.length > 1 && rankZ(long.filter(inTop).map((v) => v.x), long.filter((v) => !inTop(v)).map((v) => v.x)) >= 2;
  const small = a.filter((v) => v.subs != null && v.subs < 10000);
  return { topic, at: Date.now(), n: a.length, traits: traitLift(a), bands, best: sure && top.x >= all * 1.25 ? top.label : null, bestX: top?.x ?? null, smallWins: small.filter((v) => v.x >= 2).length, small: small.length, views: median(a.map((v) => v.views)) };
}
/** How well a title matches what is working in the niche: 50 is neutral. null when nothing was learned. */
export function titleFit(title, profile) {
  const strong = (profile?.traits || []).filter((t) => t.lift >= 1.25 || t.lift <= 0.8);
  if (!strong.length) return null;
  const test = Object.fromEntries(TRAITS), good = [], off = [];
  let s = 50;
  for (const t of strong) {
    const has = test[t.name]?.(title);
    if (has == null) continue;
    if (t.lift >= 1.25) { s += has ? 20 : -8; (has ? good : off).push(t); } else if (has) { s -= 20; off.push(t); }
  }
  return { score: clamp(s), good, off };
}

/* ---------- launch ---------- */
const at = (points, t) => { // views at a moment, drawn straight between the two nearest readings
  for (let i = 1; i < points.length; i++) { const [a, va] = points[i - 1], [b, vb] = points[i]; if (t >= a && t <= b) return b === a ? vb : va + ((vb - va) * (t - a)) / (b - a); }
  return null;
};
/** Compare the newest upload with earlier ones at the same age, from VidInk's own readings. */
export function launchState(videos, now = Date.now(), maxHours = 96) {
  const list = Object.values(videos).filter((v) => v.publishedAt && v.points?.length).sort((a, b) => new Date(b.publishedAt) - new Date(a.publishedAt));
  const v = list.find((x) => !x.short && now - new Date(x.publishedAt) < maxHours * 36e5) || list.find((x) => now - new Date(x.publishedAt) < maxHours * 36e5);
  if (!v) return null;
  const born = +new Date(v.publishedAt), age = v.points.at(-1)[0] - born, views = v.points.at(-1)[1];
  const curve = (x) => [[+new Date(x.publishedAt), 0], ...x.points];
  const peers = list.filter((x) => x.id !== v.id && !!x.short === !!v.short && +new Date(x.publishedAt) < born && x.points[0][0] - new Date(x.publishedAt) <= Math.max(age, 6 * 36e5));
  const same = peers.map((x) => at(curve(x), +new Date(x.publishedAt) + age)).filter((n) => n != null), typical = same.length >= 3 ? median(same) : null;
  return { id: v.id, title: v.title, short: !!v.short, hours: age / 36e5, views, points: curve(v).map(([t, n]) => [(t - born) / 36e5, n]), typical, peers: same.length, x: typical > 0 ? views / typical : null };
}

/* ---------- monetization ---------- */
// Share of a video people watch on average. It varies widely, so estimates use the whole range.
const WATCHED = [0.25, 0.5];
/** Watch hours from long videos published in the last `days`, as a low-high range. Shorts feed views don't count. */
export function watchHours(vids, days = 365) {
  const v = vids.filter((x) => !x.live && !x.short && x.seconds > 60 && x.ageHours != null && x.ageHours <= days * 24), raw = v.reduce((s, x) => s + (x.views * x.seconds) / 3600, 0);
  return WATCHED.map((w) => raw * w);
}
/**
 * How far a channel is from each level, and when it gets there at today's pace.
 * @param have { subs, hours, shorts, uploads } `hours` and `shorts` may be null when unknown
 * @param pace { subs, hours, shorts } per day, null when unknown
 */
export function roadmap(levels, have, pace) {
  const days = (need, got, rate) => (got == null ? null : got >= need ? 0 : rate > 0 ? Math.ceil((need - got) / rate) : null);
  return levels.map((l) => {
    const subs = { need: l.subs, got: have.subs, days: days(l.subs, have.subs, pace.subs) };
    const hours = { need: l.hours, got: have.hours, days: days(l.hours, have.hours, pace.hours) };
    // Hours expire after a year and Shorts views after 90 days, so a pace that's too low never gets there.
    if (hours.days > 365) hours.days = null;
    const shorts = { need: l.shorts, got: have.shorts, days: days(l.shorts, have.shorts, pace.shorts) };
    if (shorts.days > 90) shorts.days = null;
    const part = (x) => (x.got == null ? 0 : Math.min(1, x.got / x.need)), route = part(shorts) > part(hours) ? 'shorts' : 'hours', main = route === 'shorts' ? shorts : hours;
    const uploads = l.uploads ? { need: l.uploads, got: have.uploads } : null, done = part(subs) === 1 && part(main) === 1 && (!uploads || uploads.got >= uploads.need);
    return { ...l, subs, hours, shorts, uploads, route, done, days: done ? 0 : subs.days != null && main.days != null ? Math.max(subs.days, main.days) : null, blocker: done ? null : part(subs) <= part(main) ? 'subs' : route };
  });
}
