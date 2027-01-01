// Tiny DOM toolkit. All text goes through text nodes, so nothing from YouTube or an AI is ever parsed as HTML.
import { grade, gradeWord, outlierLevel } from '../lib/score.js';
import { mult, toCSV } from '../lib/format.js';

const SVG = new Set(['svg', 'path', 'g', 'circle', 'line', 'rect', 'text', 'clipPath', 'polyline', 'defs']);
export function h(spec, props, ...kids) {
  const [tag, ...cls] = spec.split('.');
  const el = SVG.has(tag) ? document.createElementNS('http://www.w3.org/2000/svg', tag) : document.createElement(tag || 'div');
  if (props instanceof Node || typeof props !== 'object' || props === null || Array.isArray(props)) { kids.unshift(props); props = {}; }
  if (cls.length) el.setAttribute('class', cls.join(' '));
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.setAttribute('class', `${el.getAttribute('class') || ''} ${v}`.trim());
    else if (k === 'style' && typeof v === 'object') for (const p in v) el.style.setProperty(p, v[p]);
    else if (k === 'data') Object.assign(el.dataset, v);
    else if (!SVG.has(tag) && ['value', 'checked', 'disabled', 'selected', 'htmlFor', 'indeterminate'].includes(k)) el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  add(el, kids);
  return el;
}
function add(el, kids) { for (const k of kids.flat(Infinity)) if (k != null && k !== false && k !== true) el.append(k instanceof Node ? k : String(k)); }
export const put = (el, ...kids) => { el.replaceChildren(); add(el, kids); return el; };

const ICONS = {
  trend: 'M3 17l6-6 4 4 8-9M15 6h6v6', grow: 'M12 21v-9M12 12c0-4-3-6-7-6 0 4 3 6 7 6zM12 15c0-3.5 2.5-6 7-6 0 4-3 6-7 6z',
  home: 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z', check: 'M5 12.5l4.5 4.5L19 7.5', audit: 'M9 4h6v3H9zM15 5h3v16H6V5h3M9 13l2 2 4-4', chart: 'M4 4v16h16M8 15l3.5-4 3 2.5L20 7',
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4', flame: 'M12 3c1 4 5 5.5 5 10.5a5 5 0 0 1-10 0c0-2 1-3.5 2-4.5.3 1.5 1 2.3 2 2.5C10.5 8.5 10.5 5.5 12 3z', bulb: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.900c.7.6 1 1.2 1 2.100h5c0-.9.3-1.5 1-2.100A6 6 0 0 0 12 3z',
  users: 'M9 5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM2.5 20c.5-4 3-5.5 6.5-5.500s6 1.5 6.5 5.500M16 5.500a3.2 3.2 0 0 1 0 6M18 14.800c2 .7 3.2 2.3 3.5 5.2', video: 'M3 6h18v12H3zM10 9.500v5l4.5-2.500z', chat: 'M4 5h16v11H10l-5 4v-4H4z',
  title: 'M5 7V5h14v2M12 5v14M9 19h6', image: 'M4 5h16v14H4zM4 16l5-5 4 4 2-2 5 5M15.5 9h.01', text: 'M4 6h16M4 11h16M4 16h10', script: 'M7 3h8l4 4v14H7zM15 3v4h4M10 12h6M10 16h6', spark: 'M12 3l2 6.500L20.5 12 14 14.5 12 21l-2-6.500L3.5 12 10 9.500z',
  rank: 'M4 20h4v-7H4zM10 20h4V4h-4zM16 20h4V9h-4z', plan: 'M4 5h16v15H4zM4 10h16M8 3v4M16 3v4', save: 'M6 4h12v17l-6-4.500L6 21z', money: 'M12 3v18M16.5 7.500C15.5 6 14 5.5 12 5.500c-2.5 0-4.3 1.2-4.3 3.2 0 4.3 8.8 2.3 8.8 6.6 0 2-2 3.2-4.5 3.2-2.2 0-4-.8-5-2.5', gear: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.600l2.1 2.100M16.3 16.300l2.1 2.100M5.6 18.400l2.1-2.100M16.3 7.700l2.1-2.1',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1', plus: 'M12 5v14M5 12h14', x: 'M6 6l12 12M18 6L6 18', open: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6', refresh: 'M20 11a8 8 0 0 0-14.5-4L4 9M4 4v5h5M4 13a8 8 0 0 0 14.5 4L20 15M20 20v-5h-5', down: 'M12 4v11M7 11l5 5 5-5M5 20h14', trash: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13', warn: 'M12 4l9 16H3zM12 10v4M12 17h.01', info: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 11v5M12 8h.01', arrow: 'M5 12h14M13 6l6 6-6 6', up: 'M12 19V5M6 11l6-6 6 6', fall: 'M12 5v14M6 13l6 6 6-6', chev: 'M6 9l6 6 6-6', left: 'M15 6l-6 6 6 6', right: 'M9 6l6 6-6 6', eye: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 9.500a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z', menu: 'M4 7h16M4 12h16M4 17h16',
};
export const icon = (n) => h('svg.i', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }, h('path', { d: ICONS[n] || '' }));

