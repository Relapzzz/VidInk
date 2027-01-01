import { h, put, load, btn, drop, factors, stat, tabs, tagChip, scoreTag, busy, copy, csvBtn, skeleton, toast } from '../../ui/ui.js';
import { get, update } from '../../lib/store.js';
import { yt } from '../../lib/rpc.js';
import { compact, mult, uniq, mean } from '../../lib/format.js';
import { scoreKeyword, tagPool, outlier, fitTags } from '../../lib/score.js';
import { commonPhrases } from '../../lib/words.js';
import { head, section, table, COL, ask, go, href, savePlan, videoCSV, empty } from '../parts.js';

export async function research(q, myMedian = null) {
  const [top, fresh, sg] = await Promise.all([yt.search(q), yt.search(q, 'month'), yt.suggest(q)]);
  return { q, top, fresh, sg, s: scoreKeyword(q, { top: top.videos, fresh: fresh.videos, suggestions: sg, total: top.total, myMedian }) };
}
export async function myMedian() {
  const { myChannel } = await get('settings');
  return myChannel ? (await get('channels'))[myChannel]?.medianViews ?? null : null;
}
const meter = (label, v, note) => h('div.stat', h('span', label), h('b', v), h('div.bar', { style: { height: '6px', background: 'var(--panel-2)', 'border-radius': '3px', overflow: 'hidden', margin: '6px 0 2px' } }, h('i', { style: { display: 'block', height: '100%', width: `${v}%`, background: 'var(--s1)' } })), h('small', note));
const verdict = (s) => (s.score >= 70 ? ['Worth making. ', h('span.mark', s.demand > s.competition ? 'More demand than competition' : 'Strong demand'), '.'] : s.score >= 50 ? ['Possible, with ', h('span.mark', s.competition > 60 ? 'a narrower angle than the big channels' : 'a strong idea behind it'), '.'] : s.demand < 35 ? [h('span.mark', 'Few people are watching this'), '. Look through the related searches for a busier phrase.'] : s.competition >= 60 ? [h('span.mark', 'Crowded'), '. Try one of the longer phrases below.'] : [h('span.mark', 'Steady but modest interest'), '. Fine for a loyal audience; look below for a phrase with more pull.']);

export default async function (root, { q }) {
  const out = h('div'), hist = await get('keywordHistory');
  put(root, head('Keywords', 'See whether people want it, who already covers it, and whether a channel your size can get in.'), ask({ label: 'Keyword or topic', value: q || '', placeholder: 'e.g. home espresso setup', button: 'Research', onsubmit: (v) => go('keywords', { q: v }) }), out);
  if (!q) return void put(out, hist.length ? section('Recent searches', null, table(hist, [{ label: 'Keyword', cell: (k) => h('a', { href: href('keywords', { q: k.q }) }, k.q) }, { label: 'Score', r: true, cell: (k) => scoreTag(k.score), sort: (k) => k.score }, { label: 'Demand', r: true, cell: (k) => k.demand, sort: (k) => k.demand }, { label: 'Competition', r: true, cell: (k) => k.competition, sort: (k) => k.competition }])) : empty('Type a topic the way a viewer would', 'Two to four words usually work best: "sourdough for beginners" tells you more than "bread".'));
  await load(out, async () => {
    const mine = await myMedian(), r = await research(q, mine), { s } = r;
    await update('keywordHistory', (a) => [{ q, score: s.score, demand: s.demand, competition: s.competition, t: Date.now() }, ...a.filter((x) => x.q.toLowerCase() !== q.toLowerCase())].slice(0, 60));
    const body = h('div', { style: { 'margin-top': '18px' } });
    const views = { related: () => related(r, mine), questions: () => questions(q), videos: () => topVideos(r), tags: () => tagsTab(r), why: () => h('div.cols.even', section('Demand', null, factors(s.demandF)), section('Competition', 'Higher means harder.', factors(s.compF))) };
    const show = (id) => load(body, async () => views[id]());
    show('related');
    return h('div.stack.lg',
      h('div.hero', drop(s.score, 118), h('div.stack.sm.grow', h('b', `"${q}"`), h('p.finding', verdict(s)), h('div.row.wrap', btn('Save idea', () => savePlan({ title: '', keyword: q }), { ic: 'plus', cls: 'sm' }), btn('Write titles', () => go('titles', { k: q }), { ic: 'title', cls: 'sm' }), btn('Find outliers', () => go('outliers', { q }), { ic: 'flame', cls: 'sm' }), h('a.btn.sm', { href: `https://trends.google.com/trends/explore?gprop=youtube&q=${encodeURIComponent(q)}`, target: '_blank', rel: 'noopener' }, 'Google Trends')))),
      h('div.stats', meter('Demand', s.demand, `${compact(s.perDay)} views a day on a typical top video`), meter('Competition', s.competition, `${compact(r.top.total)} results`), stat('Typical top video', compact(s.medViews), 'views'), stat('Typical new video', compact(s.freshViews), 'views, uploaded this month'), s.reach ? h('div.stat', h('span', 'For your channel'), h('div', h('span.tag', { class: s.reach.level }, s.reach.label)), h('small', s.reach.note)) : h('div.stat', h('span', 'For your channel'), h('small', h('a', { href: '#welcome' }, 'Add your channel'), ' to see if this is within reach.'))),
      s.upsets.length > 0 && h('p.small', h('b', 'Newcomers are getting in: '), `${s.upsets.length} of the top 20 are from unverified channels and beat the typical result.`),
      h('div', tabs([['related', 'Related searches'], ['questions', 'Questions'], ['videos', 'Top videos'], ['tags', 'Tags they use'], ['why', 'How this is scored']], show), body),
      h('p.small.dimmer', 'YouTube does not publish search volume. Demand is an index built from views, recent uploads and autocomplete, best used to compare one phrase with another.'));
  });
}

