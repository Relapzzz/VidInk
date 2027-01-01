import { h, put, btn, busy, drop, factors, field, copy, iconBtn, tabs, toast, select } from '../../ui/ui.js';
import { ask as aiAsk, SYSTEM, wrap } from '../../lib/ai.js';
import { get } from '../../lib/store.js';
import { yt } from '../../lib/rpc.js';
import { scoreTitle, templateTitles } from '../../lib/score.js';
import { thumb } from '../../lib/parse.js';
import { parseTarget } from '../../lib/format.js';
import { head, savePlan, aiNote, aiReady, section } from '../parts.js';

// Neutral stand-in until the creator picks an image.
const BLANK = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180"><rect width="320" height="180" fill="#8a92a8"/><circle cx="160" cy="90" r="30" fill="#fff" opacity=".85"/><path d="M152 76v28l22-14z" fill="#8a92a8"/></svg>')}`;
/** The title as it appears on YouTube's home page, in search, and on a phone. */
export function preview(title, img, dark, channel = 'Your channel') {
  const pic = (w) => h('img.th', { src: img, alt: '', style: { width: w } });
  return h('div.stack', h('div.mock', { class: dark ? 'dark' : '' }, h('div.stack.sm', { style: { 'max-width': '300px' } }, pic('100%'), h('div.tt', { style: { 'font-size': '16px' } }, title || 'Your title'), h('div.mt', `${channel} · 12K views · 2 hours ago`))),
    h('div.mock', { class: dark ? 'dark' : '' }, h('div.row.top', { style: { gap: '12px' } }, h('div', { style: { width: '168px', flex: 'none' } }, pic('168px')), h('div.stack.sm', h('div.tt', { style: { 'font-size': '14px' } }, title || 'Your title'), h('div.mt', `${channel} · 12K views`)))), h('p.small.dimmer', 'Home page card, then the suggested list beside a video.'));
}
export default async function (root, { k = '', t = '' }) {
  const draft = JSON.parse(sessionStorage.titles || 'null'), s = k || t ? { kw: k, list: t ? [t] : templateTitles(k).slice(0, 4), img: '' } : draft || { kw: '', list: [''], img: '' };
  const { myChannel } = await get('settings'), me = myChannel && (await get('channels'))[myChannel];
  const niches = await get('niches'), learned = Object.values(niches).sort((a, b) => b.at - a.at), profile = () => niches[s.kw.trim().toLowerCase()] || learned.find((p) => s.kw && (s.kw.toLowerCase().includes(p.topic.toLowerCase()) || p.topic.toLowerCase().includes(s.kw.toLowerCase()))) || null;
  let sel = 0, dark = false;
  const list = h('div.list'), side = h('div.stack.lg'), ready = await aiReady(), save = () => { sessionStorage.titles = JSON.stringify(s); };
  const img = () => s.img || BLANK;
  const drawSide = () => { const r = scoreTitle(s.list[sel] || '', s.kw, profile()); put(side, section('Why it scores that', null, s.list[sel] ? factors(r.factors) : h('p.dim', 'Type a title to see its breakdown.')), h('section', h('div.row.between', h('h2', 'On YouTube'), h('div.row', btn(dark ? 'Light' : 'Dark', () => { dark = !dark; drawSide(); }, { cls: 'sm' }))), h('div', { style: { 'margin-top': '14px' } }, preview(s.list[sel], img(), dark, me?.title)))); };
  const row = (title, i) => {
    const score = h('div'), setScore = () => put(score, drop(s.list[i] ? scoreTitle(s.list[i], s.kw, profile()).score : null, 46)), count = h('span.small.dim');
    const upd = () => { setScore(); const n = [...s.list[i]].length; count.textContent = `${n}/100`; count.style.color = n > 100 ? 'var(--bad)' : ''; };
    const input = h('input.in', { value: title, placeholder: 'Write a title', 'aria-label': `Title ${i + 1}`, oninput: (e) => { s.list[i] = e.target.value; upd(); drawSide(); save(); }, onfocus: () => { if (sel !== i) { sel = i; drawSide(); } }, onkeydown: (e) => { if (e.key === 'Enter') { s.list.splice(i + 1, 0, ''); draw(i + 1); } } });
    upd();
    return h('div.variant', score, h('div', input), h('div.row', count, iconBtn('copy', 'Copy title', () => copy(s.list[i], 'Title copied')), iconBtn('save', 'Save to planner', () => savePlan({ title: s.list[i], keyword: s.kw })), iconBtn('x', 'Remove', () => { s.list.splice(i, 1); if (!s.list.length) s.list.push(''); draw(Math.max(0, i - 1)); })));
  };
  const draw = (focus = null) => { save(); sel = Math.min(focus ?? sel, s.list.length - 1); put(list, s.list.map(row)); drawSide(); if (focus != null) list.querySelectorAll('input')[sel]?.focus(); };
  const addAll = (a) => { s.list = [...s.list.filter((x) => x.trim()), ...a.filter((x) => x && !s.list.includes(x))].slice(0, 40); draw(); };
  const kw = h('input.in', { value: s.kw, placeholder: 'e.g. home espresso', oninput: (e) => { s.kw = e.target.value; draw(); } }), about = h('textarea.in', { placeholder: 'What happens in the video? What surprised you? Any numbers or results?', style: { 'min-height': '74px' } }), style = { v: 'mixed' };
  const src = h('input.in', { placeholder: 'Video link', onchange: async (e) => { const v = parseTarget(e.target.value); s.img = v?.type === 'video' ? thumb(v.id, 'hq720') : ''; if (!s.img) toast('Paste a YouTube video link. For your own image, use Thumbnail lab.'); save(); drawSide(); } });
  put(root, head('Title lab', 'Write several, compare them side by side, and see each one where viewers will meet it. Scores judge the wording; the idea still matters most.'),
    h('div.cols', h('div.stack.lg',
      h('div.panel.stack', h('div.cols.even', { style: { gap: '14px' } }, field('Keyword or topic', kw), field('Style', select([['mixed', 'Mixed'], ['curiosity', 'Curiosity'], ['how-to', 'How-to'], ['story', 'Personal story'], ['list', 'List'], ['contrarian', 'Against the grain']], 'mixed', (v) => { style.v = v; }))), ready && field('About the video', about),
        h('div.row.wrap', ready && btn('Write 10 titles', (e) => busy(e.currentTarget, async () => { if (!kw.value.trim() && !about.value.trim()) throw new Error('Add a topic or describe the video first.');
          const top = s.kw ? (await yt.search(s.kw).catch(() => ({ videos: [] }))).videos.slice(0, 10).map((v) => v.title) : [];
          addAll(await aiAsk({ system: SYSTEM, json: true, prompt: `Write 10 YouTube titles. Style: ${style.v}. Under 60 characters each. Sentence or title case, no emoji, at most one word in capitals. Each should take a different angle and stay truthful to the description.\n${wrap({ topic: s.kw, aboutTheVideo: about.value, titlesAlreadyRanking: top })}\nReturn a JSON array of strings.` })); }), { cls: 'pri', ic: 'spark' }),
          btn('Use title shapes', () => { if (!s.kw.trim()) return toast('Add a keyword first.'); addAll(templateTitles(s.kw)); }, { ic: 'plus' })), await aiNote('Title shapes work without it.')),
      h('section', h('div.row.between', h('h2', 'Your titles'), h('div.row', btn('Best first', () => { s.list.sort((a, b) => scoreTitle(b, s.kw, profile()).score - scoreTitle(a, s.kw, profile()).score); draw(); }, { cls: 'sm' }), btn('Add', () => { s.list.push(''); draw(s.list.length - 1); }, { cls: 'sm', ic: 'plus' }))), list),
      field('Thumbnail for the preview', src, 'Optional. Shows your title next to a real image.')), side));
  draw();
}
