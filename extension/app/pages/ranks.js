import { h, put, btn, busy, field, iconBtn, toast } from '../../ui/ui.js';
import { lineChart, spark } from '../../ui/charts.js';
import { get, update, onChange } from '../../lib/store.js';
import { track } from '../../lib/rpc.js';
import { parseTarget, ago } from '../../lib/format.js';
import { head, table, empty, vidCell, href, modal } from '../parts.js';

const last = (r) => r.history.at(-1), prev = (r) => r.history.at(-2);
export default async function (root, { v, k }) {
  const kw = h('input.in', { value: k || '', placeholder: 'e.g. home espresso setup' }), vid = h('input.in', { value: v || '', placeholder: 'Video link' }), out = h('div'), add = h('button.btn.pri', { type: 'submit' }, 'Track');
  const form = h('form.searchbar', { onsubmit: (e) => { e.preventDefault(); const t = parseTarget(vid.value) || {}, id = t.type === 'video' ? t.id : /^[\w-]{11}$/.test(vid.value.trim()) ? vid.value.trim() : null; if (!kw.value.trim() || !id) return toast('Add a keyword and a video link.'); busy(add, async () => { await track.addRank(kw.value.trim(), id); kw.value = ''; }); } }, h('div.grow', field('Keyword', kw)), h('div.grow', field('Video', vid)), add);
  put(root, head('Rank tracker', 'Where a video sits in search for a keyword, checked once a day as a signed-out viewer sees it. Your own history and location don\'t skew it.', btn('Check now', (e) => busy(e.currentTarget, async () => { for (const r of await get('ranks')) await track.checkRank(r.id); }), { ic: 'refresh' })), form, out);
  const posTag = (p) => (p == null ? h('span.dimmer', 'Not in top 60') : h('span.tag', { class: p <= 3 ? 'hot' : p <= 10 ? 'good' : p <= 20 ? 'ok' : '' }, `#${p}`));
  const draw = async () => {
    const all = await get('ranks');
    put(out, all.length ? table(all, [{ label: 'Keyword', cell: (r) => h('a', { href: href('keywords', { q: r.keyword }), style: { 'font-weight': 600 } }, r.keyword) }, { label: 'Video', cell: (r) => vidCell({ id: r.videoId, title: r.title }, false) }, { label: 'Position', r: true, cell: (r) => posTag(last(r)?.pos), sort: (r) => -(last(r)?.pos ?? 999) },
      { label: 'Change', r: true, cell: (r) => { const a = prev(r)?.pos, b = last(r)?.pos; return !prev(r) ? h('span.dimmer', 'New') : a == null || b == null ? (b ? 'Entered' : a ? 'Dropped out' : '–') : a === b ? 'Same' : h('span.tag', { class: b < a ? 'good' : 'bad' }, b < a ? `Up ${a - b}` : `Down ${b - a}`); } }, { label: 'Best', r: true, cell: (r) => { const b = Math.min(...r.history.map((x) => x.pos ?? 999)); return b < 999 ? `#${b}` : '–'; } }, { label: 'History', cell: (r) => spark(r.history.map((x) => (x.pos == null ? null : -x.pos))) }, { label: 'Checked', r: true, cell: (r) => (last(r) ? ago(last(r).t) : '–') },
      { label: '', cell: (r) => h('div.row', iconBtn('chart', 'Show history', () => modal(`"${r.keyword}"`, h('div.stack', h('p.small.dim', `${r.title}. Lower is better; gaps are days outside the top 60.`), lineChart([{ name: 'Position', points: r.history.map((x) => ({ x: x.t, y: x.pos })) }], { invert: true, fmt: (n) => `#${Math.round(n)}`, area: false })))), iconBtn('trash', `Stop tracking ${r.keyword}`, () => update('ranks', (a) => a.filter((x) => x.id !== r.id)))) }], { limit: 50 })
      : empty('Track the searches you want to win', 'Add the keyword you wrote the title for. If you slip, try a clearer title or a stronger opening line in the description.'));
  };
  await draw();
  return onChange('ranks', draw);
}
