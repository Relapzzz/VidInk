import { h, put, icon, applyTheme, msg, iconBtn } from '../ui/ui.js';
import { get, onChange } from '../lib/store.js';
import { parseTarget } from '../lib/format.js';
import { yt } from '../lib/rpc.js';
import { go } from './parts.js';

const NAV = [
  ['Channel', [['overview', 'Overview', 'home'], ['grow', 'Growth tips', 'grow'], ['monetize', 'Monetization', 'money'], ['audit', 'Audit', 'audit'], ['analytics', 'Analytics', 'chart']]],
  ['Research', [['trends', 'Trending', 'trend'], ['keywords', 'Keywords', 'search'], ['outliers', 'Outliers', 'flame'], ['ideas', 'Ideas', 'bulb'], ['competitors', 'Competitors', 'users'], ['video', 'Video inspector', 'video'], ['comments', 'Comments', 'chat']]],
  ['Create', [['titles', 'Title lab', 'title'], ['thumbs', 'Thumbnail lab', 'image'], ['describe', 'Description & tags', 'text'], ['script', 'Script', 'script'], ['check', 'Pre-publish check', 'check'], ['coach', 'Coach', 'spark']]],
  ['Track', [['ranks', 'Rank tracker', 'rank'], ['planner', 'Planner', 'plan'], ['saved', 'Saved', 'save']]],
  ['More', [['earnings', 'Earnings calculator', 'money'], ['settings', 'Settings', 'gear']]],
];
const PAGES = new Map(NAV.flatMap(([, a]) => a.map(([id, label]) => [id, label])).concat([['welcome', 'Welcome']]));
const main = document.getElementById('main');

const logo = h('svg', { viewBox: '4 0 24 32', 'aria-hidden': 'true' }, h('path', { d: 'M16 1.5C16 1.5 5 13 5 20a11 11 0 0 0 22 0C27 13 16 1.5 16 1.5Z', fill: 'var(--blue)' }), h('path', { d: 'M13 15.2v9.6a.8.8 0 0 0 1.2.7l7.6-4.8a.8.8 0 0 0 0-1.4l-7.6-4.8a.8.8 0 0 0-1.2.7Z', fill: 'var(--bg)' }));
put(document.getElementById('nav'), h('a.brand', { href: '#overview' }, logo, 'VidInk'), NAV.map(([g, items]) => [h('h2', g), items.map(([id, label, ic]) => h('a.item', { href: `#${id}`, data: { id } }, icon(ic), label))]));

/* one search box that understands keywords, video links and channels */
const input = h('input.in', { type: 'search', id: 'omni', placeholder: 'Keyword, video link, or @channel', 'aria-label': 'Search a keyword, or paste a video or channel', autocomplete: 'off', role: 'combobox', 'aria-expanded': 'false', 'aria-controls': 'omni-list' });
const list = h('div.drop-list', { id: 'omni-list', hidden: true });
const close = () => { list.hidden = true; input.setAttribute('aria-expanded', 'false'); };
const submit = (q) => {
  close();
  const t = parseTarget(q);
  if (!t) return;
  input.value = ''; input.blur();
  if (t.type === 'video') go('video', { id: t.id });
  else if (t.type === 'channel') go('audit', { c: t.id || t.handle });
  else go('keywords', { q: t.q });
};
let timer, at = -1;
input.addEventListener('input', () => {
  clearTimeout(timer); at = -1;
  const q = input.value.trim();
  if (q.length < 2 || parseTarget(q).type !== 'query') return close();
  timer = setTimeout(async () => {
    const s = await yt.suggest(q).catch(() => []);
    if (input.value.trim() !== q || !s.length || document.activeElement !== input) return;
    put(list, s.slice(0, 8).map((x) => h('button', { type: 'button', tabindex: -1, onmousedown: (e) => { e.preventDefault(); submit(x); } }, x)));
    list.hidden = false; input.setAttribute('aria-expanded', 'true');
  }, 180);
});
input.addEventListener('blur', close);
input.addEventListener('keydown', (e) => {
  const b = [...list.children];
  if (e.key === 'Enter') submit(at >= 0 && !list.hidden ? b[at].textContent : input.value);
  else if (e.key === 'Escape') close();
  else if (/Arrow(Down|Up)/.test(e.key) && !list.hidden) { e.preventDefault(); at = (at + (e.key === 'ArrowDown' ? 1 : b.length - 1) + (at < 0 && e.key === 'ArrowUp' ? 1 : 0)) % b.length; b.forEach((x, i) => x.classList.toggle('on', i === at)); }
});
addEventListener('keydown', (e) => { if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) { e.preventDefault(); input.focus(); } });
const menu = iconBtn('menu', 'Menu', () => document.body.classList.toggle('nav')); menu.id = 'menu';
put(document.getElementById('top'), menu, h('div.omni', icon('search'), input, h('kbd', { 'aria-hidden': 'true' }, '/'), list));
document.getElementById('col').addEventListener('click', (e) => { if (!menu.contains(e.target)) document.body.classList.remove('nav'); });

/* router: #page?key=value */
let cleanup, turn = 0;
async function route() {
  const [id, qs] = (location.hash.slice(1) || 'overview').split('?');
  if (id === 'main') return;
  const page = PAGES.has(id) ? id : 'overview', mine = ++turn;
  document.title = `${PAGES.get(page)} · VidInk`;
  document.body.classList.remove('nav');
  for (const a of document.querySelectorAll('#nav a.item')) a.dataset.id === page ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
  cleanup?.(); cleanup = null;
  const root = h('div');
  put(main, root); document.getElementById('col').scrollTop = 0;
  try {
    const mod = await import(`./pages/${page}.js`);
    if (mine !== turn) return;
    const done = await mod.default(root, Object.fromEntries(new URLSearchParams(qs)));
    if (mine === turn) cleanup = typeof done === 'function' ? done : null; else if (typeof done === 'function') done();
  } catch (e) { console.error(e); put(root, msg('bad', h('span', `This page couldn't open: ${e.message}`))); }
}
const theme = async () => applyTheme(document.documentElement, (await get('settings')).theme);
await theme();
onChange('settings', theme);
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', theme);
addEventListener('hashchange', route);
route();
