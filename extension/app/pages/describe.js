import { h, put, btn, busy, drop, factors, field, copy, tagChip, select, toast } from '../../ui/ui.js';
import { ask as aiAsk, SYSTEM, wrap } from '../../lib/ai.js';
import { get, update, uid } from '../../lib/store.js';
import { yt } from '../../lib/rpc.js';
import { scoreSEO, tagPool, fitTags, tagChars, focusKeyword } from '../../lib/score.js';
import { uniq } from '../../lib/format.js';
import { head, section, aiNote, aiReady } from '../parts.js';

/** Tags from live autocomplete plus what ranking videos use. */
export async function suggestTags(kw, title = '') {
  const [sg, res] = await Promise.all([yt.suggest(kw), yt.search(kw)]), d = await yt.videos(res.videos.slice(0, 12).map((v) => v.id)), pool = tagPool(d).filter(([, n]) => n > 1).map(([t]) => t);
  return uniq([kw.toLowerCase(), ...sg.slice(0, 10), ...pool.slice(0, 25), ...(title ? [focusKeyword({ title, tags: [] })] : [])]).slice(0, 36);
}
export const fillTemplate = (t, v) => t.replace(/\{(\w+)\}/g, (m, k) => v[k] ?? m);
const BASE = `{title}\n\nIn this video: {summary}\n\n▬ Chapters ▬\n0:00 Intro\n\n▬ Watch next ▬\n\n\n▬ Links ▬\n\n\n#{hashtag}`;

export default async function (root, { k = '', t = '' }) {
  const s = k || t ? { kw: k, title: t, notes: '', desc: '', tags: [] } : JSON.parse(sessionStorage.describe || 'null') || { kw: '', title: '', notes: '', desc: '', tags: [] };
  const templates = await get('templates'), ready = await aiReady(), side = h('div.stack.lg'), pool = h('div'), chosen = h('div');
  const save = () => { sessionStorage.describe = JSON.stringify(s); const v = { title: s.title, description: s.desc, tags: s.tags }, r = scoreSEO(v, s.kw || undefined); put(side, h('div.row', { style: { gap: '16px' } }, drop(s.title ? r.score : null, 84), h('div', h('h2', 'Checklist'), h('p.small.dim', s.title ? `Judged against "${r.keyword}".` : 'Add a title to start.'))), s.title && factors(r.factors)); };
  const bind = (key, el) => { el.value = s[key]; el.addEventListener('input', () => { s[key] = el.value; save(); }); return el; };
  const kw = bind('kw', h('input.in', { placeholder: 'e.g. home espresso' })), title = bind('title', h('input.in', { placeholder: 'Your video title' })), notes = bind('notes', h('textarea.in', { placeholder: 'What you cover, in any order. Timestamps, links and names help.' })), desc = bind('desc', h('textarea.in', { style: { 'min-height': '320px' }, placeholder: 'Your description' }));
  const setDesc = (v) => { s.desc = v; desc.value = v; save(); };
  const drawTags = () => { save(); put(chosen, s.tags.length ? h('div.chips', s.tags.map((x) => h('button.chip', { type: 'button', title: 'Remove', onclick: () => { s.tags = s.tags.filter((y) => y !== x); drawTags(); } }, x, h('small', '×')))) : h('p.small.dim', 'None chosen yet.'), h('div.row.wrap', { style: { 'margin-top': '10px' } }, h('span.small.dim', `${tagChars(s.tags)} of 500 characters`), btn('Copy', () => copy(s.tags.join(', '), 'Tags copied'), { ic: 'copy', cls: 'sm', disabled: !s.tags.length }), btn('Save as set', async () => { await update('tagSets', (a) => [{ id: uid(), name: s.kw || s.title, tags: s.tags }, ...a]); toast('Saved'); }, { ic: 'save', cls: 'sm', disabled: !s.tags.length }))); };
  const find = (b) => busy(b, async () => { const q = s.kw.trim() || s.title.trim(); if (!q) throw new Error('Add a keyword or title first.'); const list = await suggestTags(q, s.title); put(pool, h('p.small.dim', 'Click to add.'), h('div.chips', list.map((x) => tagChip(x, null, () => { s.tags = fitTags([...s.tags, x]); drawTags(); }))), h('div', { style: { 'margin-top': '10px' } }, btn('Add the best fit', () => { s.tags = fitTags([...s.tags, ...list.slice(0, 20)]); drawTags(); }, { cls: 'sm' }))); });
  put(root, head('Description & tags', 'Write once, check as you go, paste into Studio.'), h('div.cols', h('div.stack.lg',
    h('div.stack', h('div.cols.even', { style: { gap: '14px' } }, field('Keyword', kw), field('Title', title)), field('Notes', notes),
      h('div.row.wrap', ready && btn('Write description', (e) => busy(e.currentTarget, async () => { if (!s.title && !s.notes) throw new Error('Add a title or some notes first.'); setDesc(await aiAsk({ system: SYSTEM, prompt: `Write a YouTube description of 150 to 250 words. The first sentence should work on its own in search results and use the keyword naturally. Then say what the video covers and who it helps. If the notes contain timestamps, add a chapter list that starts at 0:00; otherwise leave chapters out. Only include links given in the notes. End with up to 3 hashtags. Return only the description.\n${wrap({ keyword: s.kw, title: s.title, notes: s.notes })}` })); }), { cls: 'pri', ic: 'spark' }),
        btn('Start from a template', () => setDesc(fillTemplate(templates[0]?.text || BASE, { title: s.title, keyword: s.kw, summary: s.notes.split('\n')[0] || '', hashtag: (s.kw || 'youtube').replace(/\s+/g, '') }))), templates.length > 1 && select([['', 'Another template'], ...templates.map((x) => [x.id, x.name])], '', (id) => { const x = templates.find((y) => y.id === id); if (x) setDesc(fillTemplate(x.text, { title: s.title, keyword: s.kw, summary: s.notes })); }, { style: { width: 'auto' } })), await aiNote('Templates work without it.')),
    section('Description', null, desc, h('div.row', { style: { 'margin-top': '10px' } }, btn('Copy', () => copy(s.desc, 'Description copied'), { ic: 'copy', cls: 'sm' }), btn('Save as template', async () => { if (!s.desc.trim()) return toast('Nothing to save yet.'); await update('templates', (a) => [{ id: uid(), name: s.title.slice(0, 50) || 'Template', text: s.desc }, ...a]); toast('Saved to templates'); }, { ic: 'save', cls: 'sm' }))),
    section('Tags', 'From live autocomplete and the tags ranking videos use.', h('div.stack', chosen, h('div', btn('Suggest tags', (e) => find(e.currentTarget), { ic: 'search' })), pool))), side));
  drawTags();
}
