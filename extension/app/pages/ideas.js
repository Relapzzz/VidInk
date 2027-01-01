import { h, put, load, btn, busy, xTag, skeleton, icon } from '../../ui/ui.js';
import { get } from '../../lib/store.js';
import { yt } from '../../lib/rpc.js';
import { ask as aiAsk, SYSTEM, wrap } from '../../lib/ai.js';
import { compact, mult, uniq } from '../../lib/format.js';
import { outlier, templateTitles, focusKeyword } from '../../lib/score.js';
import { commonPhrases, isName } from '../../lib/words.js';
import { head, ask, go, section, savePlan, aiNote, aiReady, href, ytLink, empty } from '../parts.js';
import { findOutliers } from './outliers.js';

/**
 * What the channel is about, never its own name. Repeated phrases are the best sign; after that, repeated
 * single words; then the subject of its best video.
 */
async function myTopics(id) {
  const ch = await yt.channel(id), d = await yt.videos(ch.videos.slice(0, 12).map((v) => v.id));
  const texts = [...ch.videos.map((v) => v.title), ...d.map((v) => v.tags.join(' . ')), ...d.map((v) => v.tags.join(' . ')), (ch.keywords || []).join(' . ')];
  const found = commonPhrases(texts, { min: 2, limit: 60, sizes: [3, 2, 1] }).map(([t]) => t).filter((t) => !isName(t, ch.title) && t.length > 3 && !VAGUE.test(t));
  const multi = found.filter((t) => t.includes(' ')), single = found.filter((t) => !t.includes(' ')), best = d.slice().sort((a, b) => b.views - a.views).map((v) => focusKeyword(v)).filter((t) => t && !isName(t, ch.title));
  return { ch, topics: uniq([...multi, ...single, ...best]).slice(0, 8) };
}
const VAGUE = /^(thing|things|people|time|times|year|years|day|days|life|make|made|need|know|want|best|better|first|last|next|new|good|great|every|ever|never|actually|begging|please|this|20\d\d|youtube|youtuber|vlog|shorts?)$/;
const idea = (title, why, plan, extra) => h('div.row.between.top', { style: { gap: '16px' } }, h('div.stack.sm', h('b', title), h('p.small.dim', why)), h('div.row', { style: { flex: 'none' } }, extra, btn('Save', () => savePlan({ title, ...plan }), { ic: 'plus', cls: 'sm' })));

