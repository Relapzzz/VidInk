import { h, put, btn, drop, factors, tabs, tagChip, copy, toast, busy, iconBtn, load, skeleton, select, field } from '../ui/ui.js';
import { mount, brand, openApp } from './host.js';
import { yt, ai } from '../lib/rpc.js';
import { SYSTEM, wrap } from '../lib/ai.js';
import { get, onChange } from '../lib/store.js';
import { scoreSEO, scoreTitle, tagPool, focusKeyword, templateTitles } from '../lib/score.js';
import { uniq } from '../lib/format.js';

const q = (s) => [...document.querySelectorAll(s)].find((e) => e.getClientRects().length);
/* Studio's own fields. Kept together because these are the parts that break if Studio changes. */
export const SEL = {
  title: '#title-textarea #textbox, ytcp-video-title #textbox', desc: '#description-textarea #textbox, ytcp-video-description #textbox',
  chips: '#tags-container ytcp-chip #chip-text, #tags-container ytcp-chip .chip-text', tagInput: '#tags-container input#text-input, #tags-container input', more: '#toggle-button',
  reply: 'ytcp-commentbox textarea, ytcp-comment-textbox textarea, #contenteditable-root, ytcp-commentbox [contenteditable="true"]',
};
const txt = (el) => (el ? el.innerText.replace(/\u200b/g, '').replace(/\n$/, '') : '');
export const readForm = () => ({ title: txt(q(SEL.title)).trim(), description: txt(q(SEL.desc)), tags: [...document.querySelectorAll(SEL.chips)].map((c) => c.textContent.trim()).filter(Boolean) });
/** Type into Studio's fields the way a person would, so its own save button notices. */
export function setText(el, value, append = false) {
  if (!el) return false;
  el.focus();
  if ('value' in el) {
    const set = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value').set;
    set.call(el, append ? el.value + value : value); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  }
  const r = document.createRange(), s = getSelection(); r.selectNodeContents(el); if (append) r.collapse(false); s.removeAllRanges(); s.addRange(r);
  return document.execCommand('insertText', false, value);
}
function addTags(list) {
  const el = q(SEL.tagInput);
  if (!el) { copy(list.join(', '), 'Tags copied. Open "Show more" in Studio to paste them in.'); return; }
  setText(el, `${list.join(',')},`);
  el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', keyCode: 13, which: 13, bubbles: true }));
  toast(list.length > 1 ? `${list.length} tags added` : `Added "${list[0]}"`);
}
let lastReply = null;
document.addEventListener('focusin', (e) => { const el = e.composedPath()[0]; if (el?.matches?.(SEL.reply)) lastReply = el; }, true);

let settings = await get('settings'), drawer = null, kw = '', view = null, last = '', body = null;
onChange('settings', (s) => { settings = s; });
const launch = mount('launch', (el) => document.body.append(el));
launch.body.append(btn('VidInk', () => toggle(), { cls: 'pri', ic: 'spark' }));
const editing = () => !!q(SEL.title), onComments = () => /\/comments/.test(location.pathname);