async function related(r, mine) {
  const words = uniq([...r.sg, ...commonPhrases(r.top.videos.map((v) => v.title), { min: 3, limit: 8, sizes: [3, 2] }).map(([p]) => p)]).filter((x) => x.toLowerCase() !== r.q.toLowerCase());
  const rows = words.slice(0, 24).map((q) => ({ q })), el = h('div.stack'), tbl = h('div');
  const draw = () => put(tbl, table(rows, [{ label: 'Search', cell: (k) => h('a', { href: href('keywords', { q: k.q }) }, k.q) }, { label: 'Score', r: true, cell: (k) => (k.s ? scoreTag(k.s.score) : h('span.dimmer', '–')), sort: (k) => k.s?.score }, { label: 'Demand', r: true, cell: (k) => k.s?.demand ?? '–', sort: (k) => k.s?.demand }, { label: 'Competition', r: true, cell: (k) => k.s?.competition ?? '–', sort: (k) => k.s?.competition }, { label: 'Typical new video', r: true, cell: (k) => compact(k.s?.freshViews), sort: (k) => k.s?.freshViews }], { sort: rows.some((k) => k.s) ? 1 : null, limit: 30 }));
  const scoreSome = (b) => busy(b, async () => { await Promise.all(rows.filter((k) => !k.s).slice(0, 8).map(async (k) => { k.s = (await research(k.q, mine)).s; })); draw(); b.hidden = rows.every((k) => k.s); });
  const deep = (b) => busy(b, async () => { const more = (await Promise.all([...'abcdefghijklmnopqrstuvwxyz'].map((c) => yt.suggest(`${r.q} ${c}`).catch(() => [])))).flat(); const have = new Set(rows.map((k) => k.q)); rows.push(...uniq(more).filter((x) => !have.has(x) && x !== r.q).slice(0, 120).map((q) => ({ q }))); draw(); toast(`${rows.length} searches found`); b.hidden = true; });
  draw();
  put(el, h('div.row.wrap', btn('Score the next 8', (e) => scoreSome(e.currentTarget), { cls: 'sm' }), btn('Dig deeper (A to Z)', (e) => deep(e.currentTarget), { cls: 'sm' }), csvBtn(`keywords-${r.q}`, rows, [{ label: 'Keyword', get: (k) => k.q }, { label: 'Score', get: (k) => k.s?.score }, { label: 'Demand', get: (k) => k.s?.demand }, { label: 'Competition', get: (k) => k.s?.competition }])), tbl);
  return el;
}
async function questions(q) {
  const pre = ['how', 'how to', 'what is', 'why', 'can you', 'is', 'best', 'when to', 'where'], post = ['vs', 'for beginners', 'without', 'worth it', 'mistakes'];
  const lists = await Promise.all([...pre.map((p) => `${p} ${q}`), ...post.map((p) => `${q} ${p}`)].map(async (x) => [x, (await yt.suggest(x).catch(() => [])).filter((y) => y !== x)]));
  const seen = new Set(), got = lists.map(([x, a]) => [x, a.filter((y) => !seen.has(y) && seen.add(y)).slice(0, 8)]).filter(([, a]) => a.length);
  return got.length ? h('div.cols.even', { style: { gap: '26px 36px' } }, got.map(([x, a]) => h('div.stack.sm', h('h3', x), h('ul.list', { style: { '--p': 0 } }, a.map((y) => h('li', { style: { padding: '7px 0' } }, h('a', { href: href('keywords', { q: y }) }, y))))))) : h('p.dim', 'Autocomplete has no question forms for this phrase.');
}
async function topVideos(r) {
  const vids = r.top.videos.slice(0, 20), base = await Promise.all(vids.map((v) => yt.baseline(v.channelId).catch(() => null)));
  const rows = vids.map((v, i) => ({ ...v, rank: i + 1, x: outlier(v.views, base[i]?.median), subs: base[i]?.subs }));
  return h('div.stack', h('div.row.between', h('p.small.dim', 'Ranked as a signed-out viewer sees them.'), csvBtn(`results-${r.q}`, rows, videoCSV)), table(rows, [{ label: '#', cell: (v) => h('span.num.dim', v.rank) }, COL.video, { label: 'Subscribers', r: true, cell: (v) => compact(v.subs), sort: (v) => v.subs }, COL.views, COL.vph, COL.x, COL.plan]));
}
async function tagsTab(r) {
  const d = await yt.videos(r.top.videos.slice(0, 15).map((v) => v.id)), pool = tagPool(d).slice(0, 60);
  if (!pool.length) return h('p.dim', 'None of the top videos use tags. Your title and description will do the work here.');
  return h('div.stack', h('p.small.dim', `Tags from the top ${d.length} videos, with how many use each. ${d.filter((v) => !v.tags.length).length} use none. Click one to copy it.`), h('div.chips', pool.map(([t, n]) => tagChip(t, n))), h('div.row', btn('Copy the best fit (500 characters)', () => copy(fitTags([r.q, ...pool.map(([t]) => t)]).join(', '), 'Tags copied'), { ic: 'copy', cls: 'sm' }), btn('Save as tag set', async () => { await update('tagSets', (a) => [{ id: Date.now().toString(36), name: r.q, tags: fitTags([r.q, ...pool.map(([t]) => t)]) }, ...a]); toast('Saved'); }, { ic: 'save', cls: 'sm' })));
}
