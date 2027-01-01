import { h, put, btn, busy, drop, factors, field, iconBtn, toast, load, msg } from '../../ui/ui.js';
import { ask as aiAsk, SYSTEM } from '../../lib/ai.js';
import { yt } from '../../lib/rpc.js';
import { parseTarget } from '../../lib/format.js';
import { thumb } from '../../lib/parse.js';
import { loadImage, measure, scoreThumb } from '../../lib/thumbs.js';
import { head, section, aiNote, aiReady, rich, ytLink } from '../parts.js';
import { preview } from './titles.js';

const fromVideo = async (id) => { const big = await yt.image(thumb(id, 'maxresdefault')).catch(() => null); return big || yt.image(thumb(id, 'hq720')).catch(() => yt.image(thumb(id, 'mqdefault'))); };
const shrink = (img) => { const c = h('canvas', { width: 1024, height: Math.round((1024 * img.height) / img.width) }); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', 0.85); };

export default async function (root, { v, k = '' }) {
  const items = [], out = h('div.stack.lg'), ready = await aiReady(), note = await aiNote();
  let sel = 0, rivals = [], kw = k, dark = true;
  const add = async (src, name) => { const img = await loadImage(src); if (items.length >= 4) return toast('Four at a time. Remove one first.'); items.push({ src, name, img, m: measure(img) }); sel = items.length - 1; draw(); };
  const files = (l) => [...l].filter((f) => f.type.startsWith('image/')).forEach((f) => { const r = new FileReader(); r.onload = () => add(r.result, f.name).catch((e) => toast(e.message)); r.readAsDataURL(f); });
  const pick = h('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true, onchange: (e) => { files(e.target.files); e.target.value = ''; } });
  const zone = h('div.dropzone', { ondragover: (e) => { e.preventDefault(); zone.classList.add('over'); }, ondragleave: () => zone.classList.remove('over'), ondrop: (e) => { e.preventDefault(); zone.classList.remove('over'); files(e.dataTransfer.files); } }, h('b', 'Drop up to four versions here'), h('span', 'You can also paste an image. Nothing is uploaded.'), h('div.row.wrap', btn('Choose images', () => pick.click(), { cls: 'pri' })), pick);
  const onpaste = (e) => { if (e.clipboardData?.files.length) files(e.clipboardData.files); };
  addEventListener('paste', onpaste);
  const link = h('input.in', { placeholder: 'https://www.youtube.com/watch?v=…' }), search = h('input.in', { value: kw, placeholder: 'e.g. home espresso setup' });
  const load1 = h('button.btn', { type: 'submit' }, 'Load'), load2 = h('button.btn', { type: 'submit' }, 'Compare');
  const neighbours = async () => { kw = search.value.trim(); if (!kw) return; const vids = (await yt.search(kw)).videos.slice(0, 8); rivals = (await Promise.allSettled(vids.map(async (x) => { const src = await yt.image(thumb(x.id, 'mqdefault')); return { src, title: x.title, channel: x.channel, m: measure(await loadImage(src)) }; }))).filter((r) => r.status === 'fulfilled').map((r) => r.value); draw(); };
  function draw() {
    if (!items.length) return put(out, rivals.length ? shelf() : null);
    const it = items[sel], scored = items.map((x) => scoreThumb(x.m, rivals.map((r) => r.m))), r = scored[sel], best = scored.indexOf(scored.reduce((a, b) => (b.score > a.score ? b : a))), aiOut = h('div');
    put(out, items.length > 1 && h('p.finding', h('span.mark', `Version ${best + 1}`), ` measures strongest, by ${scored[best].score - Math.max(...scored.filter((_, i) => i !== best).map((x) => x.score))} points.`),
      h('div.shelf', items.map((x, i) => h('figure', { class: i === sel ? 'mine' : '' }, h('button', { type: 'button', style: { border: 0, padding: 0, background: 'none', cursor: 'pointer' }, 'aria-label': `Show version ${i + 1}`, 'aria-pressed': String(i === sel), onclick: () => { sel = i; draw(); } }, h('img', { src: x.src, alt: `Version ${i + 1}` })), h('figcaption.row.between', h('span.clip', `${i + 1}. ${x.name}`), h('span.row', h('b', scored[i].score), iconBtn('x', `Remove version ${i + 1}`, () => { items.splice(i, 1); sel = 0; draw(); })))))),
      h('div.cols.even', h('section', h('div.row', { style: { gap: '18px', 'margin-bottom': '18px' } }, drop(r.score, 92), h('div', h('h2', `Version ${sel + 1}`), h('p.small.dim', 'Measured from the pixels. It can\'t judge faces, expressions or the idea.'))), factors(r.factors)),
        h('div.stack.lg', h('section', h('div.row.between', h('h2', 'At real sizes'), btn(dark ? 'Light' : 'Dark', () => { dark = !dark; draw(); }, { cls: 'sm' })), h('div', { style: { 'margin-top': '14px' } }, preview('Your title goes here, up to two lines', it.src, dark))),
          section('Main colours', null, h('div.row', it.m.palette.map((c) => h('div.stack.sm.small', { style: { flex: c.share + 0.08 } }, h('i', { style: { height: '40px', 'border-radius': '6px', background: `rgb(${c.rgb})` } }), h('span.dim', `#${c.rgb.map((x) => x.toString(16).padStart(2, '0')).join('')}`))))),
          h('div.panel.stack', h('h2', 'A second opinion'), ready ? btn('Ask AI to critique it', (e) => busy(e.currentTarget, async () => put(aiOut, rich(await aiAsk({ system: SYSTEM, image: shrink(it.img), prompt: `Critique this YouTube thumbnail${kw ? ` for a video about "${kw}"` : ''}. In under 150 words: what a viewer sees in the first half second, the one thing hurting it most, and three concrete changes in order of impact. Comment on any text: how many words, and whether it repeats what a title would say.` })))), { ic: 'spark' }) : note, aiOut))),
      rivals.length > 0 && shelf());
  }
  const shelf = () => section(`In search for "${kw}"`, 'Squint. Which one do you look at first?', h('div.shelf', [...(items.length ? [{ ...items[sel], mine: true, title: 'Yours', channel: '' }] : []), ...rivals].sort((a, b) => !!b.mine - !!a.mine).reduce((a, x) => (x.mine ? [x] : [...a, x]), []).map((x) => h('figure', { class: x.mine ? 'mine' : '' }, h('img', { src: x.src, alt: '' }), h('figcaption', h('div.clip', x.title), h('span.dim', x.channel))))));
  put(root, head('Thumbnail lab', 'Test versions against each other, and against the videos they have to beat.'), h('div.cols', { style: { 'margin-bottom': '32px' } }, zone, h('div.stack',
    h('form.stack.sm', { onsubmit: (e) => { e.preventDefault(); const t = parseTarget(link.value); if (t?.type !== 'video') return toast('Paste a YouTube video link.'); busy(load1, async () => add(await fromVideo(t.id), 'From YouTube')); } }, field('Or load one from a video', link), h('div', load1)),
    h('form.stack.sm', { onsubmit: (e) => { e.preventDefault(); busy(load2, neighbours); } }, field('Place it in search for', search), h('div', load2)))), out);
  if (v) { link.value = ytLink(v); load(out, async () => { await add(await fromVideo(v), 'From YouTube'); return [...out.childNodes].length ? [] : null; }).then(draw); }
  if (kw) neighbours().catch((e) => toast(e.message));
  return () => removeEventListener('paste', onpaste);
}