const VIEWS = {
  check: () => { const f = readForm(); if (!f.title && !f.description) return h('p.dim', 'Open a video\'s details to check it here.'); const r = scoreSEO(f, kw || undefined), t = r.titleScore;
    const key = h('input.in', { value: kw, placeholder: r.keyword || 'Focus keyword', 'aria-label': 'Focus keyword', onchange: (e) => { kw = e.target.value.trim(); render(); } });
    return h('div.stack', { style: { gap: '18px' } }, h('div.sum', drop(r.score, 72), h('div.stack.sm', h('p', `Title scores ${t.score}`), key)), factors(r.factors), h('h3', 'Title, in detail'), factors(t.factors)); },
  titles: () => { const f = readForm(), out = h('div.lines'), list = (a) => put(out, a.map((t) => h('div', h('span', { style: { flex: 1 } }, t), h('span.tag', scoreTitle(t, kw).score), h('button', { type: 'button', onclick: () => (setText(q(SEL.title), t) ? toast('Title replaced. Undo with Ctrl+Z.') : copy(t)) }, 'Use'))));
    list(templateTitles(kw || focusKeyword(f) || 'This')); return h('div.stack', h('p.small.dim', 'Tuned to your focus keyword. Nothing is saved until you press Save in Studio.'), h('div.row.wrap', btn('Write with AI', (e) => busy(e.currentTarget, async () => list(await ai.ask({ system: SYSTEM, json: true, prompt: `Write 8 alternative YouTube titles under 60 characters, each from a different angle, truthful to the description.\n${wrap({ currentTitle: f.title, description: f.description.slice(0, 2000), keyword: kw })}\nReturn a JSON array of strings.` }))), { ic: 'spark', cls: 'sm pri' }), btn('Open Title lab', () => openApp(`titles?${new URLSearchParams({ k: kw, t: f.title })}`), { cls: 'sm' })), out); },
  tags: () => { const f = readForm(), k = kw || focusKeyword(f), out = h('div'); load(out, async () => { if (!k) return h('p.dim', 'Add a title first.'); let missed = ''; const miss = (e) => { missed = e.message; return []; }; const [sg, res, sets] = await Promise.all([yt.suggest(k).catch(miss), yt.search(k).then((x) => x.videos, miss), get('tagSets')]); if (missed && !sg.length && !res.length) throw new Error(missed); const pool = tagPool(await yt.videos(res.slice(0, 10).map((v) => v.id))).filter(([, n]) => n > 1).map(([t]) => t), have = new Set(readForm().tags.map((t) => t.toLowerCase())), list = uniq([k, ...sg.slice(0, 10), ...pool]).filter((t) => !have.has(t.toLowerCase())).slice(0, 30);
      return h('div.stack', h('p.small.dim', `For "${k}". Click to add to this video.${missed ? ' Some ideas are missing because YouTube isn\'t answering every request right now.' : ''}`), h('div.chips', list.map((t) => tagChip(t, null, (e) => { addTags([t]); e.currentTarget.remove(); }))), h('div.row', btn('Copy all', () => copy(list.join(', '), 'Tags copied'), { ic: 'copy', cls: 'sm' })), sets.length > 0 && [h('h3', 'Your tag sets'), h('div.lines', sets.map((s) => h('div', h('span.clip', s.name), h('button', { type: 'button', onclick: () => addTags(s.tags) }, `Add ${s.tags.length}`))))]); }, skeleton(3, 28)); return out; },
  text: () => { const out = h('div'); load(out, async () => { const t = await get('templates'), f = readForm(), fill = (x) => x.replace(/\{title\}/g, f.title).replace(/\{keyword\}/g, kw || focusKeyword(f)).replace(/\{hashtag\}/g, (kw || focusKeyword(f)).replace(/\s+/g, '')).replace(/\{summary\}/g, '');
      return h('div.stack', btn('Write description with AI', (e) => busy(e.currentTarget, async () => { const d = await ai.ask({ system: SYSTEM, prompt: `Improve this YouTube description. Keep every link and timestamp exactly as given. Put the keyword in a natural first sentence. Return only the description.\n${wrap(readForm())}` }); await copy(d, 'New description copied. Paste it over the old one.'); }), { ic: 'spark', cls: 'sm pri' }), t.length ? h('div.lines', t.map((x) => h('div', h('span.clip', x.name), h('button', { type: 'button', onclick: () => (setText(q(SEL.desc), `\n\n${fill(x.text)}`, true) ? toast('Added to the end of your description') : copy(fill(x.text))) }, 'Add to end')))) : h('p.dim', 'Save a description template in VidInk and it will appear here.'), btn('Manage templates', () => openApp('saved?k=templates'), { cls: 'sm' })); }, skeleton(2)); return out; },
  replies: () => { const out = h('div'); load(out, async () => { const r = await get('replies'); return h('div.stack', h('p.small.dim', 'Click into a reply box first, then choose a reply.'), r.length ? h('div.lines', r.map((x) => h('div', h('span', { style: { flex: 1 } }, h('b', x.name), h('div.dim.clip2', x.text)), h('button', { type: 'button', onclick: () => (lastReply?.isConnected && setText(lastReply, x.text) ? null : copy(x.text, 'Copied. Click into a reply box to insert directly next time.')) }, 'Use')))) : h('p.dim', 'No saved replies yet.'), btn('Manage replies', () => openApp('saved?k=replies'), { cls: 'sm' })); }, skeleton(2)); return out; },
};
function render() { if (drawer && VIEWS[view]) put(body, VIEWS[view]()); last = JSON.stringify(readForm()); }
function toggle() {
  if (drawer) { drawer.destroy(); drawer = null; return; }
  view = onComments() && !editing() ? 'replies' : 'check';
  drawer = mount('studio', (el) => document.body.append(el)); body = h('div.body');
  drawer.body.append(brand(iconBtn('x', 'Close', toggle)), tabs([['check', 'Check'], ['titles', 'Titles'], ['tags', 'Tags'], ['text', 'Description'], ['replies', 'Replies']], (v) => { view = v; render(); }, view), body);
  render();
}
// Keep the checklist in step with what's being typed, without stealing focus from our own inputs.
setInterval(() => {
  if (!chrome.runtime?.id) return;
  launch.el.style.display = settings.studioPanel && !drawer && (editing() || onComments()) ? '' : 'none';
  if (drawer && view === 'check' && JSON.stringify(readForm()) !== last && !drawer.el.shadowRoot.activeElement?.matches('input')) render();
}, 700);
