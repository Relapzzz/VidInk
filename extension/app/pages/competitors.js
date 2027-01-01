import { h, put, load, btn, busy, tabs, iconBtn, toast } from '../../ui/ui.js';
import { lineChart } from '../../ui/charts.js';
import { get, onChange } from '../../lib/store.js';
import { track, yt } from '../../lib/rpc.js';
import { compact, ago, rate, mult, plural, date } from '../../lib/format.js';
import { speed } from '../../lib/track.js';
import { uploadsPerMonth, outlier } from '../../lib/score.js';
import { head, ask, go, href, table, empty, vidCell, section, modal } from '../parts.js';
import { xTag, bars } from '../../ui/ui.js';

export function changeItem(c, channels) {
  const pts = channels[c.channelId]?.videos[c.videoId]?.points || [], after = speed(pts, c.t), d = c.vphBefore && after ? after / c.vphBefore : null;
  return h('div.stack.sm', h('div.row.between.wrap', h('b', `${c.channel} changed a ${c.type}`), h('span.small.dim', ago(c.t))),
    h('div.swap', c.type === 'title' ? [h('span.dim', c.from), h('span', { 'aria-label': 'became' }, '→'), h('b', c.to)] : [c.from ? h('img', { src: c.from, alt: 'Before' }) : h('span.dim', 'Not saved'), h('span', { 'aria-label': 'became' }, '→'), h('img', { src: c.to, alt: 'After' })]),
    h('div.row.wrap.small', c.type === 'thumbnail' && h('a', { href: href('video', { id: c.videoId }) }, c.title), h('span.dim', 'Views per hour: '), h('span', `${rate(c.vphBefore)} before`), h('span', `${after == null ? 'after: waiting for more readings' : `${rate(after)} after`}`), d && h('span.tag', { class: d >= 1.1 ? 'good' : d <= 0.9 ? 'bad' : '' }, mult(d))));
}
export default async function (root, { t = 'list' }) {
  const out = h('div'), find = async (v) => { toast('Adding channel'); try { await track.add(v); } catch (e) { toast(e.message); } };
  put(root, head('Competitors', 'VidInk checks tracked channels every six hours while your browser is open: growth, breakout videos, and quiet title or thumbnail swaps.', btn('Check now', (e) => busy(e.currentTarget, () => track.refreshAll()), { ic: 'refresh' })), ask({ label: 'Add a channel', placeholder: '@handle, link or name', button: 'Track', onsubmit: find }), out);
  let view = t;
  const draw = async () => {
    const channels = await get('channels'), all = Object.values(channels), changes = await get('changes');
    if (!all.length) return put(out, empty('Track two or three channels like yours', 'Pick ones slightly ahead of you. Their breakouts are the most useful thing you can copy the thinking of.'));
    const body = h('div', { style: { 'margin-top': '20px' } });
    const pace = (c) => { const a = Object.values(c.videos).map((v) => ({ ...v, ageHours: (Date.now() - new Date(v.publishedAt)) / 36e5 })).sort((p, q) => p.ageHours - q.ageHours), long = a.filter((v) => !v.short); return uploadsPerMonth(long.length >= 3 ? long : a); };
    const delta = (c, k) => { const s = c.snaps.filter((x) => x[k] != null), w = s.find((x) => x.t > Date.now() - 30 * 864e5); return s.length > 1 && w !== s.at(-1) ? s.at(-1)[k] - w[k] : null; };
    const views = {
      list: () => { const vids = (c) => Object.values(c.videos).map((v) => ({ ...v, ageHours: (Date.now() - new Date(v.publishedAt)) / 36e5 })).sort((a, b) => a.ageHours - b.ageHours);
        return table(all, [{ label: 'Channel', cell: (c) => h('a.row', { href: href('audit', { c: c.id }), style: { color: 'inherit', 'text-decoration': 'none' } }, h('img.avatar', { src: c.avatar, width: 36, height: 36, alt: '' }), h('b', c.title), c.mine && h('span.tag.blue', 'You')) },
          { label: 'Subscribers', r: true, cell: (c) => compact(c.subs), sort: (c) => c.subs }, { label: 'Views, 30 days', r: true, cell: (c) => (delta(c, 'views') == null ? h('span.dimmer', 'Tomorrow') : `+${compact(delta(c, 'views'))}`), sort: (c) => delta(c, 'views') }, { label: 'Typical video', r: true, cell: (c) => compact(c.medianViews), sort: (c) => c.medianViews },
          { label: 'Uploads a month', r: true, cell: (c) => pace(c)?.toFixed(1) ?? '–', sort: pace }, { label: 'Last upload', r: true, cell: (c) => (vids(c)[0] ? ago(vids(c)[0].publishedAt) : '–') },
          { label: '', cell: (c) => iconBtn('trash', `Stop tracking ${c.title}`, () => { const d = modal(`Stop tracking ${c.title}?`, h('div.stack', h('p', 'Its saved history will be deleted from this browser.'), h('div.row', btn('Stop tracking', async () => { await track.remove(c.id); d.close(); }, { cls: 'danger' }), btn('Keep', () => d.close())))); }) }], { sort: 1 }); },
      breakouts: () => { const v = all.filter((c) => !c.mine).flatMap((c) => Object.values(c.videos).filter((x) => !x.short).map((x) => ({ ...x, channel: c.title, x: outlier(x.views, c.medianViews), now: speed(x.points) }))).filter((x) => x.x >= 1.3).sort((a, b) => b.x - a.x).slice(0, 30);
        return v.length ? table(v, [{ label: 'Video', cell: (x) => vidCell(x) }, { label: 'Views', r: true, cell: (x) => compact(x.views), sort: (x) => x.views }, { label: 'Views/hour now', r: true, cell: (x) => rate(x.now), sort: (x) => x.now }, { label: 'Vs typical', r: true, cell: (x) => xTag(x.x), sort: (x) => x.x }]) : h('p.dim', 'None of their last 15 uploads are above usual.'); },
      changes: () => (changes.length ? h('div.list', { style: { 'max-width': '760px' } }, changes.slice(0, 60).map((c) => changeItem(c, channels))) : empty('No swaps seen yet', 'VidInk keeps a copy of each title and thumbnail. When one changes, both versions appear here with the views per hour on each side.')),
      compare: () => { const sel = all.slice(0, 3), body2 = h('div.stack.lg'); const key = new Set(sel.map((c) => c.id));
        const d2 = () => { const p = all.filter((c) => key.has(c.id)).slice(0, 3); put(body2, h('div.cols.even', section('Typical views per video', null, bars(p.map((c) => ({ label: c.title, value: c.medianViews || 0 })), compact)), section('Subscribers', null, bars(p.map((c) => ({ label: c.title, value: c.subs || 0 })), compact))),
          section('Total views gained since tracking began', null, p.some((c) => c.snaps.length > 1) ? lineChart(p.map((c) => ({ name: c.title, points: c.snaps.filter((s) => s.views != null).map((s) => ({ x: +new Date(`${s.d}T12:00`), y: s.views - c.snaps.find((q) => q.views != null).views })) })), { zero: true }) : h('p.dim', 'Needs two days of readings.'))); };
        d2();
        return h('div.stack', h('p.small.dim', 'Pick up to three.'), h('div.chips', all.map((c) => h('button.chip', { type: 'button', class: key.has(c.id) ? 'on' : '', 'aria-pressed': String(key.has(c.id)), onclick: (e) => { if (key.has(c.id)) key.delete(c.id); else if (key.size < 3) key.add(c.id); else return toast('Three at most. Unselect one first.'); e.currentTarget.classList.toggle('on'); e.currentTarget.setAttribute('aria-pressed', String(key.has(c.id))); d2(); } }, c.title))), body2); },
    };
    const show = (id) => { view = id; put(body, views[id]()); };
    put(out, tabs([['list', `Channels (${all.length})`], ['breakouts', 'Breakouts'], ['changes', `Change log${changes.length ? ` (${changes.length})` : ''}`], ['compare', 'Compare']], show, view), body);
    show(view);
  };
  await draw();
  const a = onChange('channels', draw), b = onChange('changes', draw);
  return () => { a(); b(); };
}