const DROP = 'M16 1.500C16 1.5 5 13 5 20a11 11 0 0 0 22 0C27 13 16 1.5 16 1.500Z';
let clipId = 0;
/** The VidInk score: an ink drop filled to the score. Number flips colour where the ink covers it. */
export function drop(score, size = 64) {
  const n = Math.round(score ?? 0), y = 31 - (n / 100) * 27, a = `vi${++clipId}`, b = `vi${++clipId}`;
  const t = score == null ? '–' : n;
  return h('svg.drop', { viewBox: '4 0 24 32', width: size * 0.75, height: size, role: 'img', 'aria-label': score == null ? 'No score yet' : `Score ${n} of 100, ${gradeWord(n)}` },
    h('defs', h('clipPath', { id: a }, h('path', { d: DROP })), h('clipPath', { id: b }, h('rect', { x: 0, y, width: 32, height: 40 }))),
    h('path.shell', { d: DROP }), h('g', { 'clip-path': `url(#${a})` }, h('rect.ink', { x: 0, y, width: 32, height: 40 })),
    h('text.t1', { x: 16, y: 24 }, t), h('text.t2', { x: 16, y: 24, 'clip-path': `url(#${b})` }, t));
}
export const scoreTag = (s, label) => h('span.tag', { class: grade(s) }, label ? `${label} ` : '', Math.round(s));
export const xTag = (x) => (x == null ? h('span.dimmer', '–') : h('span.tag', { class: outlierLevel(x), title: `${mult(x)} this channel's typical views` }, mult(x)));
export function factors(list, { fixes = true } = {}) {
  return h('div.factors', list.map((f) => h('div.factor', h('b', f.name), h('span.num.dim', Math.round(f.score)), h('div.bar', h('i', { style: { width: `${Math.max(1, f.score)}%` } })), f.note && h('div.note', f.note), fixes && f.fix && h('div.fix', icon('arrow'), h('span', f.fix)))));
}
export const bars = (rows, fmt = String) => { const m = Math.max(...rows.map((r) => r.value), 1e-9); return h('div.bars', rows.map((r) => h('div', h('span.clip', { title: r.label }, r.label), h('span.t', h('i', { style: { width: `${(r.value / m) * 100}%` } })), h('span.num', fmt(r.value))))); };
export const stat = (label, value, sub) => h('div.stat', h('span', label), h('b', value), sub && h('small', sub));
export const btn = (label, onclick, { ic, cls = '', ...p } = {}) => h('button.btn', { type: 'button', class: cls, onclick, ...p }, ic && icon(ic), label);
export const iconBtn = (ic, label, onclick, cls = '') => h('button.btn.icon.sm.quiet', { type: 'button', 'aria-label': label, title: label, onclick, class: cls }, icon(ic));
export const field = (label, input, hint) => h('label.field', h('span', label), input, hint && h('small', hint));
export const select = (opts, value, onchange, p = {}) => h('select.in', { onchange: (e) => onchange?.(e.target.value), ...p }, opts.map((o) => { const [v, l] = Array.isArray(o) ? o : [o, o]; return h('option', { value: v, selected: v === value }, l); }));
export const check = (label, checked, onchange, hint) => h('label.check', h('input', { type: 'checkbox', checked, onchange: (e) => onchange(e.target.checked) }), h('span', label, hint && h('small.dim', { style: { display: 'block', 'font-size': '13px' } }, hint)));
export const msg = (kind, ...k) => h('div.msg', { class: kind, role: kind === 'bad' ? 'alert' : null }, icon(kind === 'good' ? 'check' : kind === 'bad' || kind === 'ok' ? 'warn' : 'info'), h('div', k));
export const skeleton = (n = 4, height = 44) => h('div.stack', { 'aria-busy': 'true', 'aria-label': 'Loading' }, Array.from({ length: n }, (_, i) => h('div.skel', { style: { height: `${height}px`, width: `${100 - (i % 3) * 8}%` } })));
export function tabs(items, onpick, current = items[0][0]) {
  const el = h('div.tabs', { role: 'tablist' }, items.map(([id, label]) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(id === current), data: { id }, onclick: () => pick(id) }, label)));
  const pick = (id) => { for (const b of el.children) b.setAttribute('aria-selected', String(b.dataset.id === id)); onpick(id); };
  el.addEventListener('keydown', (e) => { if (!/Arrow(Left|Right)/.test(e.key)) return; const a = [...el.children], i = a.findIndex((b) => b.getAttribute('aria-selected') === 'true'), n = a[(i + (e.key === 'ArrowRight' ? 1 : a.length - 1)) % a.length]; n.focus(); pick(n.dataset.id); });
  return el;
}

