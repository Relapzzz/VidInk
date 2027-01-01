import { h, put, btn, field, tabs, iconBtn, copy, toast } from '../../ui/ui.js';
import { get, update, uid, onChange } from '../../lib/store.js';
import { tagChars } from '../../lib/score.js';
import { head, empty, modal } from '../parts.js';

const KIND = {
  tagSets: { label: 'Tag sets', one: 'tag set', text: (x) => x.tags.join(', '), from: (t) => ({ tags: t.split(/[,\n]/).map((s) => s.trim()).filter(Boolean) }), hint: 'Separate tags with commas.', none: 'Groups of tags you reuse. Save them from any video, keyword or Studio.' },
  templates: { label: 'Description templates', one: 'template', text: (x) => x.text, from: (text) => ({ text }), hint: 'Use {title}, {keyword}, {summary} and {hashtag} as placeholders.', none: 'Your standard links, credits and layout, ready to drop into Studio.' },
  replies: { label: 'Comment replies', one: 'reply', text: (x) => x.text, from: (text) => ({ text }), hint: 'Appears in the VidInk drawer on Studio\'s comments page.', none: 'Answers you give again and again, one click away in Studio.' },
};
export default async function (root, { k = 'tagSets' }) {
  let kind = KIND[k] ? k : 'tagSets';
  const body = h('div', { style: { 'margin-top': '20px', 'max-width': '820px' } });
  const edit = (x = {}) => { const K = KIND[kind], n = h('input.in', { value: x.name || '', required: true }), t = h('textarea.in', { style: { 'min-height': '180px' }, required: true }); t.value = x.id ? K.text(x) : '';
    const d = modal(x.id ? `Edit ${K.one}` : `New ${K.one}`, h('form.stack', { onsubmit: async (e) => { e.preventDefault(); const rec = { id: x.id || uid(), name: n.value.trim(), ...K.from(t.value) }; await update(kind, (a) => (x.id ? a.map((y) => (y.id === x.id ? rec : y)) : [rec, ...a])); d.close(); } }, field('Name', n), field('Content', t, K.hint), h('div', h('button.btn.pri', { type: 'submit' }, 'Save')))); };
  const draw = async () => { const K = KIND[kind], list = await get(kind); put(body, list.length ? h('div.list', list.map((x) => h('div.row.between.top', { style: { gap: '20px' } }, h('div.grow', h('b', x.name), h('p.small.dim.clip2', { style: { 'white-space': 'pre-line' } }, K.text(x)), x.tags && h('span.small.dimmer', `${x.tags.length} tags, ${tagChars(x.tags)} characters`)), h('div.row', iconBtn('copy', `Copy ${x.name}`, () => copy(K.text(x))), btn('Edit', () => edit(x), { cls: 'sm' }), iconBtn('trash', `Delete ${x.name}`, async () => { await update(kind, (a) => a.filter((y) => y.id !== x.id)); toast(`Deleted "${x.name}"`); }))))) : empty(`No ${K.label.toLowerCase()} yet`, K.none, btn(`Add a ${K.one}`, () => edit(), { cls: 'pri' }))); };
  put(root, head('Saved', 'The pieces you use on every upload.', btn('Add', () => edit(), { ic: 'plus', cls: 'pri' })), tabs(Object.entries(KIND).map(([id, x]) => [id, x.label]), (x) => { kind = x; draw(); }, kind), body);
  await draw();
  const off = Object.keys(KIND).map((x) => onChange(x, draw));
  return () => off.forEach((f) => f());
}
