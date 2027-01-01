// Number, date and text helpers shared by every surface.
const compactFmt = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 });
const fullFmt = new Intl.NumberFormat('en');

export const isNum = (n) => typeof n === 'number' && Number.isFinite(n);
export const compact = (n) => (isNum(n) ? compactFmt.format(n) : '–');
export const full = (n) => (isNum(n) ? fullFmt.format(Math.round(n)) : '–');
export const pct = (n, d = 1) => (isNum(n) ? `${n.toFixed(d).replace(/\.0+$/, '')}%` : '–');
export const mult = (n) => (isNum(n) ? `${n >= 10 ? Math.round(n) : n.toFixed(1)}x` : '–');
export const money = (n) =>
  !isNum(n) ? '–' : n >= 1000 ? `$${compactFmt.format(n)}` : `$${n < 10 ? n.toFixed(2) : Math.round(n)}`;
export const rate = (n) => (!isNum(n) ? '–' : n >= 100 ? compact(n) : n >= 1 ? n.toFixed(1).replace(/\.0$/, '') : n > 0 ? n.toFixed(2) : '0');
export const plural = (n, one, many = `${one}s`) => `${full(n)} ${n === 1 ? one : many}`;

const MULT = { K: 1e3, M: 1e6, B: 1e9, T: 1e12 };
/** "1.2M views" → 1200000, "2,352,804 views" → 2352804, "No views" → 0 */
export function parseCount(text) {
  if (isNum(text)) return text;
  if (!text) return null;
  if (/^no /i.test(text.trim())) return 0;
  const m = String(text).replace(/,/g, '').match(/(\d+(?:\.\d+)?)\s*([KMBT])?(?![a-z])/i);
  return m ? Math.round(parseFloat(m[1]) * (m[2] ? MULT[m[2].toUpperCase()] : 1)) : null;
}

const UNIT = { s: 1, mi: 60, h: 3600, d: 86400, w: 604800, mo: 2629800, y: 31557600 };
/** "3 years ago", "8d ago", "Streamed 2 weeks ago" → age in hours */
export function parseAge(text) {
  const m = String(text || '').match(/(\d+)\s*(seconds?|secs?|s|minutes?|mins?|m|hours?|hrs?|h|days?|d|weeks?|wks?|w|months?|mos?|years?|yrs?|y)\s+ago/i);
  if (!m) return null;
  const u = m[2].toLowerCase();
  const key = u.startsWith('mo') ? 'mo' : u.startsWith('m') ? 'mi' : u[0];
  // YouTube floors the unit, so the real age sits between n and n+1. Use the midpoint for long units.
  const n = +m[1] + (['w', 'mo', 'y'].includes(key) ? 0.5 : 0.25);
  return (n * UNIT[key]) / 3600;
}

/** "1:02:03" → 3723 */
export function parseDuration(text) {
  if (!/^\d+(:\d{1,2})+$/.test(text || '')) return null;
  return text.split(':').reduce((a, b) => a * 60 + +b, 0);
}
export function duration(sec) {
  if (!isNum(sec)) return '–';
  sec = Math.round(sec);
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = String(sec % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}
/** ISO 8601 "PT1H2M3S" → seconds */
export function isoDuration(s) {
  const m = String(s || '').match(/P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  return m ? (+m[1] || 0) * 86400 + (+m[2] || 0) * 3600 + (+m[3] || 0) * 60 + (+m[4] || 0) : null;
}

export const date = (d) => (d ? new Date(d).toLocaleDateString('en', { year: 'numeric', month: 'short', day: 'numeric' }) : '–');
export const shortDate = (d) => new Date(d).toLocaleDateString('en', { month: 'short', day: 'numeric' });
export function dayKey(d = new Date()) {
  d = new Date(d);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export function ago(d) {
  if (!d) return '–';
  const h = (Date.now() - new Date(d)) / 36e5;
  if (h < 1) return 'just now';
  if (h < 24) return `${Math.floor(h)}h ago`;
  const days = h / 24;
  if (days < 14) return `${Math.floor(days)}d ago`;
  if (days < 60) return `${Math.floor(days / 7)}w ago`;
  if (days < 365) return `${Math.floor(days / 30.44)}mo ago`;
  return `${(days / 365.25).toFixed(1).replace(/\.0$/, '')}y ago`;
}

export const clamp = (n, a = 0, b = 100) => Math.min(b, Math.max(a, n));
/** Map v from [a,b] to 0..100, clamped. */
export const scale = (v, a, b) => (isNum(v) ? clamp(((v - a) / (b - a)) * 100) : 0);
export const sum = (a) => a.reduce((x, y) => x + y, 0);
export const mean = (a) => (a.length ? sum(a) / a.length : null);
export function median(a) {
  a = a.filter(isNum).sort((x, y) => x - y);
  if (!a.length) return null;
  const m = a.length >> 1;
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
}
export const uniq = (a) => [...new Set(a)];
export const groupCount = (list) => {
  const m = new Map();
  for (const x of list) m.set(x, (m.get(x) || 0) + 1);
  return [...m].sort((a, b) => b[1] - a[1]);
};

export function toCSV(rows, cols) {
  const esc = (v) => {
    v = v == null ? '' : String(v);
    if (/^[=+\-@\t\r]/.test(v) && !/^-?\d+(\.\d+)?$/.test(v)) v = `'${v}`; // stop spreadsheets running cell text as a formula
    return /[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
  };
  return [cols.map((c) => esc(c.label)).join(','), ...rows.map((r) => cols.map((c) => esc(c.get(r))).join(','))].join('\n');
}
export function parseCSV(text) {
  const rows = [[]];
  let cell = '', q = false;
  text = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') q = false;
      else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === ',') { rows.at(-1).push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      rows.at(-1).push(cell); cell = ''; rows.push([]);
    } else cell += ch;
  }
  rows.at(-1).push(cell);
  const clean = rows.filter((r) => r.some((c) => c !== ''));
  const head = clean.shift() || [];
  return clean.map((r) => Object.fromEntries(head.map((h, i) => [h.trim(), r[i] ?? ''])));
}

/** Work out what the user typed or pasted: a video, a channel, or a plain search. */
export function parseTarget(input) {
  const s = String(input || '').trim();
  if (!s) return null;
  const v = s.match(/(?:youtu\.be\/|[?&]v=|\/shorts\/|\/live\/|\/embed\/|studio\.youtube\.com\/video\/)([\w-]{11})/);
  if (v) return { type: 'video', id: v[1] };
  const c = s.match(/(?:channel\/)?(UC[\w-]{22})/);
  if (c) return { type: 'channel', id: c[1] };
  const h = s.match(/youtube\.com\/(@[^/?#\s]+|c\/[^/?#\s]+|user\/[^/?#\s]+)/i) || s.match(/^(@[\w.\-·]+)$/);
  if (h) return { type: 'channel', handle: decodeURIComponent(h[1]) };
  return { type: 'query', q: s };
}
