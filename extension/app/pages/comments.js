import { h, put, load, btn, busy, select, field, stat, csvBtn, skeleton, toast } from '../../ui/ui.js';
import { yt } from '../../lib/rpc.js';
import { ask as aiAsk, SYSTEM, wrap } from '../../lib/ai.js';
import { compact, parseTarget, full, pct, uniq } from '../../lib/format.js';
import { analyseComments } from '../../lib/score.js';
import { head, ask, go, section, savePlan, ytLink, empty, aiNote, aiReady, rich, table } from '../parts.js';

const quote = (c, save) => h('div.row.between.top', { style: { gap: '14px' } }, h('div.quote', h('span.clip4', { onclick: (e) => e.currentTarget.classList.toggle('open'), title: c.text.length > 260 ? 'Click to read it all' : null }, c.text), h('small', `${c.author} · ${c.likes ? `${compact(c.likes)} ${c.likes === 1 ? 'like' : 'likes'} · ` : ''}${c.when}`)), save && btn('Save', () => savePlan({ title: '', notes: `Viewer request from ${c.author}: ${c.text}` }), { ic: 'plus', cls: 'sm' }));
const more = (list, save, none) => { if (!list.length) return h('p.dim', none); const el = h('div.list'); let n = 6; const draw = () => put(el, list.slice(0, n).map((c) => quote(c, save)), list.length > n && h('div', btn(`Show more (${list.length - n})`, () => { n += 15; draw(); }, { cls: 'sm' }))); draw(); return el; };

export default async function (root, { id, n = '200', by = 'top' }) {
  const out = h('div'), nav = (p) => go('comments', { id, n, by, ...p });
  put(root, head('Comments', 'What viewers ask for, ask about and complain about, on your videos or anyone else\'s.'), ask({ label: 'Video link', value: id ? ytLink(id) : '', placeholder: 'https://www.youtube.com/watch?v=…', button: 'Read comments', onsubmit: (v) => { const t = parseTarget(v); t?.type === 'video' ? nav({ id: t.id }) : toast('Paste a YouTube video link.'); }, extra: [field('How many', select([['100', '100'], ['200', '200'], ['500', '500'], ['1000', '1,000']], n, (v) => id && nav({ n: v }))), field('Which', select([['top', 'Most relevant'], ['new', 'Newest']], by, (v) => id && nav({ by: v })))] }), out);
  if (!id) return void put(out, empty("Start with your biggest competitor's best video", 'The requests in its comments are ideas with an audience already attached.'));
  await load(out, async () => {
    const [v, r] = await Promise.all([yt.video(id), yt.comments(id, +n, by === 'new')]);
    if (!r.comments.length) return empty('No comments to read', r.disabled ? 'Comments are turned off for this video.' : 'Nobody has commented yet.');
    const a = analyseComments(r.comments), total = a.mood.positive + a.mood.neutral + a.mood.negative || 1, p = (k) => (a.mood[k] / total) * 100, aiOut = h('div');
    const sum = (b) => busy(b, async () => put(aiOut, rich(await aiAsk({ system: SYSTEM, prompt: `Summarise these YouTube comments for a creator planning the next video. Use four short headed lists: What they loved, What bothered them, What they want next, Words they use. Quote briefly where it helps.\n${wrap({ video: v.title, comments: r.comments.slice(0, 250).map((c) => c.text.slice(0, 300)) })}` }))));
    return h('div.stack.lg',
      h('div', h('h2', v.title), h('p.small.dim', `Read ${full(r.comments.length)} of ${full(r.total)} comments.`)),
      h('div.stack', h('p.finding', a.requests.length ? [h('span.mark', `${a.requests.length} viewers asked for something specific`), ', and ', `${a.questions.length} asked a question.`] : [h('span.mark', `${pct(p('positive'), 0)} of comments are clearly positive`), `, ${pct(p('negative'), 0)} clearly negative.`]),
        h('div.mood', { role: 'img', 'aria-label': `Positive ${pct(p('positive'), 0)}, neutral ${pct(p('neutral'), 0)}, negative ${pct(p('negative'), 0)}` }, h('i', { style: { width: `${p('positive')}%`, background: 'var(--good)' } }), h('i', { style: { width: `${p('neutral')}%`, background: 'var(--line-2)' } }), h('i', { style: { width: `${p('negative')}%`, background: 'var(--bad)' } })),
        h('div.row.wrap.small', [['positive', 'Positive', 'var(--good)'], ['neutral', 'Neutral', 'var(--line-2)'], ['negative', 'Negative', 'var(--bad)']].map(([k, l, c]) => h('span.row', { style: { gap: '6px' } }, h('i', { style: { width: '10px', height: '10px', 'border-radius': '3px', background: c } }), `${l} ${pct(p(k), 0)}`)), h('span.dim', 'Judged by word lists, so sarcasm can fool it.'))),
      h('div.panel.stack', h('div.row.between.wrap', h('h2', 'Summary'), (await aiReady()) && btn('Summarise with AI', (e) => sum(e.currentTarget), { ic: 'spark', cls: 'pri' })), await aiNote(), aiOut),
      h('div.cols.even', section('They want you to make', null, more(a.requests, true, 'No clear requests here.')), section('They asked', null, more(a.questions, true, 'No questions here.'))),
      h('div.cols.even', section('They complained about', null, more(a.critical, false, 'Nothing negative stood out.')), section('They keep mentioning', null, h('div.chips', a.topics.map(([t, c]) => h('a.chip', { href: `#keywords?${new URLSearchParams({ q: t })}` }, t, h('small', c)))), a.fans.length > 0 && [h('h3', { style: { margin: '22px 0 8px' } }, 'Most active commenters'), h('p.small', a.fans.map(([f, c]) => `${f} (${c})`).join(', '))])),
      section('Pick a winner', 'For giveaways. One entry per person, chosen with a cryptographic random number. Only counts the comments loaded above.', picker(r.comments)),
      h('div', csvBtn(`comments-${id}`, r.comments, [{ label: 'Author', get: (c) => c.author }, { label: 'Comment', get: (c) => c.text }, { label: 'Likes', get: (c) => c.likes }, { label: 'Replies', get: (c) => c.replies }, { label: 'When', get: (c) => c.when }, { label: 'Tone', get: (c) => c.mood || '' }])));
  });
}
function picker(list) {
  const must = h('input.in', { placeholder: 'e.g. #giveaway' }), count = h('input.in', { type: 'number', min: 1, max: 50, value: 1, style: { width: '90px' } }), res = h('div', { 'aria-live': 'polite' });
  const draw = () => {
    const w = must.value.trim().toLowerCase(), people = new Map();
    for (const c of list) if (!c.creator && (!w || c.text.toLowerCase().includes(w)) && !people.has(c.authorId)) people.set(c.authorId, c);
    const pool = [...people.values()], won = [];
    while (won.length < Math.min(+count.value || 1, people.size)) { const lim = Math.floor(2 ** 32 / pool.length) * pool.length; let r; do { r = crypto.getRandomValues(new Uint32Array(1))[0]; } while (r >= lim); won.push(pool.splice(r % pool.length, 1)[0]); }
    put(res, won.length ? [h('p.small.dim', { style: { margin: '14px 0 4px' } }, `From ${full(people.size)} eligible people:`), h('div.list', won.map((c) => quote(c)))] : h('p.dim', 'Nobody matches that.'));
  };
  return h('div', h('div.searchbar', { style: { 'margin-bottom': 0 } }, h('div.grow', field('Comment must include (optional)', must)), field('Winners', count), btn('Draw', draw, { cls: 'pri' })), res);
}
