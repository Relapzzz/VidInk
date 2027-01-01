import { h, put, load, btn, drop, factors, stat, tabs, tagChip, copy, xTag, skeleton, toast, select } from '../../ui/ui.js';
import { heatChart } from '../../ui/charts.js';
import { update } from '../../lib/store.js';
import { yt } from '../../lib/rpc.js';
import { compact, full, rate, pct, money, duration, date, mult, parseTarget, ago } from '../../lib/format.js';
import { thumb } from '../../lib/parse.js';
import { scoreSEO, outlier, engagement, earnings, nicheOf, RPM, replayPeaks, tagChars } from '../../lib/score.js';
import { head, ask, go, section, savePlan, ytLink, href, empty, table, vidCell } from '../parts.js';

export const fetchVideo = async (id) => { const [v, w] = await Promise.all([yt.video(id), yt.watch(id).catch(() => ({ related: [] }))]); const b = v.channelId ? await yt.baseline(v.channelId).catch(() => null) : null; return { v, w, b, x: outlier(v.views, b?.median), seo: scoreSEO(v) }; };
const verdict = ({ v, x, b }) => (x == null ? [`${full(v.views)} views so far.`] : x >= 2 ? [h('span.mark', `${mult(x)} this channel's typical video`), '. Something about the idea or packaging travelled beyond its regulars.'] : x >= 0.8 ? ['About ', h('span.mark', 'what this channel usually gets'), '.'] : v.ageHours < 96 ? [h('span.mark', 'Still early'), `: ${ago(v.publishedAt)}, at ${mult(x)} the channel's typical total.`] : [h('span.mark', `${mult(x)} the channel's typical video`), ', so it fell short of its usual.']);

