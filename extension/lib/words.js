// Small text toolkit: tokens, phrases, sentiment.
export const STOP = new Set('a an the and or but if of to in on for with at by from as is are was were be been being it its this that these those i im you youre hes shes theyre thats whats lets cant wont didnt doesnt isnt wasnt he she we they me my your our their his her them us do does did done have has had not no so just can will would could should what when where who why how all any more most some such than too very s t don re ve ll m d into about out up down over off again then once here there both each few other own same only now im ive youre dont video videos watch like get got one also because really'.split(' '));
export const tokens = (s) => (String(s).toLowerCase().match(/[\p{L}\p{N}][\p{L}\p{M}\p{N}'’+#]*/gu) || []).map((w) => w.replace(/['’]s$/, ''));
export const keywords = (s) => tokens(s).filter((w) => w.length > 1 && !STOP.has(w));

const filler = (w) => STOP.has(w.replace(/['’]/g, ''));
/** n-grams that neither start nor end on a filler word */
export function ngrams(s, n) {
  const t = tokens(s), out = [];
  for (let i = 0; i + n <= t.length; i++) {
    const g = t.slice(i, i + n);
    if (!filler(g[0]) && !filler(g.at(-1)) && !/^\d+$/.test(g.join(''))) out.push(g.join(' '));
  }
  return out;
}
/** Phrases that recur across many texts, longest useful form first. */
export function commonPhrases(texts, { min = 2, limit = 20, sizes = [3, 2, 1] } = {}) {
  const count = new Map();
  for (const t of texts) for (const n of sizes) for (const g of new Set(ngrams(t, n))) count.set(g, (count.get(g) || 0) + 1);
  const list = [...count].filter(([g, c]) => c >= min && g.length > 2).sort((a, b) => b[1] - a[1] || b[0].length - a[0].length);
  const kept = [];
  for (const [g, c] of list) {
    if (kept.some(([k, kc]) => (k.includes(g) && kc >= c * 0.75) || (g.includes(k) && c < kc * 0.3))) continue;
    kept.push([g, c]);
    if (kept.length >= limit) break;
  }
  return kept;
}
/** Share of `phrase` words found in `text`, 0..1. */
export function overlap(phrase, text) {
  const p = keywords(phrase), t = new Set(tokens(text));
  if (!p.length) return 0;
  const has = (w) => t.has(w) || t.has(w + 's') || (w.endsWith('s') && t.has(w.slice(0, -1)));
  return p.filter(has).length / p.length;
}

const POS = new Set('love loved amazing awesome great best excellent fantastic helpful thanks thank perfect beautiful good nice wonderful brilliant useful incredible favorite favourite enjoyed enjoy learned underrated legend masterpiece fun funny hilarious inspiring informative quality clear subscribed wow cool solid appreciate impressive'.split(' '));
const NEG = new Set('hate hated bad worst terrible awful boring waste clickbait misleading wrong useless annoying disappointed disappointing trash garbage stupid cringe scam fake lie lies poor horrible unwatchable confusing unsubscribed unsubscribe dislike disliked overrated ruined sucks'.split(' '));
export function sentiment(s) {
  const t = tokens(s);
  let v = 0;
  t.forEach((w, i) => {
    const d = POS.has(w) ? 1 : NEG.has(w) ? -1 : 0;
    const neg = /^(not|no|never|isn't|wasn't|don't|didn't|isnt|wasnt|dont|didnt|aint)$/.test(t[i - 1] || '') || /^(not|never|don't|dont)$/.test(t[i - 2] || '');
    v += neg ? -d : d;
  });
  if (/❤|😍|🔥|👏|🙌|💯|😂|🥰|👍/u.test(s)) v += 1;
  if (/👎|🤮|😡|💩/u.test(s)) v -= 1;
  // A stray strong word in a long comment says little about its tone.
  const need = t.length > 60 ? 3 : t.length > 30 ? 2 : 1;
  return v >= need ? 'positive' : v <= -need ? 'negative' : 'neutral';
}
/** True when a phrase is really the channel's own name (or a near spelling), which creators often put in their tags. */
export function isName(phrase, channelTitle) {
  const name = tokens(channelTitle), joined = name.join('');
  return tokens(phrase).some((w) => name.includes(w) || joined === w || name.some((n) => n.length > 4 && w.length > 4 && (n.startsWith(w.slice(0, 4)) && Math.abs(n.length - w.length) <= 1)));
}

const WRITING = { latin: /\p{Script=Latin}/gu, cyrillic: /\p{Script=Cyrillic}/gu, arabic: /\p{Script=Arabic}/gu, hebrew: /\p{Script=Hebrew}/gu, greek: /\p{Script=Greek}/gu, devanagari: /\p{Script=Devanagari}/gu, bengali: /\p{Script=Bengali}/gu, tamil: /\p{Script=Tamil}/gu, telugu: /\p{Script=Telugu}/gu, kannada: /\p{Script=Kannada}/gu, malayalam: /\p{Script=Malayalam}/gu, gujarati: /\p{Script=Gujarati}/gu, gurmukhi: /\p{Script=Gurmukhi}/gu, sinhala: /\p{Script=Sinhala}/gu, thai: /\p{Script=Thai}/gu, korean: /\p{Script=Hangul}/gu, eastasian: /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/gu };
/** The writing systems that make up a real share of some text. */
export function scripts(text, share = 0.15) {
  const n = Object.entries(WRITING).map(([k, re]) => [k, (text.match(re) || []).length]), all = n.reduce((s, [, c]) => s + c, 0);
  return new Set(n.filter(([, c]) => all && c / all >= share).map(([k]) => k));
}
/** Videos written the way `sample` is. A title mostly in a script the channel never uses is for a different audience. */
export function sameScript(vids, sample) {
  const mine = scripts(sample || '');
  return mine.size ? vids.filter((v) => [...scripts(v.title, 0.3)].every((s) => mine.has(s))) : vids;
}
