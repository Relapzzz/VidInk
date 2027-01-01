import { h, put, load, btn, busy, field, skeleton, toast, tabs, bars } from '../../ui/ui.js';
import { get, update } from '../../lib/store.js';
import { live } from '../../lib/rpc.js';
import { mult, plural, ago, compact } from '../../lib/format.js';
import { ask as aiAsk, SYSTEM, wrap } from '../../lib/ai.js';
import { head, ask, go, href, section, savePlan, aiNote, aiReady, empty, regionSelect, REGIONS, ytLink } from '../parts.js';
import { card } from './outliers.js';
import { myTopics, idea } from './ideas.js';

const STATE = { new: ['good', 'New this week'], rising: ['good', 'Rising'], steady: ['', 'Steady'], seen: ['', 'This week'] };
const row = (title, tag, why, link, ...actions) => h('div.row.between.top.trend', h('div.stack.sm', h('div.row.wrap', title, tag), why && h('p.small.dim', why), link), h('div.row', { style: { flex: 'none' } }, actions));
const out = (url, text) => h('a.small.clip2', { href: url, target: '_blank', rel: 'noopener noreferrer' }, text);
const check = (q) => h('a.btn.sm', { href: href('keywords', { q }) }, 'Check on YouTube');
const save = (keyword, notes, title = '') => btn('Save', () => savePlan({ title, keyword, notes }), { ic: 'plus', cls: 'sm' });
const fitTag = (x) => x.fits && h('span.tag.good', `Fits "${x.fits}"`);

/** Plain findings about what is working in a niche, from live videos. */
export function worksNow(p) {
  const up = p.traits.filter((t) => t.lift >= 1.25).slice(0, 3), down = p.traits.filter((t) => t.lift <= 0.8).slice(0, 2), lines = [
    ...up.map((t) => [`Titles with ${t.name}`, `Typically ${mult(t.x)} their channel's usual views, against ${mult(t.base)} without (${plural(t.n, 'video')}).`]),
    ...down.map((t) => [`Go easy on titles with ${t.name}`, `Typically ${mult(t.x)} their channel's usual views, against ${mult(t.base)} without (${plural(t.n, 'video')}).`]),
    p.best && [`Videos that run ${p.best.toLowerCase()}`, `Typically ${mult(p.bestX)} their channel's usual views, the strongest length this week.`],
    p.smallWins >= 2 && [`${p.smallWins} small channels broke through`, "Each has under 10,000 subscribers and at least doubled its usual views. That shows it can be done here, not how often: videos few people saw don't reach this list."],
  ].filter(Boolean);
  return lines.length ? h('div.list', lines.map(([a, b]) => h('div', h('b', a), h('p.small.dim', b)))) : h('p.dim', "No title style or length is clearly ahead this week, so choose what suits the video. Topic and delivery matter more here.");
}

