// Charts: thin marks, hairline grid, hover everywhere, and a data table under each.
import { h, put } from './ui.js';
import { compact, shortDate, date } from '../lib/format.js';

const COLORS = ['var(--s1)', 'var(--s2)', 'var(--s3)'];
function ticks(min, max, n = 4) {
  if (min === max) { max = min + 1; }
  const raw = (max - min) / n, p = 10 ** Math.floor(Math.log10(raw)), s = [1, 2, 2.5, 5, 10].find((m) => m * p >= raw) * p;
  const out = [];
  for (let v = Math.floor(min / s) * s; v < max + s * 0.999; v += s) out.push(+v.toFixed(10));
  return out;
}
function responsive(draw) {
  const el = h('div.chart');
  let w = 0;
  new ResizeObserver(([e]) => { const n = Math.round(e.contentRect.width); if (n && n !== w) { w = n; draw(el, n); } }).observe(el);
  return el;
}
const table = (heads, rows) => h('details.data', h('summary', 'Show as table'), h('div', h('table.tbl', h('thead', h('tr', heads.map((x) => h('th', x)))), h('tbody', rows.map((r) => h('tr', r.map((c) => h('td.num', c))))))));
const place = (tip, el, x, y) => { const w = tip.offsetWidth; tip.style.left = `${Math.min(Math.max(0, x + 12 + w > el.clientWidth ? x - w - 12 : x + 12), Math.max(0, el.clientWidth - w))}px`; tip.style.top = `${Math.max(0, y)}px`; };

