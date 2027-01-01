// What's rising in a niche, and what a channel should do next. Pure functions: data in, reasons out.
import { median, mult, compact, plural, clamp } from './format.js';
import { commonPhrases, tokens, isName, STOP } from './words.js';

// Words that turn up in any title. A phrase made only of these says nothing about a topic.
const DULL = new Set('thing things people person man woman guy girl time times year years month months day days week weeks hour hours min mins minute minutes second seconds today tomorrow tonight before after until during without while live part episode full official trailer latest update updates news new best worst top first last next good great bad big small every ever never always need know want make making made better start started starting stop stopped side way ways idea ideas tip tips trick tricks guide easy simple simply fast quick quickly free real really truth honest honestly begging politely please finally actually literally short shorts viral trending subscribe youtube channel follow comment reaction review reviews try tried trying use used using work works working look looks looking come coming take takes taking find found show shows think feel learn become becoming becomes give gives gave buy worth build yummy tell told says said call called keep help start end beginner beginners complete ultimate perfect amazing crazy insane january february march april may june july august september october november december'.split(' '));
/**
 * Phrases several different channels are using in new uploads, compared with how often they came up before.
 * @param recent last week's videos, with `x` (views vs that channel's usual)  @param before older videos on the same topic
 */
export function risingTopics(recent, before, topic = '') {
  if (recent.length < 4) return [];
  const own = new Set(tokens(topic)), pad = (v) => ` ${tokens(v.title).join(' ')} `;
  const now = recent.map((v) => ({ v, t: pad(v) })), old = before.map(pad), stem = (w) => w.replace(/s$/, ''), dull = (w) => DULL.has(w) || STOP.has(w) || /['’]/.test(w) || /^\d+$/.test(w) || [...own].some((o) => stem(o) === stem(w));
  const found = commonPhrases(recent.map((v) => v.title), { min: 2, limit: 80 }).map(([phrase]) => {
    const words = phrase.split(' '), one = words.length === 1;
    if (words.every(dull) || /^(vs|versus)$/.test(words[0]) || /^(vs|versus)$/.test(words.at(-1)) || (one && phrase.length < 3)) return null;
    const hits = now.filter((x) => x.t.includes(` ${phrase} `)).map((x) => x.v), channels = new Set(hits.map((v) => v.channelId)).size;
    // One channel repeating itself isn't a trend, and a single word needs more agreement than a phrase.
    if (channels < (one ? 3 : 2) || hits.some((v) => isName(phrase, v.channel || ''))) return null;
    const was = old.filter((t) => t.includes(` ${phrase} `)).length, growth = (hits.length / recent.length) / ((was + 0.5) / Math.max(old.length, 1));
    const state = old.length < 8 ? 'seen' : growth < 1.5 ? 'steady' : was === 0 ? 'new' : 'rising';
    if (one && state === 'steady') return null; // a common word staying common isn't news
    const lift = median(hits.map((v) => v.x));
    if (one && lift < 0.8) return null;
    const best = hits.slice().sort((a, b) => (b.x ?? 0) - (a.x ?? 0))[0];
    return { phrase, state, channels, n: hits.length, was, growth, lift, best, rank: (state === 'steady' ? 0.3 : 1) * (one ? 0.6 : 1) * channels * clamp(lift ?? 0.5, 0.2, 5) * clamp(growth, 0.5, 4) };
  }).filter(Boolean).sort((a, b) => b.rank - a.rank);
  const kept = [], within = (a, b) => ` ${a} `.includes(` ${b} `) || a.split(' ').filter((w) => b.split(' ').includes(w)).length >= 2;
  for (const t of found) if (!kept.some((k) => within(k.phrase, t.phrase) || within(t.phrase, k.phrase))) kept.push(t);
  return kept.slice(0, 8);
}

/* ---------- growth tips ---------- */
const DAY = 24;
const short = (t) => (t.length > 60 ? `${t.slice(0, 57).trimEnd()}...` : t);
/**
 * Tips drawn from the channel's own numbers. Each has the evidence, the steps and where to do it.
 * `impact` only sets the order.
 */
/** Which of the things YouTube says it weighs each tip works on. See support.google.com/youtube/answer/16533387. */
const SIGNAL = { sequel: 'Topic', momentum: 'Topic', niche: 'Topic', ctr: 'Choose it', repack: 'Choose it', pattern: 'Choose it', reach: 'Choose it', avp: 'Keep watching', length: 'Keep watching', chapters: 'Keep watching', links: 'Come back', shorts: 'Topic', 'shorts-bridge': 'Come back', question: 'Enjoy it', pace: 'Come back', gaps: 'Come back', page: 'Come back', descriptions: 'Search' };
export function channelTips(ch, a, details = [], analytics = null, niche = null) {
  const out = [], tip = (id, impact, mins, title, why, steps, to, plan) => out.push({ id, impact, mins, title, why, steps, to, plan, signal: SIGNAL[id.split(':')[0]] || null });
  const factor = (n) => a.factors.find((f) => f.name === n), weak = (n) => factor(n)?.fix;
  const longs = ch.videos.filter((v) => !v.live);

  const win = a.wins.find((v) => v.x >= 2 && v.ageHours < 365 * DAY);
  if (win) tip(`sequel:${win.id}`, 95, null, `Make a follow-up to "${short(win.title)}"`, `It got ${mult(win.x)} your typical views, so you already know people want this.`, ['Read its comments for what viewers still ask.', 'Pick one angle: go deeper, update it, or try the opposite.', "Link the two videos with an end screen, so one feeds the other."], { page: 'comments', params: { id: win.id }, label: 'Read its comments' }, { title: `Follow-up: ${win.title}`, notes: `Follows https://www.youtube.com/watch?v=${win.id}` });

  const rows = (analytics?.rows || []).filter((r) => r.imp > 0 && r.ctr != null), mImp = median(rows.map((r) => r.imp)), mCtr = median(rows.map((r) => r.ctr)), mAvp = median(rows.map((r) => r.avp));
  if (rows.length >= 5) {
    const unseen = rows.filter((r) => r.imp >= mImp && r.ctr < mCtr * 0.75).sort((p, q) => q.imp - p.imp)[0];
    if (unseen) tip(`ctr:${unseen.id}`, 92, 30, `Change the thumbnail on "${short(unseen.title)}"`, `YouTube showed it ${compact(unseen.imp)} times, but only ${unseen.ctr.toFixed(1)}% clicked. Your usual is ${mCtr.toFixed(1)}%.`, ['Keep one subject and at most four words.', 'Check it at phone size beside competing videos.', 'Compare the click rate again after a week.'], { page: 'thumbs', params: { k: unseen.title }, label: 'Open Thumbnail lab' });
    const left = rows.filter((r) => r.avp != null && r.ctr >= mCtr && r.avp < mAvp * 0.75).sort((p, q) => q.imp - p.imp)[0];
    if (left) tip(`avp:${left.id}`, 85, 15, `Find where viewers leave "${short(left.title)}"`, `People click it, but watch ${left.avp.toFixed(0)}% on average. Your usual is ${mAvp.toFixed(0)}%.`, ['Open its retention graph in YouTube Studio.', 'Note the first steep drop and what happens on screen there.', 'Cut that kind of moment from your next video.'], { page: 'script', params: {}, label: 'Plan a tighter script' });
  } else tip('studio', 60, 5, 'Bring in your Studio numbers', "Click rate and watch time are private to you, so VidInk can't see them yet. They show which videos need a new thumbnail and which lose people early.", ['Export "Table data.csv" from Studio.', 'Drop it on the Analytics page. It stays in your browser.'], { page: 'analytics', label: 'Import the file' });

  const flop = a.flops.find((v) => v.ageHours < 180 * DAY);
  if (flop) tip(`repack:${flop.id}`, 82, 20, `Give "${short(flop.title)}" a new title and thumbnail`, `It's at ${mult(flop.x)} your typical views. New packaging is the cheapest way to give a finished video another chance.`, ['Write three titles that promise one clear result.', "Change the thumbnail too, so it doesn't repeat the title.", 'VidInk logs views per hour before and after the swap.'], { page: 'titles', params: { t: flop.title }, label: 'Open Title lab' });

  const p = a.patterns.find((x) => x.lift >= 1.3 && Number.isFinite(x.lift));
  if (p) tip(`pattern:${p.name}`, 74, 5, /^under/.test(p.name) ? `Keep more titles ${p.name}` : `Write more titles with ${p.name}`, `On your channel, those ${plural(p.n, 'video')} typically get ${mult(p.lift)} the views of the rest. It's a pattern, not proof, so keep testing it.`, ['Try it on your next two uploads.', 'Check "Title habits" in your audit to see if it holds.'], { page: 'titles', params: {}, label: 'Write a title' });

  const bands = a.lengths.filter((b) => b.n >= 3), top = bands.slice().sort((x, y) => y.views - x.views)[0];
  if (bands.length > 1 && top.views >= (ch.medianViews || Infinity) * 1.3) tip(`length:${top.label}`, 68, null, `Plan another video that runs ${top.label.toLowerCase()}`, `Your ${plural(top.n, 'video')} at that length typically get ${compact(top.views)} views. Your usual is ${compact(ch.medianViews)}.`, ['Pick a topic that fits the length naturally.', "Don't pad: cut anything that repeats."], { page: 'ideas', label: 'Find a topic' });

  const lead = niche?.traits?.find((t) => t.lift >= 1.4 && !a.patterns.some((x) => x.name === t.name && x.lift < 0.9));
  if (niche?.n >= 15 && (niche.best || lead)) tip(`niche:${niche.topic}:${niche.best || lead.name}`, 78, null, niche.best ? `Try a ${niche.topic} video that runs ${niche.best.toLowerCase()}` : `Try ${lead.name} in your next title`, niche.best ? `That length is doing best among ${plural(niche.n, 'new video')} on "${niche.topic}" this week.` : `In ${plural(niche.n, 'new video')} on "${niche.topic}" this week, videos whose titles have ${lead.name} typically got ${mult(lead.x)} their channel's usual views, against ${mult(lead.base)} for the rest.`, ['See which videos are behind it on the Trending page.', 'Use it only where it suits your idea.'], { page: 'trends', params: { q: niche.topic }, label: 'See the videos' });

  if (weak('Momentum')) tip('momentum', 88, null, 'Go back to the topics that worked', factor('Momentum').note, ['List your five best videos from the past year.', 'Look for the topic or promise they share.', 'Make your next upload about that.'], { page: 'audit', label: 'See what worked' });
  if (weak('Reach beyond subscribers')) tip('reach', 72, 15, 'Write for people who have never heard of you', factor('Reach beyond subscribers').note, ['Show your next title to someone outside your niche.', 'Ask what they think the video is about.', "Rewrite it if they can't say."], { page: 'titles', params: {}, label: 'Open Title lab' });

  const missing = (name, min = 0) => a.seo.filter((s) => s.factors.some((f) => f.name === name && f.fix && f.score <= min)).map((s) => details.find((d) => d.id === s.id)).filter(Boolean).sort((x, y) => y.views - x.views);
  const noCh = missing('Chapters', 40), noText = missing('Description depth', 50), noLink = missing('Links', 40), many = (l) => l.length >= 3 && l.length >= details.length * 0.4;
  if (many(noCh)) tip('chapters', 55, 10, `Add chapters to ${plural(noCh.length, 'video')}`, `They have fewer than three timestamps. Chapters help viewers find the part they came for. Start with "${short(noCh[0].title)}", the most viewed.`, ['List at least three timestamps in the description.', 'Start the first at 0:00.', 'Make each chapter 10 seconds or longer.'], { page: 'video', params: { id: noCh[0].id }, label: 'Open that video' });
  if (many(noText)) tip('descriptions', 52, 10, `Write fuller descriptions on ${plural(noText.length, 'video')}`, `They run under 75 words. YouTube uses the description to understand a video. Start with "${short(noText[0].title)}".`, ['Say what the video covers in the first two lines.', 'Add who it helps and what to watch next.'], { page: 'describe', params: { t: noText[0].title }, label: 'Write one' });
  if (many(noLink)) tip('links', 50, 10, 'Send viewers to another of your videos', `${plural(noLink.length, 'recent video')} of yours ${noLink.length === 1 ? 'has' : 'have'} no links in the description.`, ['Add an end screen that points to one related video.', 'Say out loud why to watch it next.', 'Link it in the description and a pinned comment.'], { page: 'video', params: { id: noLink[0].id }, label: 'Open your top one' });

  if (weak('Upload pace')) tip('pace', 64, 15, 'Plan your next four videos', `${factor('Upload pace').note} More videos give viewers more chances to find you, but only if each one is good.`, ['Pick a pace you could hold for three months without rushing.', 'Put four ideas in the planner with dates.'], { page: 'planner', label: 'Open the planner' });
  else if (factor('Consistency')?.score < 50) tip('gaps', 30, 15, 'Let viewers know when to expect you', factor('Consistency').note, ['Finish one spare video before you need it.', 'If you take a break, tell your viewers first.'], { page: 'planner', label: 'Open the planner' });
  if (weak('Engagement')) tip('question', 45, 5, 'Ask one specific question in each video', factor('Engagement').note, ['Ask something viewers can answer in a few words.', 'Pin your own answer as the first comment.', 'Reply to early comments on upload day.'], { page: 'comments', label: 'See your comments' });

  if (longs.length >= 5 && !ch.shorts?.length) tip('shorts', 42, 45, 'Test three Shorts cut from videos you already have', 'You have no Shorts yet. They reach people who may never see your longer videos.', ['Choose the most surprising 20 to 40 seconds of a strong video.', 'Start on the action, with no intro.', 'Set that video as the related video on the Short.'], { page: 'audit', label: 'Pick a strong video' });
  else if (ch.medianShortViews > (ch.medianViews || 0) * 2 && longs.length) tip('shorts-bridge', 58, 15, 'Lead your Shorts viewers to longer videos', `A typical Short gets ${compact(ch.medianShortViews)} views and a typical video gets ${compact(ch.medianViews)}.`, ['Add a related video to your best Shorts in Studio.', 'Make the next Short a teaser for one long video.'], { page: 'audit', label: 'See your best ones' });

  const page = [!ch.banner && 'a banner', !ch.keywords?.length && 'channel keywords', (ch.fullDescription || ch.description || '').length < 150 && 'a fuller description', !ch.links && 'links'].filter(Boolean);
  if (page.length) tip('page', 40, 10, 'Finish your channel page', `It's missing ${page.length > 1 ? `${page.slice(0, -1).join(', ')} and ${page.at(-1)}` : page[0]}. New viewers check it before they subscribe.`, ['In Studio, open Customization.', 'Say who the channel is for and what you post.'], { url: 'https://studio.youtube.com/', label: 'Open Studio' });
  return out.sort((x, y) => y.impact - x.impact);
}

/** Partner Program minimums, used only when YouTube's Help page can't be read. Checked January 2027. */
export const PARTNER = [
  { name: 'Memberships and fan funding', subs: 500, uploads: 3, hours: 3000, shorts: 3e6 },
  { name: 'Ad revenue', subs: 1000, uploads: 0, hours: 4000, shorts: 1e7 },
];
export const uploadsIn = (ch, days) => [...ch.videos, ...(ch.shorts || [])].filter((v) => v.ageHours != null && v.ageHours <= days * DAY).length;
