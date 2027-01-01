// Mounts VidInk UI inside a Shadow DOM so YouTube's styles and ours stay apart.
import { h, setToastRoot, icon, drop } from '../ui/ui.js';
import { openApp } from '../lib/rpc.js';

const url = (p) => chrome.runtime.getURL(p);
let fonts = false;
function loadFonts() {
  if (fonts) return; fonts = true;
  for (const [f, r] of [['latin', 'U+0000-00FF,U+2000-206F,U+20AC,U+2122'], ['latin-ext', 'U+0100-02BA,U+1E00-1E9F']]) { const face = new FontFace('VidInk', `url(${url(`fonts/schibsted-grotesk-${f}-wght-normal.woff2`)}) format("woff2")`, { weight: '400 900', unicodeRange: r, display: 'swap' }); document.fonts.add(face); face.load().catch(() => {}); }
}
export function mount(kind, place) {
  loadFonts();
  const el = document.createElement('div');
  el.className = 'vidink-host'; el.dataset.kind = kind; el.style.visibility = 'hidden';
  const root = el.attachShadow({ mode: 'open' }), body = h('div.vi', { class: kind });
  const sheets = ['ui/base.css', 'content/content.css'].map((s) => h('link', { rel: 'stylesheet', href: url(s) }));
  Promise.all(sheets.map((s) => new Promise((r) => { s.onload = s.onerror = r; }))).then(() => { el.style.visibility = ''; });
  root.append(...sheets, body);
  const theme = () => { el.dataset.theme = document.documentElement.hasAttribute('dark') ? 'dark' : 'light'; };
  theme();
  const mo = new MutationObserver(theme); mo.observe(document.documentElement, { attributes: true, attributeFilter: ['dark'] });
  // YouTube's keyboard shortcuts would otherwise fire while typing in our fields.
  for (const t of ['keydown', 'keyup', 'keypress']) el.addEventListener(t, (e) => e.stopPropagation());
  place(el); setToastRoot(root);
  return { el, body, destroy: () => { mo.disconnect(); el.remove(); } };
}
export const brand = (...right) => h('div.row.between.brandrow', h('button.brand', { type: 'button', onclick: () => openApp(''), title: 'Open the VidInk dashboard' }, h('svg', { viewBox: '4 0 24 32', width: 15, height: 20, 'aria-hidden': 'true' }, h('path', { d: 'M16 1.5C16 1.5 5 13 5 20a11 11 0 0 0 22 0C27 13 16 1.5 16 1.5Z', fill: 'var(--blue)' }), h('path', { d: 'M13 15.2v9.6a.8.8 0 0 0 1.2.7l7.6-4.8a.8.8 0 0 0 0-1.4l-7.6-4.8a.8.8 0 0 0-1.2.7Z', fill: 'var(--bg)' })), 'VidInk'), h('div.row', { style: { gap: '4px' } }, right));
export async function until(fn, ms = 10000) { const end = Date.now() + ms; for (;;) { const r = fn(); if (r) return r; if (Date.now() > end) return null; await new Promise((z) => setTimeout(z, 150)); } }
export { openApp, drop, icon };
