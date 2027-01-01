// Pieces used by more than one dashboard page.
import { h, put, btn, icon, toast, copy, xTag, iconBtn, field, select } from '../ui/ui.js';
import { compact, ago, rate, duration, full } from '../lib/format.js';
import { thumb } from '../lib/parse.js';
import { update, uid, get } from '../lib/store.js';
import * as aiLib from '../lib/ai.js';
import { USAGE_URL } from '../lib/chatgpt.js';

export const go = (page, params) => { location.hash = page + (params ? '?' + new URLSearchParams(params) : ''); };
export const href = (page, params) => `#${page}${params ? '?' + new URLSearchParams(params) : ''}`;
export const head = (title, sub, ...actions) => h('div.head', h('div', h('h1', title), sub && h('p', sub)), actions.length > 0 && h('div.row.wrap', actions));
export const section = (title, sub, ...kids) => h('section', h('h2', title), sub && h('p', sub), kids);
export const empty = (title, text, ...actions) => h('div.empty', h('h2', title), h('p', text), actions.length > 0 && h('div.row.wrap', actions));
export const ytLink = (id) => `https://www.youtube.com/watch?v=${id}`;

export const vidCell = (v, sub) => h('div.vid', h('img', { src: thumb(v.id), alt: '', loading: 'lazy' }), h('div', h('a.clip2', { href: href('video', { id: v.id }) }, v.title), sub !== false && h('small', sub ?? [v.channel, v.publishedAt ? ago(v.publishedAt) : v.ageText, v.seconds && duration(v.seconds)].filter(Boolean).join(' · '))));

/** Sortable table. cols: [{ label, cell, sort?, r? }] */
export function table(rows, cols, { sort = null, limit = 25 } = {}) {
  let by = sort, dir = -1, shown = limit;
  const el = h('div.stack');
  const draw = () => {
    const c = by != null && cols[by], data = c?.sort ? [...rows].sort((a, b) => { const x = c.sort(a) ?? -Infinity, y = c.sort(b) ?? -Infinity; return (x < y ? -1 : x > y ? 1 : 0) * dir; }) : rows;
    put(el, h('div.tblwrap', h('table.tbl', h('thead', h('tr', cols.map((k, i) => h('th', { class: k.r ? 'r' : null, 'aria-sort': i === by ? (dir < 0 ? 'descending' : 'ascending') : null }, k.sort ? h('button', { type: 'button', onclick: () => { dir = by === i ? -dir : -1; by = i; draw(); } }, k.label, i === by ? (dir < 0 ? ' ↓' : ' ↑') : '') : k.label)))),
      h('tbody', data.slice(0, shown).map((r) => h('tr', cols.map((k) => h('td', { class: k.r ? 'r num' : null }, k.cell(r)))))))), rows.length > shown && h('div', btn(`Show ${Math.min(50, rows.length - shown)} more`, () => { shown += 50; draw(); }, { cls: 'sm' })));
  };
  draw();
  return el;
}
export const COL = {
  video: { label: 'Video', cell: (v) => vidCell(v) },
  views: { label: 'Views', r: true, cell: (v) => h('span', { title: full(v.views) }, compact(v.views)), sort: (v) => v.views },
  vph: { label: 'Views/hour', r: true, cell: (v) => rate(v.vph), sort: (v) => v.vph },
  x: { label: 'Vs typical', r: true, cell: (v) => xTag(v.x), sort: (v) => v.x },
  age: { label: 'Published', r: true, cell: (v) => (v.publishedAt ? ago(v.publishedAt) : v.ageText || '–'), sort: (v) => -(v.ageHours ?? 1e9) },
  plan: { label: '', cell: (v) => iconBtn('plus', 'Save idea to planner', () => savePlan({ title: v.title, notes: `Inspired by ${ytLink(v.id)}` })) },
};
export const videoCSV = [{ label: 'Title', get: (v) => v.title }, { label: 'URL', get: (v) => ytLink(v.id) }, { label: 'Channel', get: (v) => v.channel || '' }, { label: 'Views', get: (v) => v.views }, { label: 'Views per hour', get: (v) => v.vph?.toFixed(1) }, { label: 'Vs typical', get: (v) => v.x?.toFixed(2) }, { label: 'Published', get: (v) => v.publishedAt || v.ageText }, { label: 'Length (s)', get: (v) => v.seconds }];

export async function savePlan(p) {
  await update('plans', (a) => [{ id: uid(), stage: 'idea', title: '', keyword: '', notes: '', due: '', createdAt: Date.now(), ...p }, ...a]);
  toast('Saved to planner');
}

