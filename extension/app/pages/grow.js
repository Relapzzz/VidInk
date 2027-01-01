import { h, put, load, btn, busy, icon, toast, copy, skeleton } from '../../ui/ui.js';
import { get, update } from '../../lib/store.js';
import { yt } from '../../lib/rpc.js';
import { plural } from '../../lib/format.js';
import { auditChannel } from '../../lib/score.js';
import { channelTips } from '../../lib/grow.js';
import { ask as aiAsk, SYSTEM, wrap } from '../../lib/ai.js';
import { head, go, href, section, savePlan, aiNote, aiReady, empty, rich } from '../parts.js';

const MONTH = 30 * 864e5;
const HABITS = [
  ['Before you film', ['Write the title first. If you can\'t make it interesting, change the idea.', 'Check that people search for the topic, or that similar videos beat their own channel.', 'Decide the one thing a viewer should be able to do or feel at the end.']],
  ['The first 30 seconds', ['Show or say what the title promised straight away.', 'Skip the greeting, the logo and "before we start".', 'Give a reason to stay: a result, a problem or a question you\'ll answer.']],
  ['Title and thumbnail', ['Let them work as a pair. Don\'t repeat the title\'s words on the thumbnail.', 'Use one clear subject, and check it at phone size.', 'If Studio offers you "Test & compare", use it to try different thumbnails.']],
  ['On upload day', ['Reply to early comments and pin a question.', 'Share it where the topic is already being discussed, not everywhere.', 'Wait a few days before you judge it. Many videos grow slowly from search.']],
  ['Keep people watching', ['Group related videos in playlists with a searchable name.', 'End on the next video, not on a goodbye.', 'Turn a question that keeps coming up in comments into a video.']],
];

function tipRow(t, act, lead) {
  const go1 = t.to.url ? h('a.btn.sm', { class: lead ? 'pri' : '', href: t.to.url, target: '_blank', rel: 'noopener' }, t.to.label) : h('a.btn.sm', { class: lead ? 'pri' : '', href: href(t.to.page, t.to.params) }, t.to.label);
  return h('article.advice', { data: { id: t.id } }, h('div.stack.sm', h('div.row.wrap', h('h3', lead ? h('span.mark', t.title) : t.title), t.signal && h('span.tag', t.signal)), h('p.small', t.why), h('ol.steps', t.steps.map((s) => h('li', s)))),
    h('div.row.wrap', go1, t.plan && btn('Add to planner', () => savePlan(t.plan), { ic: 'plus', cls: 'sm' }), btn('Done', () => act(t, 'done'), { ic: 'check', cls: 'sm' }), btn('Not for me', () => act(t, 'no'), { cls: 'sm quiet' }), t.mins && h('span.small.dim', `About ${t.mins} min`)));
}
/** YouTube's own account of what it weighs, so nobody has to guess at tricks. */
const signals = () => section('How YouTube decides who sees a video', "YouTube says there's no favoured format, and that the system follows what viewers do.", h('div.signals', [
  ['Choose it', 'When it\'s shown, do people click, ignore it or press "Not interested"?', 'Your title, thumbnail and topic'], ['Keep watching', 'How long they stay, and how much of the video they watch.', 'Your opening and pace'],
  ['Enjoy it', 'Likes, and the surveys YouTube shows after a video.', 'Delivering what you promised'], ['Outside your control', 'How many people care about the topic, what else is competing, and the season.', 'Pick topics with rising interest'],
].map(([a, b, c]) => h('div.stack.sm', h('b', a), h('p.small', b), h('p.small.dim', `What you can do: ${c.toLowerCase()}.`)))),
  h('p.small', { style: { 'margin-top': '16px' } }, "YouTube also says that upload time isn't known to affect long-term views, that taking a break isn't penalised, and that quality matters more than frequency. ", h('a', { href: 'https://support.google.com/youtube/answer/16533387', target: '_blank', rel: 'noopener' }, "Read YouTube's explanation")));
const habits = () => section('Habits that help any channel', null, h('div.habits', HABITS.map(([t, l]) => h('details', h('summary', t, icon('chev')), h('ul', l.map((x) => h('li', x)))))));

