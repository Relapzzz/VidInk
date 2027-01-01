// Scoring. Every function returns its inputs and reasons beside the number, so the UI can show its working.
import { clamp, scale, mean, median, sum, groupCount, isNum, compact, mult, full } from './format.js';
import { displayLength, titleFit } from './learn.js';
import { keywords, tokens, overlap, commonPhrases, sentiment, STOP } from './words.js';

export const grade = (s) => (s >= 75 ? 'good' : s >= 45 ? 'ok' : 'bad');
export const gradeWord = (s) => (s >= 85 ? 'Excellent' : s >= 70 ? 'Strong' : s >= 50 ? 'Fair' : s >= 30 ? 'Weak' : 'Poor');
const weighted = (f) => Math.round(sum(f.map((x) => x.score * x.weight)) / sum(f.map((x) => x.weight)));

/* ---------- keyword ---------- */
/**
 * @param kw keyword  @param top search results (relevance)  @param fresh results from the last month
 * @param suggestions autocomplete list  @param myMedian the creator's own typical views, if known
 */
export function scoreKeyword(kw, { top, fresh, suggestions = [], total = null, myMedian = null }) {
  const first = top.filter((v) => !v.live).slice(0, 20), lead = first.slice(0, 10);
  const medViews = median(lead.map((v) => v.views)), perDay = median(lead.map((v) => (v.vph == null ? null : v.vph * 24)));
  const freshViews = median(fresh.slice(0, 15).map((v) => v.views));
  const low = kw.toLowerCase();
  const inSuggest = suggestions.some((s) => s.toLowerCase() === low);
  const demandF = [
    { name: 'Daily views on top videos', score: scale(Math.log10((perDay || 0) + 1), 1, 4.6), weight: 45, note: `${compact(perDay)} a day, typical of the top 10` },
    { name: 'New videos still find viewers', score: scale(Math.log10((freshViews || 0) + 1), 2, 5.3), weight: 30, note: fresh.length ? `${compact(freshViews)} views, typical of uploads this month` : 'No uploads found this month' },
    { name: 'People type it into search', score: clamp(suggestions.length * 6 + (inSuggest ? 25 : 0)), weight: 25, note: `${suggestions.length} autocomplete variations${inSuggest ? ', including this exact phrase' : ''}` },
  ];
  const verified = first.length ? first.filter((v) => v.verified).length / first.length : 0;
  const match = first.length ? mean(first.map((v) => overlap(kw, v.title))) : 0;
  const compF = [
    { name: 'Big channels ranking', score: verified * 100, weight: 30, note: `${Math.round(verified * 100)}% of results are verified channels` },
    { name: 'Titles already targeting it', score: match * 100, weight: 25, note: `${Math.round(match * 100)}% average match between titles and the phrase` },
    { name: 'Strength of top videos', score: scale(Math.log10((medViews || 0) + 1), 3, 6.5), weight: 25, note: `${compact(medViews)} views, typical of the top 10` },
    { name: 'Amount of content', score: scale(Math.log10((total || 1) + 1), 3.5, 7.5), weight: 20, note: total ? `About ${compact(total)} results` : 'Result count unavailable' },
  ];
  const demand = weighted(demandF), competition = weighted(compF);
  const score = Math.round(clamp(demand * 0.62 + (100 - competition) * 0.38 - (demand < 25 ? (25 - demand) * 0.8 : 0)));
  // Small channels doing well here are the best evidence that a newcomer can.
  const upsets = first.filter((v) => !v.verified && v.views >= (medViews || 0) && v.ageHours < 24 * 730);
  let reach = null;
  if (myMedian) {
    const r = (freshViews || medViews || 0) / myMedian;
    reach = r < 1 ? { level: 'ok', label: 'Smaller than your usual', note: 'Recent videos here get fewer views than yours normally do. Good for depth, not for reach.' }
      : r <= 3 ? { level: 'good', label: 'Within reach', note: `Recent videos here get ${mult(r)} your typical views.` }
      : r <= 20 ? { level: 'ok', label: 'A stretch', note: `Recent videos here get ${mult(r)} your typical views. A narrower angle would help.` }
      : { level: 'bad', label: 'Out of reach for now', note: `Recent videos here get ${mult(r)} your typical views. Try a longer, more specific phrase.` };
  }
  return { keyword: kw, score, demand, competition, demandF, compF, medViews, perDay, freshViews, upsets, reach, freshCount: fresh.length };
}

