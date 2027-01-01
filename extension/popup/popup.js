import { h, put, btn, icon, stat, xTag, applyTheme, skeleton, iconBtn } from '../ui/ui.js';
import { get } from '../lib/store.js';
import { yt, openApp } from '../lib/rpc.js';
import { compact, rate, parseTarget, ago } from '../lib/format.js';
import { outlier } from '../lib/score.js';
import { thumb } from '../lib/parse.js';

const s = await get('settings'), app = document.getElementById('app'), open = async (x) => { await openApp(x); close(); };
applyTheme(document.documentElement, s.theme);
const input = h('input.in', { type: 'search', placeholder: 'Keyword, video link, or @channel', 'aria-label': 'Search', autofocus: true });
const form = h('form', { onsubmit: (e) => { e.preventDefault(); const t = parseTarget(input.value); if (t) open(t.type === 'video' ? `video?id=${t.id}` : t.type === 'channel' ? `audit?c=${encodeURIComponent(t.id || t.handle)}` : `keywords?q=${encodeURIComponent(t.q)}`); } }, input);
const me = h('div'), here = h('div');
put(app, h('div.row.between', h('span.brand', h('img', { src: '../icons/logo.svg', width: 20, height: 20, alt: '' }), 'VidInk'), h('div.row', btn('Dashboard', () => open('overview'), { cls: 'sm pri' }), iconBtn('gear', 'Settings', () => open('settings')))), form, here, me,
  h('div.links', [['outliers', 'Outliers', 'flame'], ['ideas', 'Ideas', 'bulb'], ['titles', 'Title lab', 'title'], ['thumbs', 'Thumbnail lab', 'image'], ['ranks', 'Rank tracker', 'rank'], ['planner', 'Planner', 'plan']].map(([id, l, ic]) => btn(l, () => open(id), { ic, cls: 'sm' }))));
const [tab] = await chrome.tabs.query({ active: true, currentWindow: true }), t = tab?.url?.startsWith('https://www.youtube.com/') && parseTarget(tab.url);
if (t?.type === 'video') put(here, btn('Inspect the video on this tab', () => open(`video?id=${t.id}`), { ic: 'video', cls: 'sm' }));
if (t?.type === 'channel') put(here, btn('Audit the channel on this tab', () => open(`audit?c=${encodeURIComponent(t.id || t.handle)}`), { ic: 'audit', cls: 'sm' }));
if (!s.myChannel) put(me, h('div.stack', h('p.dim', 'Add your channel to see how it\'s doing here.'), h('div', btn('Add my channel', () => open('welcome'), { cls: 'sm' }))));
else {
  put(me, skeleton(2, 40));
  try {
    const ch = await yt.channel(s.myChannel), v = ch.videos.find((x) => !x.live) || ch.shorts[0];
    put(me, h('div.stack', h('div.row', h('img.avatar', { src: ch.avatar, width: 30, height: 30, alt: '' }), h('b', ch.title)), h('div.three', stat('Subscribers', compact(ch.subs)), stat('Total views', compact(ch.totalViews)), stat('Typical', compact(ch.medianViews))),
      v && h('button.vid', { type: 'button', onclick: () => open(`video?id=${v.id}`) }, h('img', { src: thumb(v.id), alt: '' }), h('div.stack.sm', h('b.clip2', v.title), h('span.row.small.dim', xTag(outlier(v.views, v.short ? ch.medianShortViews : ch.medianViews)), `${rate(v.vph)}/h · ${v.publishedAt ? ago(v.publishedAt) : v.ageText}`)))));
  } catch (e) { put(me, h('p.dim', e.message)); }
}