export default async function (root, { q }) {
  const { myChannel, region, topics: chosen } = await get('settings'), place = REGIONS.find(([c]) => c === region)?.[1] || region;
  const nicheBox = h('div'), newsBox = h('div'), countryBox = h('div'), angles = h('div');
  const country = field('Country', regionSelect(region, async (v) => { await update('settings', (s) => ({ ...s, region: v })); toast('Country changed across VidInk'); go('trends', { ...(q && { q }), c: v }); }));
  put(root, head('Trending', 'What is taking off in your niche, in the news and in your country, checked live. Publishing early on a rising topic can mean less competition.'),
    ask({ label: 'Your niche or topic', value: q || '', placeholder: myChannel ? "Leave empty to use your channel's topics" : 'e.g. home workouts', button: 'See trends', onsubmit: (v) => go('trends', { q: v }), extra: [country] }), h('div.stack.lg', nicheBox, newsBox, angles, countryBox));

  const about = myChannel ? await myTopics(myChannel).catch(() => null) : null, mine = q ? [q] : about?.topics || chosen, topic = mine[0];
  const net = live.internet(mine, region, q ? [] : about?.vocab || [], q ? '' : about?.sample || ''); net.catch(() => {});

  const a = load(nicheBox, async () => {
    if (!topic) return empty('Name your niche', myChannel ? "Your titles don't repeat a topic clearly enough to guess. Type one above, or set your topics in Settings." : 'Type a topic above, or add your channel and VidInk will work it out.', !myChannel && btn('Add my channel', () => go('welcome')));
    const r = await live.niche(topic, about?.sample || ''), hot = r.videos.slice(), grid = h('div');
    const show = (by) => put(grid, h('div.cards', hot.sort((x, y) => (y[by] ?? 0) - (x[by] ?? 0)).slice(0, 12).map(card)));
    if (hot.length) show('x');
    await drawAngles(r);
    return h('div.stack.lg',
      mine.length > 1 && h('div.row.wrap', h('span.small.dim', 'Your topics:'), h('div.chips', mine.map((t) => h('a.chip', { href: href('trends', { q: t }), class: t === topic ? 'on' : '' }, t))), h('a.small', { href: '#settings' }, 'Change')),
      h('div.cols', section(`Topics this week: ${topic}`, "Phrases several different channels used in this week's uploads, compared with the weeks before.", r.topics.length ? h('div.list', r.topics.map((t) => row(h('a', { href: href('keywords', { q: t.phrase }) }, h('b', t.phrase)), h('span.tag', { class: STATE[t.state][0] }, STATE[t.state][1]), `${plural(t.channels, 'channel')} this week${t.lift != null ? `, typically ${mult(t.lift)} their usual views so far` : ''}.`,
        h('a.small.clip2', { href: href('video', { id: t.best.id }) }, `Best so far: ${t.best.title}`), h('a.btn.sm', { href: href('titles', { k: t.phrase }) }, 'Write a title'), save(t.phrase, `Rising this week: ${plural(t.channels, 'channel')}\nBest so far: ${ytLink(t.best.id)}`)))) : h('p.dim', 'No phrase stands out across channels this week. The videos below may still show a pattern.')),
        section('What is working right now', `From ${plural(r.profile.n, 'new video')}. Title lab and the pre-publish check use this too.`, worksNow(r.profile))),
      section('Taking off this week', `New videos on "${topic}" from the last seven days, compared with each channel's usual.`, hot.length ? h('div.stack', tabs([['x', 'Beating their channel'], ['vph', 'Most views per hour']], show), grid) : h('p.dim', 'No videos over 1,000 views this week. Try a broader topic.')));
  }, h('div.stack', h('p.dim', 'Comparing this week with last month. A new topic takes 10 to 20 seconds.'), skeleton(5)));

  async function drawAngles(r) {
    const list = h('div');
    if (!(await aiReady())) return put(angles, await aiNote('It can turn these trends into ideas for your channel.'));
    put(angles, h('div.panel.stack', h('div.row.between.wrap', h('div', h('h2', 'Turn trends into videos'), h('p.small.dim', "AI matches what is rising to your topic and leaves out anything that doesn't fit.")), btn('Find my angles', (e) => busy(e.currentTarget, async () => {
      const n = await net.catch(() => ({})), ideas = await aiAsk({ system: SYSTEM, json: true, prompt: `My channel covers: ${mine.slice(0, 5).join(', ')}. From the trends below, suggest up to 6 videos I could publish this week. Leave out any trend with no honest link to my topic, and anything built on a tragedy, even if that means fewer ideas.\n${wrap({ risingInMyNiche: r.topics.map((x) => ({ phrase: x.phrase, channelsUsingIt: x.channels, state: x.state })), videosDoingWell: hot8(r), workingNow: { bestLength: r.profile.best, titleTraits: r.profile.traits.slice(0, 4) }, nicheNews: (n.news || []).slice(0, 8).map((x) => x.title), searchedToday: (n.searches || []).map((x) => ({ search: x.title, headline: x.news[0]?.title })), popularOnWikipedia: (n.wiki || []).filter((x) => x.fresh).slice(0, 8).map((x) => x.title) })}\nReturn a JSON array of {"title": string under 60 characters, "why": one sentence naming the trend, "hook": the first sentence to say on camera}.` });
      put(list, ideas.length ? h('div.list', ideas.map((x) => idea(x.title, x.why, { notes: `Hook: ${x.hook || ''}`, keyword: topic }))) : h('p.dim', 'Nothing trending today fits your topic. Check again tomorrow.'));
    }), { cls: 'pri', ic: 'spark' })), await aiNote(), list));
  }
  const hot8 = (r) => r.videos.slice(0, 8).map((v) => v.title);

  const b = topic ? load(newsBox, async () => {
    const n = await net;
    return section('In the news for your topics', 'From Google News this week. Stories covered by the most outlets come first.', n.news.length ? h('div.list', n.news.slice(0, 8).map((s) => row(h('a', { href: s.url, target: '_blank', rel: 'noopener noreferrer' }, h('b', s.title)), null, `${s.outlets > 1 ? plural(s.outlets, 'outlet') : s.source}${s.at ? `, ${ago(s.at)}` : ''}. Matches "${s.topic}".`, null, save(s.topic, `News: ${s.title}\n${s.url}`)))) : h('p.dim', n.newsError || 'No news on your topics this week.'));
  }, skeleton(3)) : null;

  const c = load(countryBox, async () => {
    const n = await net, list = h('div'), none = (e) => h('p.dim', e || `Nothing listed for ${place} right now.`), first = (a) => a.slice().sort((x, y) => !!y.fits - !!x.fits);
    const show = (k) => put(list, k === 'searches' ? (n.searches?.length ? h('div.list', first(n.searches).map((t) => row(h('b', t.title), fitTag(t), t.traffic && `${t.traffic} searches`, t.news[0] && out(t.news[0].url, `${t.news[0].title} (${t.news[0].source})`), check(t.title), save(t.title, `Trending in ${place}${t.news[0] ? `\n${t.news[0].title}` : ''}`)))) : none(n.searchError))
      : k === 'top' ? (n.top?.length ? h('div.list', first(n.top).map((s) => row(h('a', { href: s.url, target: '_blank', rel: 'noopener noreferrer' }, h('b', s.title)), fitTag(s), `${s.outlets > 1 ? plural(s.outlets, 'outlet') : s.source}${s.at ? `, ${ago(s.at)}` : ''}`, null, save('', `News: ${s.title}\n${s.url}`)))) : none(n.topError))
        : n.wiki?.length ? h('div.list', first(n.wiki).map((w) => row(h('a', { href: w.url, target: '_blank', rel: 'noopener noreferrer' }, h('b', w.title)), [fitTag(w), w.fresh && h('span.tag', 'Newly popular')], `${compact(w.views)} views in a day`, null, check(w.title), save(w.title, `Popular on Wikipedia in ${place}`)))) : none(n.wikiError));
    show('searches');
    return section(`Trending in ${place}`, `These cover everything, so use one only if your audience would care.${n.searches?.[0]?.at ? ` Google's list was updated ${ago(n.searches[0].at)}.` : ''}`, h('div.stack', tabs([['searches', 'Google searches'], ['top', 'Top stories'], ['wiki', 'Wikipedia']], show), list));
  }, skeleton(4));
  await Promise.all([a, b, c]);
}
