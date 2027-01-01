import { h, put, btn, field, busy, msg, icon } from '../../ui/ui.js';
import { get, update } from '../../lib/store.js';
import { track, yt } from '../../lib/rpc.js';
import { compact } from '../../lib/format.js';
import { go, regionSelect } from '../parts.js';

export default async function (root) {
  const s = await get('settings');
  const input = h('input.in', { placeholder: '@yourchannel or a channel link', autocomplete: 'off', spellcheck: 'false' }), out = h('div');
  const find = h('button.btn.pri', { type: 'submit' }, 'Find my channel');
  const form = h('form.stack', { onsubmit: (e) => {
    e.preventDefault();
    const q = input.value.trim();
    if (!q) return input.focus();
    busy(find, async () => {
      put(out);
      try {
        const ch = await yt.channel(q);
        put(out, h('div.panel.stack', h('div.row', h('img.avatar', { src: ch.avatar, width: 52, height: 52, alt: '' }), h('div.grow', h('b', ch.title), h('div.dim.small', `${ch.handle} · ${compact(ch.subs)} subscribers · ${compact(ch.videoCount)} videos`))),
          btn('Yes, this is mine', (e2) => busy(e2.currentTarget, async () => { await track.add(ch.id, true); go('overview'); }), { cls: 'pri' })));
      } catch (err) { put(out, msg('bad', h('span', err.message))); }
    });
  } }, field('Your channel', input), h('div.row', find, btn('Skip for now', () => go('keywords'), { cls: 'quiet' })));
  put(root, h('div.onb', h('h1', 'See what your channel is really telling you.'),
    h('p.dim', { style: { 'font-size': '17px' } }, 'Add your channel and VidInk starts keeping track of it. No sign-in, no account. What it saves stays in this browser.'), form, out,
    field('Audience country', regionSelect(s.region, (region) => update('settings', (x) => ({ ...x, region }))), 'Search results and autocomplete differ by country. Choose where most of your viewers are.'),
    h('ul.stack.sm.small.dim', ['Panels appear on YouTube video, search and channel pages.', 'A writing assistant appears in YouTube Studio when you edit a video.', 'Press / anywhere in this dashboard to search.'].map((t) => h('li.row', icon('check'), t)))));
}
