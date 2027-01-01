import { h, put, load, btn, drop, factors, stat, bars, csvBtn, busy, toast, skeleton } from '../../ui/ui.js';
import { timeGrid } from '../../ui/charts.js';
import { get } from '../../lib/store.js';
import { yt, track } from '../../lib/rpc.js';
import { compact, mult, plural, date } from '../../lib/format.js';
import { auditChannel, outlier, gradeWord } from '../../lib/score.js';
import { commonPhrases, isName } from '../../lib/words.js';
import { head, section, table, COL, ask, go, vidCell, videoCSV, href } from '../parts.js';
import { xTag, scoreTag, tagChip } from '../../ui/ui.js';

const DAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export default async function (root, { c }) {
  const settings = await get('settings'), target = c || settings.myChannel, out = h('div');
  put(root, head('Channel audit', 'A full check-up for any channel: yours, or one you want to learn from.'), ask({ label: 'Channel', value: c || '', placeholder: settings.myChannel ? 'Yours is shown. Enter another @handle or link' : '@handle, link or name', button: 'Run audit', onsubmit: (v) => go('audit', { c: v }) }), out);
  if (!target) return;
  await load(out, async () => {
    const ch = await yt.channel(target, 2);
    const ids = ch.videos.filter((v) => !v.live).slice(0, 24).map((v) => v.id);
    const details = await yt.videos(ids.length ? ids : ch.shorts.slice(0, 15).map((v) => v.id));
    const a = auditChannel(ch, details), tracked = (await get('channels'))[ch.id];
    const rows = [...ch.videos, ...ch.shorts].map((v) => ({ ...v, channel: '', x: outlier(v.views, v.short ? ch.medianShortViews : ch.medianViews) }));
    const weakest = a.factors.slice().sort((p, q) => p.score - q.score)[0], topics = commonPhrases(a.wins.map((v) => v.title).concat(details.filter((d) => a.wins.some((w) => w.id === d.id)).flatMap((d) => d.tags)), { min: 2, limit: 16 }).filter(([t]) => !isName(t, ch.title));
    const best = a.best.filter((b) => b.n >= 2).sort((p, q) => q.x - p.x)[0], lift = a.patterns[0];
    return h('div.stack.lg',
      h('div.hero', drop(a.score, 118), h('div.stack.sm.grow', h('div.row', h('img.avatar', { src: ch.avatar, width: 32, height: 32, alt: '' }), h('b', ch.title), h('span.dim.small', `${ch.handle} · joined ${date(ch.joined)}${ch.country ? ` · ${ch.country}` : ''}`)),
        h('p.finding', `${gradeWord(a.score)} overall. The biggest room to grow is `, h('span.mark', weakest.name.toLowerCase()), '.'),
        h('div.row.wrap', tracked ? h('span.tag.good', 'Tracking') : btn('Track this channel', (e) => busy(e.currentTarget, async () => { await track.add(ch.id); toast(`Tracking ${ch.title}`); go('competitors'); }), { ic: 'plus', cls: 'sm' }), btn('Open on YouTube', () => window.open(`https://www.youtube.com/channel/${ch.id}`, '_blank', 'noopener'), { ic: 'open', cls: 'sm' })))),
      h('div.stats', stat('Subscribers', compact(ch.subs)), stat('Total views', compact(ch.totalViews)), stat('Videos', compact(ch.videoCount)), stat('Typical video', compact(ch.medianViews)), stat('Typical Short', compact(ch.medianShortViews)), stat('Hits', `${a.hits}`, `of ${ch.videos.length} got 2x or more`)),
      h('div.cols.rev', section('Report card', 'Ordered by how much each one matters.', factors(a.factors)),
        h('div.stack.lg',
          section('What worked', 'Uploads that beat this channel\'s own typical video.', a.wins.length ? h('div.list', a.wins.map((v) => h('div.row.between', vidCell(v, `${compact(v.views)} views · ${v.ageText || ''}`), xTag(v.x)))) : h('p.dim', 'Nothing has broken away from the pack yet.')),
          topics.length > 0 && section('Topics behind the wins', null, h('div.chips', topics.map(([t]) => h('a.chip', { href: href('keywords', { q: t }) }, t)))),
          a.flops.length > 0 && section('What fell short', 'Less than half the typical views after a week. Good candidates for a new title and thumbnail.', h('div.list', a.flops.map((v) => h('div.row.between', vidCell(v, `${compact(v.views)} views · ${v.ageText || ''}`), xTag(v.x))))))),
      h('div.cols.even',
        section('When uploads go live', best ? `${DAY[best.day]}s around ${best.hour % 12 || 12}${best.hour < 12 ? 'am' : 'pm'} did best, typically ${mult(best.x)}. Based on ${plural(details.length, 'upload')}, so treat it as a hint. YouTube says upload time isn't known to affect long-term views.` : `Based on ${plural(details.length, 'upload')} in your local time. Not enough repeats to name a best slot.`, timeGrid(a.best)),
        section('Length', 'Typical views by video length.', a.lengths.length ? bars(a.lengths.map((b) => ({ label: `${b.label} (${b.n})`, value: b.views })), compact) : h('p.dim', 'No long-form videos.'))),
      a.patterns.length > 0 && section('Title habits that pay off here', lift.lift > 1 ? `Titles with ${lift.name} get ${mult(lift.lift)} the views of titles without, on this channel.` : 'How titles with each trait compare with titles without it, on this channel.', table(a.patterns, [{ label: 'Titles with', cell: (p) => p.name }, { label: 'Videos', r: true, cell: (p) => p.n, sort: (p) => p.n }, { label: 'Views vs titles without', r: true, cell: (p) => h('span.tag', { class: p.lift >= 1.15 ? 'good' : p.lift <= 0.85 ? 'bad' : '' }, mult(p.lift)), sort: (p) => p.lift }])),
      a.seo.length > 0 && section('Search basics, video by video', 'Lowest first. Fixing an old video takes a few minutes and keeps paying.', table(a.seo.slice().sort((p, q) => p.score - q.score), [{ label: 'Video', cell: (s) => vidCell(s, false) }, { label: 'Score', r: true, cell: (s) => scoreTag(s.score), sort: (s) => s.score }, { label: 'First fix', cell: (s) => h('span.small', s.factors.filter((f) => f.fix).sort((p, q) => (100 - q.score) * q.weight - (100 - p.score) * p.weight)[0]?.fix || 'Nothing urgent') }], { limit: 8 })),
      section('Every upload', null, h('div.stack', h('div', csvBtn(`${ch.handle || ch.title}-videos`, rows, videoCSV)), table(rows, [COL.video, COL.views, COL.vph, COL.x, COL.age], { limit: 15 }))));
  }, h('div.stack', h('p.dim', 'Reading the last 60 uploads. This takes a few seconds the first time.'), skeleton(5)));
}