/** Single-line search form used at the top of most tools. */
export function ask({ label, value = '', placeholder, button, onsubmit, extra = [] }) {
  const input = h('input.in', { value, placeholder, type: 'search', autocomplete: 'off', spellcheck: 'false' });
  return h('form.searchbar', { onsubmit: (e) => { e.preventDefault(); const v = input.value.trim(); if (v) onsubmit(v); else input.focus(); } }, h('div.grow', field(label, input)), extra, h('button.btn.pri', { type: 'submit' }, button));
}

export async function myChannelId() { return (await get('settings')).myChannel; }
/** AI button row: runs when a provider is ready, otherwise points to Settings. */
export async function aiNote(alt) {
  const s = await aiLib.status().catch((e) => ({ ready: false, reason: e.message }));
  if (s.ready && (await get('settings')).ai.provider === 'chatgpt') return h('p.small.dim', 'Using ChatGPT plan. ', h('a', { href: USAGE_URL, target: '_blank', rel: 'noopener' }, 'Manage usage'));
  if (s.ready) return s.download ? h('p.small.dim', "Chrome downloads its AI model the first time you use it, which can take several minutes.") : null;
  return h('p.small.dim', `${s.reason} ${alt || ''} `, h('a', { href: '#settings?s=ai' }, 'Set up AI'));
}
export const aiReady = async () => (await aiLib.status().catch(() => ({}))).ready;
export const textOut = (text, name = 'Text') => h('div.stack', h('div.prose', text), h('div', btn('Copy', () => copy(text, `${name} copied`), { ic: 'copy', cls: 'sm' })));
/** Renders the light markdown that models produce, as DOM nodes. */
export function rich(text) {
  const inline = (s) => s.split(/(\*\*[^*]+\*\*|`[^`]+`)/).map((p) => (p.startsWith('**') ? h('b', p.slice(2, -2)) : p.startsWith('`') ? h('code', p.slice(1, -1)) : p));
  return h('div.stack', { style: { 'max-width': '72ch', gap: '10px' } }, text.split(/\n{2,}/).map((block) => {
    const lines = block.split('\n').filter((l) => l.trim());
    if (!lines.length) return null;
    const out = [];
    let list = null;
    for (const l of lines) {
      const li = l.match(/^\s*(?:[-*•]|\d+[.)])\s+(.*)/), hd = l.match(/^#{1,4}\s+(.*)/);
      if (li) { if (!list) out.push((list = h(/^\s*\d/.test(l) ? 'ol' : 'ul', { style: { 'list-style': /^\s*\d/.test(l) ? 'decimal' : 'disc', 'padding-left': '22px', display: 'grid', gap: '5px' } }))); list.append(h('li', inline(li[1]))); }
      else { list = null; out.push(hd ? h('h3', inline(hd[1])) : h('p', inline(l))); }
    }
    return out;
  }));
}
export function modal(title, body, onclose) {
  const d = h('dialog', h('div.row.between', { style: { 'margin-bottom': '16px' } }, h('h2', title), iconBtn('x', 'Close', () => d.close())), body);
  d.addEventListener('close', () => { d.remove(); onclose?.(); });
  d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
  document.body.append(d); d.showModal();
  return d;
}
export const REGIONS = [['US', 'United States'], ['IN', 'India'], ['GB', 'United Kingdom'], ['CA', 'Canada'], ['AU', 'Australia'], ['DE', 'Germany'], ['FR', 'France'], ['ES', 'Spain'], ['IT', 'Italy'], ['NL', 'Netherlands'], ['BR', 'Brazil'], ['MX', 'Mexico'], ['JP', 'Japan'], ['KR', 'South Korea'], ['ID', 'Indonesia'], ['PH', 'Philippines'], ['PK', 'Pakistan'], ['BD', 'Bangladesh'], ['NG', 'Nigeria'], ['ZA', 'South Africa'], ['KE', 'Kenya'], ['EG', 'Egypt'], ['SA', 'Saudi Arabia'], ['AE', 'United Arab Emirates'], ['TR', 'Türkiye'], ['PL', 'Poland'], ['SE', 'Sweden'], ['VN', 'Vietnam'], ['TH', 'Thailand'], ['MY', 'Malaysia'], ['SG', 'Singapore'], ['AR', 'Argentina'], ['CO', 'Colombia'], ['NZ', 'New Zealand'], ['IE', 'Ireland']];
export const regionSelect = (value, onchange) => select(REGIONS, value, onchange);
