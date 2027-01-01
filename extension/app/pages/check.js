import { h, put, btn, busy, field, check, toast, drop, factors, icon } from '../../ui/ui.js';
import { get } from '../../lib/store.js';
import { live } from '../../lib/rpc.js';
import { scoreTitle, scoreSEO, gradeWord } from '../../lib/score.js';
import { overlap } from '../../lib/words.js';
import { lengthBands } from '../../lib/score.js';
import { median, compact, clamp, mult } from '../../lib/format.js';
import { loadImage, measure, scoreThumb } from '../../lib/thumbs.js';
import { ask as aiAsk, SYSTEM, wrap } from '../../lib/ai.js';
import { yt } from '../../lib/rpc.js';
import { head, section, aiNote, aiReady, rich, savePlan, href } from '../parts.js';

const STAY = [['early', "The title's promise shows up in the first 15 seconds"], ['noIntro', 'No greeting, logo or recap before it gets going'], ['turn', 'Something changes at least every minute: a new point, place, example or visual'], ['cut', "I watched it once and cut anything that didn't help"]];
const ENJOY = [['deliver', 'The video fully delivers what the title and thumbnail promise'], ['next', 'It ends by pointing to one specific next video'], ['ask', 'There is one question viewers would want to answer'], ['captions', 'Captions are checked, or the speech is clear enough for automatic ones']];
const share = (list, done) => (list.filter(([k]) => done[k]).length / list.length) * 100;