/** series: [{ name, points: [{ x: ms, y }] }]. invert puts small values on top (ranks). */
export function lineChart(series, { height = 220, fmt = compact, xfmt = shortDate, invert = false, zero = false, area = series.length === 1, name = '' } = {}) {
  series = series.map((s) => ({ ...s, points: s.points.filter((p) => p.y != null) })).filter((s) => s.points.length);
  if (!series.length) return h('p.dim.small', 'No readings yet.');
  const xs = [...new Set(series.flatMap((s) => s.points.map((p) => p.x)))].sort((a, b) => a - b), ys = series.flatMap((s) => s.points.map((p) => p.y));
  const T = ticks(zero ? 0 : Math.min(...ys), Math.max(...ys)), y0 = T[0], y1 = T.at(-1), x0 = xs[0], x1 = xs.at(-1);
  const body = responsive((el, W) => {
    const L = Math.max(...T.map((t) => fmt(t).length)) * 7 + 10, R = 14, top = 8, B = 24, iw = W - L - R, ih = height - top - B;
    const X = (v) => L + (x1 === x0 ? iw / 2 : ((v - x0) / (x1 - x0)) * iw), Y = (v) => top + (invert ? (v - y0) / (y1 - y0) : 1 - (v - y0) / (y1 - y0)) * ih;
    const nx = Math.min(xs.length, Math.max(2, Math.floor(iw / 90)));
    const xt = xs.length === 1 ? xs : Array.from({ length: nx }, (_, i) => x0 + ((x1 - x0) * i) / (nx - 1));
    const cross = h('line.cross', { y1: top, y2: top + ih, visibility: 'hidden' }), tip = h('div.tip', { hidden: true }), dots = h('g');
    const svg = h('svg', { viewBox: `0 0 ${W} ${height}`, height, role: 'img', 'aria-label': `${name || 'Line chart'}: ${series.map((s) => `${s.name || ''} from ${fmt(s.points[0].y)} to ${fmt(s.points.at(-1).y)}`).join('; ')}` },
      T.map((t) => [h('line.grid', { x1: L, x2: W - R, y1: Y(t), y2: Y(t) }), h('text', { x: L - 8, y: Y(t) + 4, 'text-anchor': 'end' }, fmt(t))]),
      xt.map((t, i) => h('text', { x: X(t), y: height - 5, 'text-anchor': xs.length === 1 ? 'middle' : i === 0 ? 'start' : i === xt.length - 1 ? 'end' : 'middle' }, xfmt(t))),
      series.map((s, i) => {
        const d = s.points.map((p, j) => `${j ? 'L' : 'M'}${X(p.x).toFixed(1)} ${Y(p.y).toFixed(1)}`).join(''), last = s.points.at(-1);
        return [area && s.points.length > 1 && h('path', { d: `${d}L${X(last.x)} ${top + ih}L${X(s.points[0].x)} ${top + ih}Z`, fill: 'var(--s1-wash)' }),
          h('path', { d, fill: 'none', stroke: COLORS[i], 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }), h('circle', { cx: X(last.x), cy: Y(last.y), r: 4, fill: COLORS[i], stroke: 'var(--bg)', 'stroke-width': 2 })];
      }), cross, dots);
    const move = (px) => {
      const t = x0 + ((px - L) / iw) * (x1 - x0), x = xs.reduce((a, b) => (Math.abs(b - t) < Math.abs(a - t) ? b : a));
      const hit = series.map((s, i) => [s, i, s.points.find((p) => p.x === x)]).filter((q) => q[2]);
      cross.setAttribute('x1', X(x)); cross.setAttribute('x2', X(x)); cross.setAttribute('visibility', 'visible');
      put(dots, hit.map(([, i, p]) => h('circle', { cx: X(x), cy: Y(p.y), r: 4.5, fill: COLORS[i], stroke: 'var(--bg)', 'stroke-width': 2 })));
      tip.hidden = false;
      put(tip, h('div.dim', xfmt === shortDate ? date(x) : xfmt(x)), hit.map(([s, i, p]) => h('div', series.length > 1 && h('i.k', { style: { background: COLORS[i] } }), series.length > 1 && `${s.name} `, h('b', p.label || fmt(p.y)))));
      place(tip, el, X(x), top);
    };
    svg.addEventListener('pointermove', (e) => move(e.clientX - svg.getBoundingClientRect().left));
    svg.addEventListener('pointerleave', () => { tip.hidden = true; cross.setAttribute('visibility', 'hidden'); put(dots); });
    put(el, svg, tip);
  });
  return h('div', series.length > 1 && h('div.legend', series.map((s, i) => h('span', h('i', { style: { background: COLORS[i] } }), s.name))), body,
    table(['When', ...series.map((s) => s.name || 'Value')], xs.map((x) => [xfmt(x), ...series.map((s) => { const p = s.points.find((q) => q.x === x); return p ? p.label || fmt(p.y) : ''; })])));
}

/** Vertical columns. rows: [{ label, value, note }] */
export function columns(rows, { height = 180, fmt = compact, name = 'Column chart' } = {}) {
  const T = ticks(0, Math.max(...rows.map((r) => r.value), 1), 3), max = T.at(-1);
  const body = responsive((el, W) => {
    const L = Math.max(...T.map((t) => fmt(t).length)) * 7 + 10, top = 10, B = 24, iw = W - L, ih = height - top - B, band = iw / rows.length, bw = Math.min(24, band - 2), tip = h('div.tip', { hidden: true });
    const every = Math.ceil((Math.max(...rows.map((r) => r.label.length)) * 7 + 8) / band), best = rows.reduce((a, b) => (b.value > a.value ? b : a));
    const col = (r, i) => {
      const x = L + band * i + (band - bw) / 2, bh = Math.max(r.value ? 2 : 0, (r.value / max) * ih), y = top + ih - bh, q = Math.min(4, bh);
      const g = h('g', h('rect', { x: L + band * i, y: top, width: band, height: ih, fill: 'transparent' }), bh > 0 && h('path', { d: `M${x} ${top + ih}V${y + q}q0 ${-q} ${q} ${-q}h${bw - 2 * q}q${q} 0 ${q} ${q}V${top + ih}Z`, fill: 'var(--s1)' }),
        i % every === 0 && h('text', { x: x + bw / 2, y: height - 5, 'text-anchor': 'middle' }, r.label), r === best && r.value > 0 && h('text.strong', { x: x + bw / 2, y: y - 4, 'text-anchor': 'middle' }, fmt(r.value)));
      g.addEventListener('pointerenter', () => { tip.hidden = false; put(tip, h('div.dim', r.label), h('b', fmt(r.value)), r.note && h('div', r.note)); place(tip, el, x + bw, y); });
      return g;
    };
    const svg = h('svg', { viewBox: `0 0 ${W} ${height}`, height, role: 'img', 'aria-label': `${name}. Highest: ${best.label}, ${fmt(best.value)}` }, T.map((t) => { const y = top + ih * (1 - t / max); return [h('line.grid', { x1: L, x2: W, y1: y, y2: y }), h('text', { x: L - 8, y: y + 4, 'text-anchor': 'end' }, fmt(t))]; }), rows.map(col));
    svg.addEventListener('pointerleave', () => { tip.hidden = true; });
    put(el, svg, tip);
  });
  return h('div', body, table(['', 'Value'], rows.map((r) => [r.label, fmt(r.value)])));
}