export default async function (root) {
  const { myChannel } = await get('settings'), out = h('div');
  put(root, head('Growth tips', 'What to do next, worked out from your own videos. Each tip shows the numbers behind it.'), out);
  if (!myChannel) return void put(out, h('div.stack.lg', empty('Get tips for your channel', 'Add your channel and VidInk will compare your videos with each other to find what to repeat and what to fix.', btn('Add my channel', () => go('welcome'), { cls: 'pri' })), signals(), habits()));
  await load(out, async () => {
    const ch = await yt.channel(myChannel, 2), ids = ch.videos.filter((v) => !v.live).slice(0, 24).map((v) => v.id);
    const details = await yt.videos(ids.length ? ids : ch.shorts.slice(0, 15).map((v) => v.id)), a = auditChannel(ch, details), all = channelTips(ch, a, details, await get('analytics'), Object.values(await get('niches')).sort((x, y) => y.at - x.at).find((n) => (ch.keywords || []).concat(details.flatMap((d) => d.tags), ch.videos.map((v) => v.title)).join(' ').toLowerCase().includes(n.topic.toLowerCase())));
    const box = h('div'), planOut = h('div'), ready = await aiReady(), note = await aiNote('It can turn these tips into a four-week plan.');
    const draw = async () => {
      const marks = await get('tips'), off = (t) => marks[t.id] && (marks[t.id].state === 'no' || Date.now() - marks[t.id].t < MONTH);
      const open = all.filter((t) => !off(t)), hidden = all.filter(off), done = Object.values(marks).filter((m) => m.state === 'done' && Date.now() - m.t < MONTH).length;
      const act = async (t, state) => { await update('tips', (m) => ({ ...m, [t.id]: { state, t: Date.now() } })); toast(state === 'done' ? 'Nice work. It comes back in a month if the numbers still say so.' : 'Hidden. You can bring it back below.'); draw(); };
      const back = async (t) => { await update('tips', ({ [t.id]: _, ...m }) => m); draw(); };
      put(box, h('div.stack.lg',
        !open.length && h('p.finding', 'You\'re on top of everything VidInk checks. Keep publishing and look again next week.'),
        open.length > 0 && section('Do these first', done ? `${plural(done, 'tip')} done in the last 30 days.` : null, h('div.advices', open.slice(0, 3).map((t, i) => tipRow(t, act, i === 0)))),
        open.length > 3 && section('Also worth doing', null, h('div.advices', open.slice(3).map((t) => tipRow(t, act)))),
        hidden.length > 0 && h('details.hidden-tips', h('summary', `Done or hidden (${hidden.length})`, icon('chev')), h('div.list', hidden.map((t) => h('div.row.between', h('span.small', t.title), btn('Bring back', () => back(t), { cls: 'sm quiet' })))))));
    };
    await draw();
    const plan = (b) => busy(b, async () => {
      const text = await aiAsk({ system: SYSTEM, prompt: `Write a realistic four-week plan for my YouTube channel using only the findings below. Each week: one main goal, the video to work on, and two small fixes. Match my current upload pace instead of raising it sharply. Use short headings and bullets, under 350 words. Don't promise view or subscriber numbers.\n${wrap({ channel: ch.title, subscribers: ch.subs, typicalViews: ch.medianViews, uploadsPerMonth: a.perMonth && +a.perMonth.toFixed(1), findings: all.slice(0, 8).map((t) => ({ do: t.title, because: t.why })), bestVideos: a.wins.slice(0, 5).map((v) => v.title) })}` });
      put(planOut, h('div.stack', rich(text), h('div', btn('Copy', () => copy(text, 'Plan copied'), { ic: 'copy', cls: 'sm' }))));
    });
    return h('div.stack.lg', box, h('div.panel.stack', h('div.row.between.wrap', h('div', h('h2', 'Your next four weeks'), h('p.small.dim', 'A week-by-week plan built from the tips above.')), ready && btn('Write my plan', (e) => plan(e.currentTarget), { cls: 'pri', ic: 'spark' })), note, planOut), h('div.row.between.wrap', h('div', h('h2', 'Road to earning'), h('p.small.dim', 'Track subscribers, watch hours and Shorts views against YouTube\'s current requirements.')), h('a.btn', { href: '#monetize' }, 'Open Monetization')), signals(), habits());
  }, h('div.stack', h('p.dim', 'Comparing your recent videos with each other.'), skeleton(5)));
}