export default async function (root, { t = '', k = '' }) {
  const s = { title: '', topic: '', desc: '', tags: '', min: '', hook: '', done: {}, ...JSON.parse(sessionStorage.check || '{}'), ...(t && { title: t }), ...(k && { topic: k }) };
  const { myChannel } = await get('settings'), ready = await aiReady(), out = h('div.stack.lg'), ai = h('div'), ch = myChannel ? await yt.channel(myChannel).catch(() => null) : null;
  let img = null, profile = (await get('niches'))[s.topic.toLowerCase()] || null;
  const inp = (key, tag = 'input.in', p = {}) => { const e = h(tag, { ...p, oninput: () => { s[key] = e.value; if (key === 'topic') refreshProfile(); draw(); } }); e.value = s[key]; return e; };
  const refreshProfile = async () => { profile = (await get('niches'))[s.topic.trim().toLowerCase()] || null; draw(); };
  const pick = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: (e) => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; const r = new FileReader(); r.onload = async () => { try { const i = await loadImage(r.result); img = { src: r.result, i, m: measure(i) }; draw(); } catch (x) { toast(x.message); } }; r.readAsDataURL(f); } });
  const boxes = (list) => h('div.stack', list.map(([id, label]) => check(label, !!s.done[id], (v) => { s.done[id] = v; draw(); })));

  function judge() {
    const title = scoreTitle(s.title, s.topic, profile), thumb = img && scoreThumb(img.m), choose = thumb ? title.score * 0.5 + thumb.score * 0.5 : title.score;
    const own = ch ? lengthBands(ch.videos.filter((v) => !v.live && v.seconds)).filter((b) => b.n >= 3).sort((a, b) => b.views - a.views)[0]?.label : null, mins = parseFloat(s.min), fits = (label) => { const n = label.match(/\d+/g)?.map(Number) || []; return /^Under/.test(label) ? mins < n[0] : /^Over/.test(label) ? mins >= n[0] : mins >= n[0] && mins < n[1]; };
    const lengthNote = mins > 0 ? (profile?.best ? (fits(profile.best) ? `${mins} minutes suits this topic: ${profile.best.toLowerCase()} is doing best right now.` : `In this topic, ${profile.best.toLowerCase()} is doing best right now. Yours runs ${mins}.`) : own ? (fits(own) ? `${mins} minutes matches your strongest length.` : `Your own videos do best at ${own.toLowerCase()}. Yours runs ${mins}.`) : null) : null;
    const hook = s.hook.trim() && s.title.trim() ? clamp(40 + overlap(s.title, s.hook) * 60) : null;
    const stay = hook == null ? share(STAY, s.done) : share(STAY, s.done) * 0.75 + hook * 0.25, enjoy = share(ENJOY, s.done), seo = scoreSEO({ title: s.title, description: s.desc, tags: s.tags.split(',').map((x) => x.trim()).filter(Boolean), seconds: mins * 60 || null }, s.topic || undefined);
    const fixes = [
      ...title.factors.filter((f) => f.score < 60).map((f) => ({ w: f.weight * (100 - f.score) * 1.1, sig: 'Choose it', text: f.note })), ...(thumb?.factors || []).filter((f) => f.score < 60).map((f) => ({ w: f.weight * (100 - f.score), sig: 'Choose it', text: f.note })), !img && { w: 1500, sig: 'Choose it', text: 'Add your thumbnail. It does as much work as the title.' },
      ...STAY.filter(([id]) => !s.done[id]).map(([, x], i) => ({ w: 1900 - i * 200, sig: 'Keep watching', text: x })), hook != null && hook < 65 && { w: 1400, sig: 'Keep watching', text: "Your opening doesn't mention what the title promises. Viewers decide in seconds whether they're in the right place." },
      ...ENJOY.filter(([id]) => !s.done[id]).map(([, x], i) => ({ w: 1600 - i * 300, sig: 'Enjoy it', text: x })), ...seo.factors.filter((f) => f.fix && !/Title|title/.test(f.name)).map((f) => ({ w: f.weight * (100 - f.score) * 0.6, sig: 'Find it', text: f.fix })),
    ].filter(Boolean).sort((a, b) => b.w - a.w).slice(0, 5);
    return { title, thumb, seo, lengthNote, fixes, parts: [['Will people choose it?', choose, 'Title and thumbnail'], ['Will they keep watching?', stay, 'Opening and pace'], ['Will they enjoy it?', enjoy, 'Delivery and what comes next'], ['Can search find it?', seo.score, 'Description, tags, chapters']], score: Math.round(choose * 0.4 + stay * 0.3 + enjoy * 0.2 + seo.score * 0.1) };
  }
  function draw() {
    sessionStorage.check = JSON.stringify(s);
    if (!s.title.trim()) return put(out, h('p.dim', 'Add a title to see where the video stands.'));
    const r = judge();
    put(out, h('div.hero', drop(r.score, 104), h('div.stack.sm', h('p.finding', r.score >= 80 ? h('span.mark', 'Ready to publish') : r.score >= 60 ? ['Close. ', h('span.mark', 'Fix the first item'), ' and it\'s ready.'] : ['Not yet. ', 'The weak spot is ', h('span.mark', { 'Will people choose it?': 'getting people to choose it', 'Will they keep watching?': 'keeping people watching', 'Will they enjoy it?': 'leaving people satisfied' }[r.parts.slice(0, 3).sort((a, b) => a[1] - b[1])[0][0]]), '.']), h('p.small.dim', 'A preparation score, not a view forecast. Only viewers decide that.'))),
      h('div.signals', r.parts.map(([n, v, sub]) => h('div.stack.sm', h('div.row.between', h('b', n), h('span.num.dim', Math.round(v))), h('div.meter', h('i', { style: { width: `${v}%` } })), h('span.small.dim', sub)))),
      r.fixes.length > 0 && section('Fix these first', null, h('ol.list', r.fixes.map((f) => h('li.row.top', h('span.tag', f.sig), h('span', f.text))))),
      section('This topic right now', null, profile ? h('p.small', `Checked against ${profile.n} new videos on "${profile.topic}". ${profile.smallWins >= 2 ? `${profile.smallWins} channels under 10,000 subscribers at least doubled their usual views, so it can be done.` : ''} ${r.lengthNote || ''}`) : h('div.stack.sm', h('p.small.dim', r.lengthNote || 'See what is working in this topic this week, and the title score will take it into account.'), h('div', btn('Check this topic', (e) => busy(e.currentTarget, async () => { if (!s.topic.trim()) throw new Error('Add a topic first.'); profile = (await live.niche(s.topic.trim(), ch ? ch.videos.slice(0, 30).map((v) => v.title).join('. ') : '')).profile; draw(); }), { ic: 'trend', cls: 'sm' })))),
      h('details.hidden-tips', h('summary', 'Title and thumbnail details', icon('chev')), h('div.stack.lg', { style: { padding: '8px 0 20px' } }, factors(r.title.factors), r.thumb && factors(r.thumb.factors))),
      h('div.row.wrap', btn('Save to planner', () => savePlan({ title: s.title, keyword: s.topic, stage: 'idea', notes: [s.hook && `Opening: ${s.hook}`, `Pre-publish score: ${r.score}`].filter(Boolean).join('\n') }), { ic: 'plus' }), h('a.btn', { href: href('titles', { t: s.title, k: s.topic }) }, 'Try other titles'), btn('Clear', () => { sessionStorage.removeItem('check'); location.hash = `check?n=${Date.now()}`; }, { cls: 'quiet' })));
  }
  const shrink = (i) => { const c = h('canvas', { width: 1024, height: Math.round((1024 * i.height) / i.width) }); c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', 0.85); };
  const review = (b) => busy(b, async () => {
    if (!s.title.trim()) throw new Error('Add a title first.');
    put(ai, rich(await aiAsk({ system: SYSTEM, ...(img && { image: shrink(img.i) }), prompt: `Review this video before it's published${img ? '. The image is its thumbnail' : ''}. Under 200 words. For each of these, give one specific change or say it's already strong: why a stranger would choose it, whether the opening keeps them, what would leave them satisfied. Then give one better title.\n${wrap({ title: s.title, topic: s.topic, opening: s.hook, minutes: s.min, description: s.desc.slice(0, 1500), workingInThisTopicNow: profile && { bestLength: profile.best, titleTraits: profile.traits.slice(0, 4) } })}` })));
  });
  put(root, head('Pre-publish check', "YouTube ranks a video by whether people choose it, keep watching and enjoy it. Check all three before you upload."),
    h('div.cols.even', h('div.stack.lg',
      h('div.stack', field('Title', inp('title', 'input.in', { placeholder: 'The title you plan to use' })), field('Topic', inp('topic', 'input.in', { placeholder: 'e.g. home espresso' })), h('div.row.wrap', { style: { gap: '14px', 'align-items': 'flex-end' } }, field('Length in minutes', inp('min', 'input.in', { type: 'number', min: 0, step: 0.5, style: { width: '120px' } })), btn('Add thumbnail', () => pick.click(), { ic: 'image' }), pick), field('First sentence you say', inp('hook', 'textarea.in', { style: { 'min-height': '60px' }, placeholder: 'Type your opening line' }))),
      section('Will they keep watching?', 'Tick what is true.', boxes(STAY)), section('Will they enjoy it?', null, boxes(ENJOY)),
      h('div.stack', field('Description', inp('desc', 'textarea.in', { style: { 'min-height': '90px' } })), field('Tags, separated by commas', inp('tags')))),
    h('div.stack.lg', out, h('div.panel.stack', h('div.row.between.wrap', h('div', h('h2', 'A second opinion'), h('p.small.dim', 'AI reads the title, opening and thumbnail together.')), ready && btn('Review it', (e) => review(e.currentTarget), { cls: 'pri', ic: 'spark' })), await aiNote(), ai))));
  draw();
}