let toastRoot = null;
export const setToastRoot = (r) => { toastRoot = r; };
export function toast(text) {
  const root = toastRoot || document.body;
  root.querySelector('.toast')?.remove();
  const t = h('div.toast', { role: 'status' }, text);
  root.append(t);
  setTimeout(() => t.remove(), 2600);
}
export async function copy(text, what = 'Copied') {
  try { await navigator.clipboard.writeText(text); toast(what); } catch { toast("Couldn't copy. Select the text and copy it instead."); }
}
export const tagChip = (t, count, onclick) => h('button.chip', { type: 'button', title: 'Copy', onclick: onclick || (() => copy(t, `Copied "${t}"`)) }, t, count != null && h('small', count));
export function download(name, data, type = 'text/csv') {
  const a = h('a', { href: URL.createObjectURL(new Blob([data], { type })), download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
export const csvBtn = (name, rows, cols) => btn('CSV', () => download(`${name}.csv`, toCSV(rows, cols)), { ic: 'down', cls: 'sm', title: 'Download as a spreadsheet' });

/** Run async work into a container with loading, error and retry states. Newer calls win over older ones. */
const runs = new WeakMap();
export async function load(el, fn, placeholder = skeleton()) {
  const id = {}; runs.set(el, id);
  put(el, placeholder);
  try {
    const out = await fn();
    if (runs.get(el) === id) put(el, out);
  } catch (e) {
    console.error('VidInk', e);
    if (runs.get(el) === id) put(el, msg('bad', h('span', e.message), btn('Try again', () => load(el, fn, placeholder), { cls: 'sm', ic: 'refresh' })));
  }
}
/** Disable a button while its work runs, and surface failures. */
export async function busy(b, fn) {
  b.disabled = true; b.classList.add('busy');
  try { return await fn(); } catch (e) { console.error('VidInk', e); toast(e.message); } finally { b.disabled = false; b.classList.remove('busy'); }
}
export async function applyTheme(el, theme) {
  const dark = theme === 'dark' || (theme !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
  el.dataset.theme = dark ? 'dark' : 'light';
}