export default async function (root, { id, vs }) {
  const out = h('div'), parse = (v, k) => { const t = parseTarget(v); t?.type === 'video' ? go('video', k === 'vs' ? { id, vs: t.id } : { id: t.id }) : toast('Paste a YouTube video link.'); };
  put(root, head('Video inspector', 'Everything public about any video, plus what to copy from it and what to skip.'), ask({ label: 'Video link', value: id ? ytLink(id) : '', placeholder: 'https://www.youtube.com/watch?v=…', button: 'Inspect', onsubmit: (v) => parse(v) }), out);
  if (!id) return void put(out, empty('Paste a video link', 'Or right-click any video link on YouTube and choose "Inspect in VidInk".'));
  await load(out, async () => {
    const d = await fetchVideo(id), { v, w, b, x, seo } = d;
    if (vs) return compare(d, await fetchVideo(vs));
    const niche = nicheOf(v), body = h('div', { style: { 'margin-top': '20px' } }), money2 = h('b'), setNiche = (n) => { const [lo, hi] = earnings(v.views, n); money2.textContent = `${money(lo)} to ${money(hi)}`; };
    setNiche(niche);
    const peaks = replayPeaks(w.heat), eng = engagement(v), seek = (t) => window.open(`${ytLink(v.id)}&t=${Math.floor(t)}s`, '_blank', 'noopener');
    const views = {
      look: () => h('div.cols', h('div.stack.lg',
        w.heat ? section('Most replayed', 'Peaks are moments people skip to or watch again. Click to open there.', heatChart(w.heat, peaks, { fmtT: duration, onseek: seek }), h('div.chips', { style: { 'margin-top': '10px' } }, peaks.map((p) => h('button.chip', { type: 'button', onclick: () => seek(p.t) }, duration(p.t), h('small', chapterAt(w.chapters, p.t)))))) : h('p.small.dim', 'YouTube has no "most replayed" curve for this video. It appears once a video has enough views.'),
        section('Description', null, h('div.panel.prose.small', { style: { 'max-height': '320px', overflow: 'auto' } }, v.description || 'No description.'))),
        h('div.stack.lg', section('Estimated earnings', 'From typical creator revenue per 1,000 views in each niche. A range, not a fact.', h('div.stack', h('div.stat', money2), select(Object.keys(RPM), niche, setNiche, { 'aria-label': 'Niche' }))),
          section('Thumbnail', null, h('div.stack', h('img', { src: thumb(v.id, 'hq720'), alt: `Thumbnail of ${v.title}`, style: { 'border-radius': '10px', width: '100%' } }), h('div.row.wrap', h('a.btn.sm', { href: thumb(v.id, 'maxresdefault'), target: '_blank', rel: 'noopener' }, 'Open full size'), btn('Study in Thumbnail lab', () => go('thumbs', { v: v.id }), { cls: 'sm' })))))),
      seo: () => h('div.cols.rev', h('div.stack', h('div.row', { style: { gap: '16px' } }, drop(seo.score, 84), h('div', h('h2', 'Search basics'), h('p.small.dim', `Judged against "${seo.keyword}".`)))), factors(seo.factors)),
      tags: () => (v.tags.length ? h('div.stack', h('p.small.dim', `${v.tags.length} tags, ${tagChars(v.tags)} of 500 characters. Click one to copy it.`), h('div.chips', v.tags.map((t) => tagChip(t))), h('div.row', btn('Copy all', () => copy(v.tags.join(', '), 'Tags copied'), { ic: 'copy', cls: 'sm' }), btn('Save as tag set', async () => { await update('tagSets', (a) => [{ id: Date.now().toString(36), name: v.title.slice(0, 60), tags: v.tags }, ...a]); toast('Saved'); }, { ic: 'save', cls: 'sm' }))) : h('p.dim', "This video has no tags. Many big channels skip them, which tells you how little they matter.")),
      related: () => (w.related?.length ? table(w.related, [{ label: 'Suggested beside this video', cell: (r) => vidCell(r) }, { label: 'Views', r: true, cell: (r) => compact(r.views), sort: (r) => r.views }, { label: 'Views/hour', r: true, cell: (r) => rate(r.vph), sort: (r) => r.vph }]) : h('p.dim', 'No suggestions available.')),
    };
    const show = (k) => put(body, views[k]()); show('look');
    return h('div.stack.lg',
      h('div.hero.top', h('img', { src: thumb(v.id, 'mqdefault'), alt: '', style: { width: '200px', 'border-radius': '10px', flex: 'none' } }), h('div.stack.sm.grow', h('h2', v.title), h('span.small.dim', h('a', { href: href('audit', { c: v.channelId }) }, v.channel), ` · ${compact(w.subs ?? b?.subs)} subscribers · ${date(v.publishedAt)} · ${duration(v.seconds)}${v.category ? ` · ${v.category}` : ''}`), h('p.finding', verdict(d)),
        h('div.row.wrap', btn('Save idea', () => savePlan({ title: '', notes: `Inspired by ${v.title}\n${ytLink(v.id)}`, keyword: seo.keyword }), { ic: 'plus', cls: 'sm' }), btn('Read its comments', () => go('comments', { id: v.id }), { ic: 'chat', cls: 'sm' }), btn('Research its keyword', () => go('keywords', { q: seo.keyword }), { ic: 'search', cls: 'sm' })))),
      h('div.stats', stat('Views', compact(v.views), full(v.views)), stat('Views per hour', rate(v.vph), 'average since publishing'), stat('Vs typical', mult(x), b?.median ? `channel median ${compact(b.median)}` : ''), stat('Likes', compact(v.likes ?? w.likes), `${pct(eng)} of viewers`), stat('Search basics', String(seo.score), 'of 100')),
      h('div', tabs([['look', 'Overview'], ['seo', 'Search basics'], ['tags', `Tags (${v.tags.length})`], ['related', 'Suggested beside it']], show), body),
      section('Compare with another video', null, ask({ label: 'Second video', placeholder: 'Paste a link', button: 'Compare', onsubmit: (q) => parse(q, 'vs') })));
  });
}
const chapterAt = (ch, t) => ch?.filter((c) => c.time <= t).at(-1)?.title || '';
function compare(a, b) {
  const cell = (d) => h('div.stack.sm', h('img', { src: thumb(d.v.id, 'mqdefault'), alt: '', style: { 'border-radius': '8px', width: '100%', 'max-width': '280px' } }), h('a', { href: href('video', { id: d.v.id }), style: { 'font-weight': 600 } }, d.v.title), h('span.small.dim', d.v.channel));
  const rows = [['Views', (d) => d.v.views, compact], ['Views per hour', (d) => d.v.vph, rate], ['Vs its channel', (d) => d.x, mult], ['Viewers who like it', (d) => engagement(d.v), pct], ['Search basics', (d) => d.seo.score, String], ['Title score', (d) => d.seo.titleScore.score, String], ['Title length', (d) => d.v.title.length, String, true], ['Length', (d) => d.v.seconds, duration, true], ['Tags', (d) => d.v.tags.length, String, true], ['Published', (d) => +new Date(d.v.publishedAt), date, true]];
  return h('div.tblwrap', h('table.tbl', h('thead', h('tr', h('th', ''), h('th', { style: { width: '42%' } }, cell(a)), h('th', { style: { width: '42%' } }, cell(b)))), h('tbody', rows.map(([l, g, f, neutral]) => { const x = g(a), y = g(b), t = (v, o) => h('td', !neutral && v > o ? h('span.tag.good', f(v)) : v == null ? '–' : f(v)); return h('tr', h('th', l), t(x, y), t(y, x)); }))));
}