/** points: [{ x, y, label }]; dashed lines split the plot at xMid / yMid. */
export function scatter(points, { xName, yName, xfmt, yfmt, xMid, yMid, height = 320, onpick }) {
  const Tx = ticks(0, Math.max(...points.map((p) => p.x)), 5), Ty = ticks(0, Math.max(...points.map((p) => p.y)), 4);
  const body = responsive((el, W) => {
    const L = 46, R = 14, top = 22, B = 40, iw = W - L - R, ih = height - top - B, X = (v) => L + (v / Tx.at(-1)) * iw, Y = (v) => top + (1 - v / Ty.at(-1)) * ih, tip = h('div.tip', { hidden: true });
    const svg = h('svg', { viewBox: `0 0 ${W} ${height}`, height, role: 'img', 'aria-label': `${yName} against ${xName} for ${points.length} videos` },
      Ty.map((t) => [h('line.grid', { x1: L, x2: W - R, y1: Y(t), y2: Y(t) }), h('text', { x: L - 8, y: Y(t) + 4, 'text-anchor': 'end' }, yfmt(t))]), Tx.map((t) => h('text', { x: X(t), y: height - 20, 'text-anchor': 'middle' }, xfmt(t))),
      h('text', { x: L + iw / 2, y: height - 3, 'text-anchor': 'middle' }, xName), h('text', { x: 0, y: 11 }, yName),
      h('line.ref', { x1: X(xMid), x2: X(xMid), y1: top, y2: top + ih }), h('line.ref', { x1: L, x2: W - R, y1: Y(yMid), y2: Y(yMid) }),
      points.map((p) => { const c = h('circle', { cx: X(p.x), cy: Y(p.y), r: 5, fill: 'var(--s1)', 'fill-opacity': .8, stroke: 'var(--bg)', 'stroke-width': 2, style: 'cursor:pointer' }); c.addEventListener('pointerenter', () => { tip.hidden = false; put(tip, h('b', p.label), h('div', `${xName}: ${xfmt(p.x)}`), h('div', `${yName}: ${yfmt(p.y)}`)); place(tip, el, X(p.x), Y(p.y) - 10); }); c.addEventListener('pointerleave', () => { tip.hidden = true; }); if (onpick) c.addEventListener('click', () => onpick(p)); return c; }));
    put(el, svg, tip);
  });
  return h('div', body, table(['Video', xName, yName], points.map((p) => [p.label, xfmt(p.x), yfmt(p.y)])));
}

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
/** Publish-time grid. Darker means those uploads did better against the channel's typical video. */
export function timeGrid(cells) {
  const at = new Map(cells.map((c) => [`${c.day}-${c.hour}`, c])), hour = (x) => `${x % 12 || 12}${x < 12 ? 'am' : 'pm'}`;
  const step = (x) => (x == null ? 0 : x < 0.6 ? 1 : x < 1 ? 2 : x < 2 ? 3 : 4), word = ['No uploads', 'Below 0.6x', '0.6x to 1x', '1x to 2x', '2x and up'];
  return h('div.tgrid', { role: 'img', 'aria-label': 'Publish times and how those videos performed' },
    h('div.cells', h('i'), Array.from({ length: 24 }, (_, x) => h('small', x % 3 === 0 ? hour(x) : '')),
      DAYS.map((d, i) => [h('small', d), Array.from({ length: 24 }, (_, x) => { const c = at.get(`${i}-${x}`); return h('i.c', { class: `l${step(c?.x)}`, title: c ? `${d} ${hour(x)}: ${c.n} upload${c.n > 1 ? 's' : ''}, typically ${c.x.toFixed(1)}x` : `${d} ${hour(x)}: no uploads` }); })])),
    h('div.legend', word.map((w, i) => h('span', h('i.sw', { class: `l${i}` }), w))));
}
/** "Most replayed" curve with clickable peaks. */
export function heatChart(heat, peaks, { onseek, fmtT, height = 90 } = {}) {
  return responsive((el, W) => {
    const end = heat.at(-1).t || 1, X = (t) => (t / end) * W, Y = (v) => height - 4 - v * (height - 26), tip = h('div.tip', { hidden: true });
    const d = heat.map((p, i) => `${i ? 'L' : 'M'}${X(p.t).toFixed(1)} ${Y(p.v).toFixed(1)}`).join('');
    const svg = h('svg', { viewBox: `0 0 ${W} ${height}`, height, role: 'img', 'aria-label': `Most replayed moments: ${peaks.map((p) => fmtT(p.t)).join(', ')}` }, h('path', { d: `${d}V${height}H0Z`, fill: 'var(--s1-wash)' }), h('path', { d, fill: 'none', stroke: 'var(--s1)', 'stroke-width': 2, 'stroke-linejoin': 'round' }),
      peaks.map((p) => h('circle', { cx: X(p.t), cy: Y(p.v), r: 4.5, fill: 'var(--s1)', stroke: 'var(--bg)', 'stroke-width': 2 })));
    svg.addEventListener('pointermove', (e) => { const x = e.clientX - svg.getBoundingClientRect().left, p = heat.reduce((a, b) => (Math.abs(X(b.t) - x) < Math.abs(X(a.t) - x) ? b : a)); tip.hidden = false; put(tip, h('b', fmtT(p.t)), ` ${Math.round(p.v * 100)}% of peak`); place(tip, el, X(p.t), 0); });
    svg.addEventListener('pointerleave', () => { tip.hidden = true; });
    if (onseek) { svg.style.cursor = 'pointer'; svg.addEventListener('click', (e) => onseek(((e.clientX - svg.getBoundingClientRect().left) / W) * end)); }
    put(el, svg, tip);
  });
}
export function spark(values, w = 90, ht = 26) {
  const v = values.filter((x) => x != null);
  if (v.length < 2) return h('span.dimmer', '–');
  const a = Math.min(...v), b = Math.max(...v), r = b - a || 1;
  const pt = v.map((y, i) => `${((i / (v.length - 1)) * (w - 6) + 3).toFixed(1)},${(ht - 4 - ((y - a) / r) * (ht - 8)).toFixed(1)}`);
  return h('svg', { width: w, height: ht, viewBox: `0 0 ${w} ${ht}`, 'aria-hidden': 'true' }, h('polyline', { points: pt.join(' '), fill: 'none', stroke: 'var(--s1)', 'stroke-width': 2, 'stroke-linejoin': 'round' }), h('circle', { cx: pt.at(-1).split(',')[0], cy: pt.at(-1).split(',')[1], r: 3, fill: 'var(--s1)' }));
}
