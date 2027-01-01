// What a channel is about, worked out from its own videos. Everything that follows trends depends on this.
import { uniq } from './format.js';
import { focusKeyword } from './score.js';
import { isName, ngrams, tokens, overlap, STOP } from './words.js';

// Words that say how a video is made or sold, not what it is about.
const VAGUE = new Set('thing things people person time times year years month months week weeks day days hour hours minute minutes life make makes making made need needs know want best better worst first last next new old good great bad big small every ever never always actually really truth honest begging please this feel learn start started starting stop stopped try tried trying test tested testing use used using get getting give gave find found buy bought build building watch review reviews reviewed impressions unboxing unboxed explained explain reaction reacts reacting update updates news latest full official trailer teaser clip clips highlights live stream part episode ep season vlog vlogs video videos youtube youtuber youtubers channel shorts short viral trending subscribe tips tip tricks trick hack hacks guide tutorial beginner beginners ultimate complete easy simple quick fast free cheap cheapest expensive vs versus challenge day1 world most more less only real fake secret secrets why how what when who vlogger vloggers compilation funny crazy insane amazing perfect much something thought happens happened look looks looking biggest smallest strongest investigated win lose survive pro total full'.split(' '));
// The same kind of filler in other common languages.
const FILLER = new Set('की के का को और में से है हैं वाला वाली वाले कैसे क्या यह ये इस एक भी पर ने तो ही हो करें करे बनाएं बनाये ka ki ke ko hai hain kaise kya mein me se aur wala wali wale banaye kare karo ye yeh el la los las un una unos de del y en con por para que como mi tu su es lo al más muy le les des du et est dans pour avec sur mon ma ce cette der die das ein eine und ist mit für auf von den dem im nicht wie ich o os um uma e do da dos das no na com não meu yang dan di ke untuk dengan ini itu cara ve bir için bu nasıl في من على مع هذا كيف и в на с не как что это для по'.split(' '));
const weak = (x) => VAGUE.has(x) || FILLER.has(x) || STOP.has(x) || /^\p{N}+$/u.test(x) || /['’]/.test(x) || [...x].length < 2;
/** "10 habits make" → "habits": drop numbers and empty words from both ends of a phrase. */
export function trimTopic(p) {
  const w = tokens(p);
  while (w.length && weak(w[0])) w.shift();
  while (w.length && weak(w.at(-1)) && !(w.length > 1 && /^\p{N}+$/u.test(w.at(-1)))) w.pop(); // keep "iphone 20"
  return w.join(' ');
}
const parts = (title) => title.split(/[|:•·()[\]{}!?.,"“”„/\\]|\s[-–—~]\s|#/).map((s) => s.trim()).filter(Boolean);

/**
 * Phrases that come up in several different videos. Titles count most, because viewers see them.
 * @param vids [{ title, tags? }]
 */
export function rankTopics(vids, name = '', handle = '') {
  const flat = (s) => tokens(s).join(''), names = [flat(name), flat(handle)].filter((x) => x.length > 2);
  const seen = new Map();
  for (const v of vids) {
    const mine = new Map(), add = (text, inTitle) => { for (const n of [3, 2, 1]) for (const g of ngrams(text, n)) { const t = trimTopic(g); if (t) mine.set(t, mine.get(t) || inTitle); } };
    for (const s of parts(v.title)) add(s, true);
    for (const t of v.tags || []) add(t, false);
    for (const [t, inTitle] of mine) { const e = seen.get(t) || { t, n: 0, titles: 0 }; e.n++; if (inTitle) e.titles++; seen.set(t, e); }
  }
  const all = [...seen.values()].filter((e) => {
    if (e.n < 2 || !e.titles) return false; // tags that never reach a title are usually the channel's own branding
    if (names.includes(flat(e.t))) return false;
    // A creator's name rarely fills their titles. A word like "fitness" in "Fitness with Sam" does.
    const own = isName(e.t, name) || tokens(name).some((w) => tokens(e.t).some((x) => x.length > 3 && w.startsWith(x)));
    return !own || e.titles >= Math.max(3, vids.length * 0.25);
  }).map((e) => { const size = e.t.split(' ').length; return { ...e, score: (e.titles + (e.n - e.titles) * 0.4) * (size === 1 ? 1 : 1.7) }; }).sort((a, b) => b.score - a.score || b.t.length - a.t.length);
  const kept = [];
  for (const e of all) if (!kept.some((k) => overlap(k.t, e.t) >= 0.5 || overlap(e.t, k.t) >= 0.5)) kept.push(e);
  return { topics: kept.slice(0, 8).map((e) => e.t), vocab: all.filter((e) => !e.t.includes(' ') && e.t.length > 2).slice(0, 60).map((e) => e.t) };
}

/** Topics the creator typed in Settings always come first. */
export async function channelTopics(yt, id, chosen = []) {
  const ch = await yt.channel(id), pool = ch.videos.length >= 5 ? ch.videos : [...ch.videos, ...ch.shorts], d = await yt.videos(pool.slice(0, 12).map((v) => v.id)), tags = new Map(d.map((v) => [v.id, v.tags]));
  const { topics, vocab } = rankTopics(pool.slice(0, 40).map((v) => ({ title: v.title, tags: tags.get(v.id) })), ch.title, ch.handle);
  const best = d.slice().sort((a, b) => b.views - a.views).map((v) => trimTopic(focusKeyword(v))).filter((t) => t && !isName(t, ch.title));
  return { ch, topics: uniq([...chosen, ...topics, ...(topics.length < 3 ? best : [])]).slice(0, 8), vocab, sample: pool.slice(0, 30).map((v) => v.title).join('. ') };
}