/* ---------- titles ---------- */
const POWER = new Set('best worst secret secrets mistake mistakes easy simple fast quick ultimate proven free hidden truth real actually finally stop never always avoid insane crazy shocking surprising perfect complete beginner beginners cheap expensive rare banned impossible genius honest exposed warning powerful brutal tiny giant massive'.split(' '));
const CURIOSITY = /\b(why|how|what happens|this is|i tried|i built|i spent|i made|nobody|no one|the truth|you didn't know|before you|vs\.?|versus|until|without|but|instead)\b/i;
const ENGLISH = new Set('the and of to is how with you your my for this that i what why when are was it from they we not best'.split(' '));
const OTHER = new Set('de la el los las un una unos para con por que como cómo más está der die das und ist ich nicht wie ein eine mit für auf le les des et pour est avec dans il di che per non sono o os em não com uma ka ki ke ko hai kaise kya mein se aur nahi bhi yang dan untuk dengan cara ini ve bir için nasıl ang ng sa mga при как что это для'.split(' '));
/** Word lists here are English, so they're only used on English titles. */
export function isEnglish(t) {
  const letters = t.match(/\p{L}/gu) || [], latin = t.match(/[a-z]/gi) || [];
  if (letters.length && latin.length / letters.length < 0.8) return false;
  const w = tokens(t), en = w.filter((x) => ENGLISH.has(x)).length, other = w.filter((x) => OTHER.has(x)).length;
  return other === 0 || en > other;
}
/** @param profile what is working in this niche right now (see learn.js), when known */
export function scoreTitle(title, keyword = '', profile = null) {
  const t = title.trim(), chars = [...t].length, len = displayLength(t), words = tokens(t), english = isEnglish(t);
  if (!t) return { score: 0, factors: [], length: 0 };
  const open = (english && CURIOSITY.test(t)) || /[?？؟]/.test(t), digits = /\p{N}/u.test(t);
  const caps = (t.match(/\b[A-Z]{3,}\b/g) || []).length, wc = t.split(/\s+/).length;
  const power = words.filter((w) => POWER.has(w));
  const kwPos = keyword ? t.toLowerCase().indexOf(keyword.toLowerCase()) : -1;
  const kwMatch = keyword ? overlap(keyword, t) : 0;
  const factors = [
    { name: 'Length', weight: 20, score: chars > 100 ? 0 : len < 20 ? 35 : len <= 60 ? 100 : len <= 70 ? 75 : 40, note: chars > 100 ? `${chars} characters. YouTube's limit is 100.` : len > 60 ? `${len} characters. Phones cut titles off near 60.` : len < 20 ? `${len} characters. There's room to say why it's worth watching.` : `${len} characters. Shows in full almost everywhere.` },
    { name: 'Specific', weight: 18, score: digits ? 100 : !english ? 60 : words.filter((w) => !STOP.has(w) && w.length > 4).length >= 3 ? 65 : 30, note: digits ? 'Has a number, which makes the promise concrete.' : 'A number, name or result would make the promise concrete.' },
    { name: 'Curiosity', weight: english ? 20 : open ? 10 : 0, score: open ? 100 : 35, note: open ? 'Opens a question the viewer wants answered.' : 'States a topic but leaves no open question. Try a contrast, a stake or a "why".' },
    { name: 'Pull', weight: english ? 14 : 0, score: power.length === 0 ? 35 : power.length <= 2 ? 100 : 55, note: power.length === 0 ? 'No strong words. One is enough.' : power.length <= 2 ? `Strong wording: ${power.join(', ')}.` : `Several strong words (${power.join(', ')}) can read as hype.` },
    { name: 'Easy to read', weight: 14, score: clamp(100 - (caps > 1 ? caps * 18 : 0) - (/[!?]{2,}/.test(t) ? 25 : 0) - Math.max(0, wc - 12) * 10 - ((t.match(/[|•]/g) || []).length * 12)), note: caps > 1 ? `${caps} words in capitals is harder to scan.` : wc > 12 ? `${wc} words. Shorter reads faster in a feed.` : 'Quick to scan.' },
  ];
  if (keyword) factors.push({ name: 'Keyword', weight: 14, score: kwPos >= 0 ? (kwPos < 25 ? 100 : 80) : kwMatch * 60, note: kwPos >= 0 ? (kwPos < 25 ? 'Your keyword is near the front.' : 'Has your keyword, but late. Move it forward if it still reads well.') : kwMatch > 0.5 ? 'Most keyword words are here, though not as a phrase.' : `"${keyword}" isn't in the title.` });
  const fit = titleFit(t, profile), say = (x, lead) => x && `${lead} ${x.name}. Videos with that typically got ${mult(x.x)} their channel's usual views, against ${mult(x.base)} without.`;
  if (fit) factors.push({ name: 'Fits what is working now', weight: 18, score: fit.score, note: [`Based on this week's videos about "${profile.topic}".`, say(fit.good[0], 'Yours has'), say(fit.off[0], fit.off[0]?.lift >= 1.25 ? 'Missing:' : 'Yours has')].filter(Boolean).join(' ') });
  const used = factors.filter((f) => f.weight > 0);
  return { score: weighted(used), factors: used, length: chars, english };
}

const TPL = [
  (k) => `I Tried ${k} for 30 Days. Here's What Changed`, (k) => `${k}: 7 Mistakes Beginners Make`, (k) => `Why ${k} Is Harder Than It Looks`,
  (k) => `The Honest Truth About ${k}`, (k) => `${k} in 10 Minutes (Beginner Guide)`, (k) => `Stop Doing ${k} Like This`,
  (k) => `${k} on a $50 Budget vs $500`, (k) => `What Nobody Tells You About ${k}`, (k) => `How I'd Learn ${k} If I Started Over`,
  (k) => `${k}: What Actually Works`, (k) => `Watch This Before You Try ${k}`, (k) => `The Simplest Way to Get ${k} Right`,
];
export const titleCase = (s) => s.replace(/\S+/g, (w, i) => (i && /^(a|an|the|and|or|of|to|in|on|for|with|at|by|vs)$/i.test(w) ? w.toLowerCase() : /[A-Z]/.test(w.slice(1)) ? w : w[0].toUpperCase() + w.slice(1)));
export const templateTitles = (kw) => TPL.map((f) => f(titleCase(kw.trim())));

/* ---------- a video's optimisation ---------- */
export const tagChars = (tags) => sum(tags.map((t) => t.length + (/\s/.test(t) ? 2 : 0))) + Math.max(0, tags.length - 1);
/** Best guess at what the video is targeting, from agreement between its tags, title and description. */
export function focusKeyword(v) {
  const body = `${v.title} ${(v.description || '').slice(0, 400)}`;
  const cand = (v.tags || []).map((t, i) => ({ t, s: overlap(t, v.title) * 3 + overlap(t, body) + Math.min(tokens(t).length, 4) * 0.35 - i * 0.02 })).filter((c) => overlap(c.t, v.title) > 0.6);
  if (cand.length) return cand.sort((a, b) => b.s - a.s)[0].t.toLowerCase();
  const k = keywords(v.title);
  return k.slice(0, 3).join(' ');
}
export function scoreSEO(v, kw = focusKeyword(v)) {
  const desc = v.description || '', tags = v.tags || [], intro = desc.slice(0, 160);
  const title = scoreTitle(v.title, kw), dWords = tokens(desc).length, chars = tagChars(tags);
  const stamps = (desc.match(/(^|\n)\s*[([]?\d{1,2}:\d{2}/g) || []).length, hashes = (desc.match(/#[\p{L}\p{N}_]+/gu) || []).length;
  const links = (desc.match(/https?:\/\//g) || []).length;
  const c = (name, score, weight, note, fix) => ({ name, score, weight, note, fix: score < 75 ? fix : null });
  const factors = [
    c('Title', title.score, 26, `Scores ${title.score}. ${title.length} characters.`, title.factors.slice().sort((a, b) => a.score - b.score)[0]?.note),
    c('Keyword in the title', overlap(kw, v.title) * 100, 12, `Focus keyword looks like "${kw}".`, `Work "${kw}" into the title.`),
    c('Opening of the description', desc ? 30 + overlap(kw, intro) * 70 : 0, 14, desc ? 'The first two lines show in search.' : 'There is no description.', `Use "${kw}" in a natural first sentence, before any links.`),
    c('Description depth', dWords >= 150 ? 100 : scale(dWords, 0, 150), 12, `${full(dWords)} words.`, 'Aim for 150 words or more: what it covers, who it helps, where to go next.'),
    c('Chapters', v.seconds && v.seconds < 180 ? 100 : stamps >= 3 ? 100 : stamps ? 40 : 0, 10, v.seconds && v.seconds < 180 ? 'Short enough not to need them.' : stamps ? `${stamps} timestamps.` : 'No timestamps.', 'Add at least 3 timestamps, the first at 0:00.'),
    c('Tags', tags.length ? clamp(scale(chars, 0, 300) * 0.5 + (tags.some((t) => overlap(kw, t) === 1) ? 50 : 15)) : 0, 12, tags.length ? `${tags.length} ${tags.length === 1 ? 'tag' : 'tags'}, ${chars} of 500 characters.` : 'No tags.', tags.length ? 'Add closely related phrases and common misspellings.' : 'Add 5 to 15 closely related phrases. Tags matter most for misspellings.'),
    c('Hashtags', hashes === 0 ? 55 : hashes <= 5 ? 100 : hashes <= 15 ? 60 : 0, 6, hashes > 15 ? `${hashes} hashtags. YouTube ignores all of them past 60 and discourages more than a few.` : `${hashes} in the description.`, hashes ? 'Keep to 3 to 5.' : 'Add up to 3. They show above the title.'),
    c('Links', links ? 100 : 40, 8, links ? `${links} links.` : 'No links.', 'Link a related video or playlist to extend the session.'),
  ];
  return { score: weighted(factors), factors, keyword: kw, tagChars: chars, titleScore: title };
}

/* ---------- performance ---------- */
export const outlier = (views, med) => (med > 0 && isNum(views) ? views / med : null);
export const outlierLevel = (x) => (x == null ? null : x >= 5 ? 'hot' : x >= 2 ? 'good' : x >= 0.7 ? 'ok' : 'low');
export const engagement = (v) => (v.views ? (((v.likes || 0) + (v.comments || 0)) / v.views) * 100 : null);

/* ---------- earnings ---------- */
// Creator revenue per 1,000 views, as broad ranges creators commonly report. Real figures vary with audience country and season.
export const RPM = {
  'Finance & business': [6, 20], 'Technology': [3, 9], 'Education': [3, 9], 'How-to & style': [2, 7], 'Health & fitness': [3, 8], 'Travel': [2, 6], 'Food': [2, 6], 'Autos': [2, 7],
  'News & politics': [1.5, 5], 'Gaming': [1, 4], 'Entertainment': [1, 4], 'Film & animation': [1, 4], 'Comedy': [1, 4], 'People & blogs': [1, 4], 'Sports': [1, 4], 'Pets & animals': [1, 4], 'Music': [0.5, 2], 'Shorts (any topic)': [0.02, 0.08],
};
const CAT = { 'Science & Technology': 'Technology', 'Howto & Style': 'How-to & style', 'Education': 'Education', 'Gaming': 'Gaming', 'Entertainment': 'Entertainment', 'Music': 'Music', 'Comedy': 'Comedy', 'People & Blogs': 'People & blogs', 'News & Politics': 'News & politics', 'Sports': 'Sports', 'Travel & Events': 'Travel', 'Autos & Vehicles': 'Autos', 'Film & Animation': 'Film & animation', 'Pets & Animals': 'Pets & animals', 'Nonprofits & Activism': 'Education' };
export const nicheOf = (v) => (v.short ? 'Shorts (any topic)' : CAT[v.category] || 'People & blogs');
export const earnings = (views, niche) => (RPM[niche] || RPM['People & blogs']).map((r) => (views / 1000) * r);

/* ---------- channel ---------- */
export function auditChannel(ch, details = []) {
  const vids = ch.videos.filter((v) => !v.live), med = ch.medianViews || 0;
  const withX = vids.map((v) => ({ ...v, x: outlier(v.views, med) }));
  const perMonth = uploadsPerMonth(vids.length >= 3 ? vids : ch.shorts || []);
  const recent = vids.filter((v) => v.ageHours > 72 && v.ageHours < 24 * 90), older = vids.filter((v) => v.ageHours >= 24 * 90 && v.ageHours < 24 * 365);
  const trend = recent.length >= 2 && older.length >= 3 ? median(recent.map((v) => v.views)) / median(older.map((v) => v.views)) : null;
  const viewsPerSub = ch.subs ? (med / ch.subs) * 100 : null;
  const hits = withX.filter((v) => v.x >= 2);
  const seo = details.map((d) => ({ id: d.id, title: d.title, ...scoreSEO(d) })), seoAvg = mean(seo.map((s) => s.score));
  const titleAvg = mean(vids.slice(0, 30).map((v) => scoreTitle(v.title).score));
  const eng = mean(details.map(engagement).filter(isNum));
  const gap = gaps(details);
  const f = (name, score, weight, note, fix) => ({ name, score: Math.round(clamp(score)), weight, note, fix: score < 75 ? fix : null });
  const factors = [
    viewsPerSub != null && f('Reach beyond subscribers', scale(Math.log10(viewsPerSub + 0.1), -0.3, 1.5), 20, `A typical video gets views equal to ${viewsPerSub.toFixed(1)}% of your subscribers.`, 'Your packaging may only speak to existing fans. Test titles a stranger would understand.'),
    trend != null && f('Momentum', scale(Math.log2(trend), -1.5, 0.8), 18, `The last 90 days run at ${mult(trend)} the months before.`, 'Recent uploads trail older ones. Return to the topics in your wins list.'),
    perMonth != null && f('Upload pace', scale(Math.log10(perMonth + 0.1), -1, 0.3), 5, `${perMonth.toFixed(1)} uploads a month. YouTube advises quality over frequency.`, 'Pick a pace you can hold without rushing the videos.'),
    gap.n >= 4 && f('Consistency', clamp(115 - gap.cv * 50), 3, `Gaps between uploads average ${gap.mean.toFixed(0)} days, give or take ${gap.sd.toFixed(0)}.`, "Gaps vary a lot. Breaks don't count against you, but regular viewers like knowing when to expect you."),
    titleAvg != null && f('Titles', titleAvg, 14, `Your last ${Math.min(vids.length, 30)} titles average ${Math.round(titleAvg)}.`, 'Run upcoming titles through Title lab first.'),
    seoAvg != null && f('Search basics', seoAvg, 14, `Titles, descriptions, tags and chapters average ${Math.round(seoAvg)}.`, seo.length ? `Start with "${seo.slice().sort((a, b) => a.score - b.score)[0].title}".` : ''),
    eng != null && f('Engagement', scale(eng, 0.5, 6), 8, `Likes and comments add up to ${eng.toFixed(1)}% of views.`, 'Ask one specific question per video instead of a general "like and subscribe".'),
    f('Channel page', (ch.banner ? 30 : 0) + (ch.keywords?.length ? 20 : 0) + scale((ch.fullDescription || ch.description || '').length, 0, 300) * 0.35 + (ch.links ? 15 : 0), 6, `${ch.banner ? 'Banner set' : 'No banner'}, ${ch.keywords?.length || 0} channel keywords, ${(ch.fullDescription || '').length}-character description.`, 'Fill in the banner, a clear description and channel keywords in Studio.'),
  ].filter(Boolean);
  const wins = withX.filter((v) => v.x >= 1.5).sort((a, b) => b.x - a.x).slice(0, 6), flops = withX.filter((v) => v.x < 0.5 && v.ageHours > 168).sort((a, b) => a.x - b.x).slice(0, 6);
  return { score: weighted(factors), factors, wins, flops, hits: hits.length, perMonth, trend, viewsPerSub, engagement: eng, seo, patterns: titlePatterns(withX), lengths: lengthBands(withX), best: bestTimes(details, med), titleAvg };
}
export function uploadsPerMonth(vids) {
  const a = vids.filter((v) => v.ageHours != null).slice(0, 30);
  if (a.length < 2) return null;
  const span = (a.at(-1).ageHours - a[0].ageHours) / 730.5;
  return span > 0 ? (a.length - 1) / Math.max(span, 0.1) : null;
}
function gaps(details) {
  const t = details.filter((d) => d.publishedAt).map((d) => +new Date(d.publishedAt) / 864e5).sort((a, b) => a - b);
  const g = t.slice(1).map((x, i) => x - t[i]), m = mean(g) || 0, sd = g.length ? Math.sqrt(mean(g.map((x) => (x - m) ** 2))) : 0;
  return { n: g.length, mean: m, sd, cv: m ? sd / m : 0 };
}
/** Which title traits go with above-typical views on this channel. */
export function titlePatterns(vids) {
  const a = vids.filter((v) => v.x != null);
  if (a.length < 8) return [];
  const traits = [['a number', (t) => /\d/.test(t)], ['a question', (t) => /\?/.test(t)], ['"How"', (t) => /\bhow\b/i.test(t)], ['"I" or "my"', (t) => /\b(I|I'm|my)\b/.test(t)], ['brackets', (t) => /[([]/.test(t)], ['a word in capitals', (t) => /\b[A-Z]{3,}\b/.test(t)], ['under 45 characters', (t) => t.length < 45], ['a comparison (vs)', (t) => /\bvs\b/i.test(t)]];
  return traits.map(([name, test]) => {
    const w = a.filter((v) => test(v.title)), o = a.filter((v) => !test(v.title));
    return w.length >= 3 && o.length >= 3 ? { name, n: w.length, lift: median(w.map((v) => v.x)) / (median(o.map((v) => v.x)) || 1) } : null;
  }).filter(Boolean).sort((p, q) => Math.abs(Math.log(q.lift || 0.01)) - Math.abs(Math.log(p.lift || 0.01)));
}
export function lengthBands(vids) {
  const bands = [['Under 4 min', 0, 240], ['4 to 8 min', 240, 480], ['8 to 15 min', 480, 900], ['15 to 30 min', 900, 1800], ['Over 30 min', 1800, 1e9]];
  return bands.map(([label, a, b]) => { const v = vids.filter((x) => x.seconds >= a && x.seconds < b); return { label, n: v.length, views: median(v.map((x) => x.views)) }; }).filter((b) => b.n);
}
/** 7×24 grid of publish times (viewer's local time), with how those videos did against the median. */
export function bestTimes(details, med) {
  const cells = new Map();
  for (const d of details) {
    if (!d.publishedAt) continue;
    const t = new Date(d.publishedAt), k = `${t.getDay()}-${t.getHours()}`;
    if (!cells.has(k)) cells.set(k, { day: t.getDay(), hour: t.getHours(), x: [] });
    cells.get(k).x.push(outlier(d.views, med) ?? 0);
  }
  return [...cells.values()].map((c) => ({ day: c.day, hour: c.hour, n: c.x.length, x: median(c.x) }));
}
export const MILESTONES = [100, 500, 1e3, 5e3, 1e4, 25e3, 5e4, 1e5, 25e4, 5e5, 1e6, 25e5, 5e6, 1e7, 25e6, 5e7, 1e8, 25e7, 5e8, 1e9, 1e10];
export const nextMilestone = (n) => MILESTONES.find((m) => m > n) || null;

/* ---------- comments ---------- */
export function analyseComments(list) {
  const own = list.filter((c) => !c.creator);
  const mood = { positive: 0, neutral: 0, negative: 0 };
  own.forEach((c) => mood[(c.mood = sentiment(c.text))]++);
  const ask = /\b((can|could|would|will) you (please |ever |also )?(make|do|cover|show|try|review|test|explain|build|teach)|please (make|do|cover|show|review|try|explain)|you should (make|do|try|cover|review)|(make|do) (a|another|more) (video|videos|series|tutorial|guide|review|part)|(want|need|love|like) (to see )?(a|another|more) (video|videos|series|tutorial|guide|review|part)|part (2|two)\b.*(please|when|\?)|next video (should|on|about))\b/i;
  return {
    mood,
    requests: own.filter((c) => ask.test(c.text) && c.text.length < 400).sort((a, b) => b.likes - a.likes),
    questions: own.filter((c) => /\?/.test(c.text) && !ask.test(c.text) && c.text.length > 15 && c.text.length < 400).sort((a, b) => b.likes - a.likes),
    critical: own.filter((c) => c.mood === 'negative').sort((a, b) => b.likes - a.likes),
    topics: commonPhrases(own.map((c) => c.text), { min: 3, limit: 18, sizes: [2, 1] }),
    fans: groupCount(own.map((c) => c.author)).filter(([, n]) => n > 1).slice(0, 10),
  };
}

/* ---------- tags ---------- */
/** Tags used across a set of videos, with how many use each. */
export const tagPool = (videos) => groupCount(videos.flatMap((v) => [...new Set((v.tags || []).map((t) => t.toLowerCase()))]));
export function fitTags(list, max = 500) {
  const out = [], seen = new Set();
  for (const t of list) { const k = t.toLowerCase().trim(); if (!k || seen.has(k) || k.length > 100 || tagChars([...out, k]) > max) continue; seen.add(k); out.push(k); }
  return out;
}

/* ---------- most replayed ---------- */
/** Local peaks in the heatmap, skipping the opening seconds every video has. */
export function replayPeaks(heat, n = 5) {
  if (!heat?.length) return [];
  const a = heat.slice(3);
  return a.filter((h, i) => h.v > 0.25 && h.v >= (a[i - 1]?.v ?? 0) && h.v > (a[i + 1]?.v ?? 0)).sort((p, q) => q.v - p.v).slice(0, n).sort((p, q) => p.t - q.t);
}