export default async function (root, { q }) {
  const { myChannel } = await get('settings'), out = h('div'), note = await aiNote('Ideas below still come from live data.');
  put(root, head('Ideas', 'Every idea shows the evidence behind it: a video that beat its channel, a question people search, or a win of your own worth repeating.'), ask({ label: 'Topic', value: q || '', placeholder: myChannel ? 'Leave empty to use your channel\'s topics' : 'e.g. indoor plants', button: 'Get ideas', onsubmit: (v) => go('ideas', { q: v }) }), out);
  if (!q && !myChannel) return void put(out, empty('Tell VidInk your topic', 'Or add your channel and it will work out your topics from what you already post.', btn('Add my channel', () => go('welcome'))));
  await load(out, async () => {
    const mine = myChannel ? await myTopics(myChannel) : null, topic = q || mine.topics[0];
    if (!topic) return empty('What is your channel about?', "Your titles and tags don't repeat a topic clearly enough to guess. Type one above to get ideas for it.");
    const tracked = Object.values(await get('channels')).filter((c) => !c.mine);
    const [outs, qs, rivals] = await Promise.all([findOutliers(topic, 'monthTop'), Promise.all([`how to ${topic}`, `why ${topic}`, `${topic} vs`, `${topic} mistakes`, `best ${topic}`].map((x) => yt.suggest(x).catch(() => []))),
      Promise.all(tracked.slice(0, 8).map((c) => yt.channel(c.id).catch(() => null)))]);
    const hot = outs.filter((v) => v.x >= 2).slice(0, 6), asks = uniq(qs.flatMap((a) => a.slice(0, 3))).slice(0, 10);
    const rival = rivals.filter(Boolean).flatMap((c) => c.videos.filter((v) => v.ageHours < 24 * 60 && !v.live).map((v) => ({ ...v, channel: c.title, x: outlier(v.views, c.medianViews) }))).filter((v) => v.x >= 1.5).sort((a, b) => b.x - a.x).slice(0, 5);
    const wins = mine ? mine.ch.videos.map((v) => ({ ...v, x: outlier(v.views, mine.ch.medianViews) })).filter((v) => v.x >= 1.8).sort((a, b) => b.x - a.x).slice(0, 4) : [];
    const aiOut = h('div');
    const gen = (b) => busy(b, async () => {
      const r = await aiAsk({ system: SYSTEM, json: true, prompt: `Suggest 8 video ideas about "${topic}". Base each on the evidence below, and change the angle rather than copying a title.\n${wrap({ videosThatBeatTheirChannel: hot.map((v) => ({ title: v.title, multiple: +v.x.toFixed(1) })), searches: asks, myBestVideos: wins.map((v) => v.title) })}\nReturn a JSON array of {"title": string under 60 characters, "why": one sentence naming the evidence, "hook": the first sentence to say on camera}.` });
      put(aiOut, h('div.list', r.map((x) => idea(x.title, x.why, { notes: `Hook: ${x.hook || ''}`, keyword: topic }))));
    });
    return h('div.stack.lg',
      !q && mine.topics.length > 1 && h('div.row.wrap', h('span.small.dim', 'Your topics:'), h('div.chips', mine.topics.map((t) => h('a.chip', { href: href('ideas', { q: t }), class: t === topic ? 'on' : '' }, t)))),
      h('div.panel.stack', h('div.row.between.wrap', h('div', h('h2', `Written for you: ${topic}`), h('p.small.dim', 'AI turns the evidence below into fresh angles.')), (await aiReady()) && btn('Write 8 ideas', (e) => gen(e.currentTarget), { cls: 'pri', ic: 'spark' })), note, aiOut),
      h('div.cols.even',
        section('Working right now', `Recent videos about "${topic}" that beat their own channel.`, hot.length ? h('div.list', hot.map((v) => idea(v.title, `${v.channel} got ${compact(v.views)} views, ${mult(v.x)} its usual.`, { title: '', keyword: topic, notes: `Angle from: ${v.title}\n${ytLink(v.id)}` }, xTag(v.x)))) : h('p.dim', 'No clear outliers this month. Try a broader topic.')),
        section('People are searching', 'From YouTube autocomplete.', asks.length ? h('div.list', asks.map((x) => h('div.row.between', h('a', { href: href('keywords', { q: x }) }, x), btn('Save', () => savePlan({ title: '', keyword: x }), { ic: 'plus', cls: 'sm' })))) : h('p.dim', 'No suggestions for this topic.'))),
      wins.length > 0 && section('Your wins worth a sequel', 'Your audience already said yes to these.', h('div.list', wins.map((v) => idea(v.title, `${mult(v.x)} your typical views. Go deeper, update it, or try the opposite.`, { title: `Follow-up: ${v.title}`, notes: ytLink(v.id) }, xTag(v.x))))),
      tracked.length > 0 ? section('From your competitors', 'Above their usual in the last two months.', rival.length ? h('div.list', rival.map((v) => idea(v.title, `${v.channel}, ${mult(v.x)} its usual.`, { title: '', notes: `Angle from: ${v.title}\n${ytLink(v.id)}` }, xTag(v.x)))) : h('p.dim', 'Nothing has broken out lately.')) : h('p.small.dim', h('a', { href: '#competitors' }, 'Track a few competitors'), ' and their breakout videos will show up here.'),
      section('Title shapes to try', null, h('div.chips', templateTitles(topic).slice(0, 8).map((t) => h('button.chip', { type: 'button', onclick: () => savePlan({ title: t, keyword: topic }) }, icon('plus'), t)))));
  }, h('div.stack', h('p.dim', 'Gathering evidence. A new topic takes 10 to 20 seconds.'), skeleton(5)));
}
