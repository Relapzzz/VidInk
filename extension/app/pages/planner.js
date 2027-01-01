import { h, put, btn, field, select, tabs, iconBtn, toast, scoreTag } from '../../ui/ui.js';
import { get, update, uid, onChange } from '../../lib/store.js';
import { dayKey } from '../../lib/format.js';
import { scoreTitle } from '../../lib/score.js';
import { head, modal, go } from '../parts.js';

const STAGES = [['idea', 'Ideas'], ['script', 'Scripting'], ['film', 'Filming'], ['edit', 'Editing'], ['ready', 'Scheduled'], ['done', 'Published']];
const TODO = ['Title and two backups', 'Thumbnail, two versions', 'Hook written', 'Description and chapters', 'Tags', 'End screen picked'];
const name = (p) => p.title || (p.keyword ? `Idea: ${p.keyword}` : p.notes?.split('\n')[0] || 'Untitled');
const local = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };

function edit(p) {
  const s = { todo: {}, ...structuredClone(p) }, i = (k, el) => { el.value = s[k] || ''; el.addEventListener('input', () => { s[k] = el.value; }); return el; };
  const d = modal(p.createdAt && p.id ? 'Edit video' : 'New video', h('form.stack', { onsubmit: async (e) => { e.preventDefault(); await update('plans', (a) => (a.some((x) => x.id === s.id) ? a.map((x) => (x.id === s.id ? s : x)) : [s, ...a])); d.close(); } },
    field('Title', i('title', h('input.in', { placeholder: 'Working title' }))), h('div.cols.even', { style: { gap: '12px' } }, field('Stage', select(STAGES, s.stage, (v) => { s.stage = v; })), field('Publish date', i('due', h('input.in', { type: 'date' })))), field('Keyword', i('keyword', h('input.in'))), field('Notes', i('notes', h('textarea.in', { style: { 'min-height': '130px' } }))),
    h('fieldset', { style: { border: 0, padding: 0, margin: 0 } }, h('legend', { style: { 'font-weight': 600, 'font-size': '13px', padding: 0, 'margin-bottom': '6px' } }, 'Checklist'), h('div.cols.even', { style: { gap: '6px 12px' } }, TODO.map((t) => h('label.check.small', h('input', { type: 'checkbox', checked: !!s.todo[t], onchange: (e) => { s.todo[t] = e.target.checked; } }), t)))),
    h('div.row.between.wrap', h('div.row', h('button.btn.pri', { type: 'submit' }, 'Save'), btn('Title lab', () => { d.close(); go('titles', { k: s.keyword || '', t: s.title || '' }); }), btn('Script', () => { d.close(); go('script', { t: s.title || s.keyword || '' }); })), h('div.row', iconBtn('trash', 'Delete', async () => { await update('plans', (a) => a.filter((x) => x.id !== s.id)); d.close(); toast('Deleted'); })))));
}
export default async function (root, { v = 'board' }) {
  const body = h('div', { style: { 'margin-top': '20px' } });
  let view = v, month = new Date(); month.setDate(1);
  const fresh = (x = {}) => edit({ id: uid(), stage: 'idea', title: '', keyword: '', notes: '', due: '', createdAt: Date.now(), ...x });
  const board = (plans) => h('div.board', STAGES.map(([id, label]) => { const mine = plans.filter((p) => p.stage === id);
    const lane = h('div.lane', { ondragover: (e) => { e.preventDefault(); lane.classList.add('over'); }, ondragleave: (e) => { if (!lane.contains(e.relatedTarget)) lane.classList.remove('over'); }, ondrop: (e) => { e.preventDefault(); lane.classList.remove('over'); const pid = e.dataTransfer.getData('text/plain'); update('plans', (a) => a.map((p) => (p.id === pid ? { ...p, stage: id } : p))); } }, h('h3', label, h('span.dim', mine.length)),
      mine.map((p) => { const n = Object.values(p.todo || {}).filter(Boolean).length; return h('button.plan', { type: 'button', draggable: 'true', ondragstart: (e) => e.dataTransfer.setData('text/plain', p.id), onclick: () => edit(p) }, h('b', name(p)), h('div.row.wrap.small', p.title && scoreTag(scoreTitle(p.title, p.keyword).score, 'Title'), p.due && h('span', { class: p.due < dayKey() && p.stage !== 'done' ? 'tag bad' : 'dim' }, local(p.due).toLocaleDateString('en', { month: 'short', day: 'numeric' })), n > 0 && h('span.dim', `${n}/${TODO.length} done`))); }), id === 'idea' && btn('Add idea', () => fresh(), { cls: 'sm quiet', ic: 'plus' }));
    return lane; }));
  const cal = (plans) => { const first = new Date(month), start = new Date(first); start.setDate(1 - first.getDay()); const weeks = Math.ceil((first.getDay() + new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()) / 7), move = (n) => { month = new Date(month.getFullYear(), month.getMonth() + n, 1); draw(); };
    return h('div.stack', h('div.row', iconBtn('left', 'Previous month', () => move(-1)), h('h2', month.toLocaleDateString('en', { month: 'long', year: 'numeric' })), iconBtn('right', 'Next month', () => move(1))), h('div.cal', ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((x) => h('div.wd', x)), Array.from({ length: weeks * 7 }, (_, i) => { const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i), k = dayKey(d); return h('div', { class: `${d.getMonth() !== month.getMonth() ? 'off' : ''} ${k === dayKey() ? 'today' : ''}`, ondblclick: (e) => { if (e.target === e.currentTarget) fresh({ due: k }); } }, h('span', d.getDate()), plans.filter((p) => p.due === k).map((p) => h('button.clip', { type: 'button', onclick: () => edit(p), title: name(p) }, name(p)))); })), h('p.small.dim', 'Double-click a day to plan a video on it.')); };
  const draw = async () => { const plans = await get('plans'); put(body, view === 'board' ? board(plans) : cal(plans)); };
  put(root, head('Planner', 'From idea to published. Anything you save elsewhere in VidInk lands in Ideas.', btn('New video', () => fresh(), { cls: 'pri', ic: 'plus' })), tabs([['board', 'Board'], ['cal', 'Calendar']], (x) => { view = x; draw(); }, view), body);
  await draw();
  return onChange('plans', draw);
}
