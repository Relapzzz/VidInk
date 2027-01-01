import { h, put, load, btn, select, field, xTag, csvBtn, skeleton, iconBtn } from '../../ui/ui.js';
import { get } from '../../lib/store.js';
import { yt } from '../../lib/rpc.js';
import { compact, rate, plural, mult, uniq } from '../../lib/format.js';
import { thumb } from '../../lib/parse.js';
import { outlier } from '../../lib/score.js';
import { commonPhrases } from '../../lib/words.js';
import { head, ask, go, href, savePlan, videoCSV, empty, ytLink, section } from '../parts.js';

export const card = (v) => h('article.card', h('a.th', { href: href('video', { id: v.id }) }, h('img', { src: thumb(v.id, 'mqdefault'), alt: '', loading: 'lazy' }), xTag(v.x)), h('h3', h('a.clip2', { href: href('video', { id: v.id }) }, v.title)),
  h('div.meta', h('div.clip', v.channel, v.subs != null && ` · ${compact(v.subs)} subscribers`), h('div', `${compact(v.views)} views · ${v.ageText || ''}`)),
  h('div.row', btn('Save idea', () => savePlan({ title: v.title, notes: `Inspired by ${ytLink(v.id)} (${mult(v.x)} typical for ${v.channel})` }), { ic: 'plus', cls: 'sm' }), h('a.btn.sm.quiet', { href: ytLink(v.id), target: '_blank', rel: 'noopener' }, 'Watch')));

export async function findOutliers(q, when) {
  const lists = await Promise.all([yt.search(q, when, 2), yt.search(q, when === 'weekTop' ? 'week' : when === 'monthTop' ? 'month' : 'any', 2)]), seen = new Set();
  const vids = lists.flatMap((l) => l.videos).filter((v) => !v.live && !v.streamed && v.views >= 1000 && v.channelId && !seen.has(v.id) && seen.add(v.id)).slice(0, 60);
  const base = new Map(await Promise.all(uniq(vids.map((v) => v.channelId)).map(async (id) => [id, await yt.baseline(id).catch(() => null)])));
  return vids.map((v) => ({ ...v, x: base.get(v.channelId)?.n >= 5 ? outlier(v.views, base.get(v.channelId).median) : null, subs: base.get(v.channelId)?.subs })).filter((v) => v.x != null).sort((a, b) => b.x - a.x);
}
async function fromTracked(ids, when) {
  const max = { weekTop: 168, monthTop: 730, yearTop: 8766 }[when], ch = await Promise.all(ids.map((id) => yt.channel(id).catch(() => null)));
  return ch.filter(Boolean).flatMap((c) => c.videos.filter((v) => !v.live && !v.streamed && v.ageHours <= max).map((v) => ({ ...v, channel: c.title, channelId: c.id, subs: c.subs, x: outlier(v.views, c.medianViews) }))).sort((a, b) => b.x - a.x);
}

export default async function (root, { q, when = 'monthTop', src = 'search' }) {
  const tracked = Object.values(await get('channels')).filter((c) => !c.mine), out = h('div');
  const nav = (p) => go('outliers', { ...(q && { q }), when, src, ...p });
  put(root, head('Outliers', "Videos that did far better than their own channel's usual. The topic and packaging carried them, not the channel's size, so the idea can travel."),
    ask({ label: 'Niche or topic', value: q || '', placeholder: 'e.g. budget travel japan', button: 'Find outliers', onsubmit: (v) => nav({ q: v, src: 'search' }), extra: [field('Published', select([['weekTop', 'This week'], ['monthTop', 'This month'], ['yearTop', 'This year']], when, (w) => nav({ when: w }), { style: { width: '140px' } })), tracked.length > 0 && btn('From my competitors', () => nav({ src: 'tracked' }), { ic: 'users' })] }), out);
  if (!q && src !== 'tracked') return void put(out, empty('Name a niche', 'VidInk checks every channel in the results against its own typical video and brings the surprises to the top.'));
  await load(out, async () => {
    const all = src === 'tracked' ? await fromTracked(tracked.map((c) => c.id), when) : await findOutliers(q, when);
    if (!all.length) return empty('Nothing to compare', 'No videos with enough channel history in this window. Try a longer period or a broader topic.');
    const f = { min: 2, subs: 0, len: 'all' }, grid = h('div'), note = h('p.small.dim');
    const draw = () => {
      const v = all.filter((x) => x.x >= f.min && (!f.subs || (x.subs ?? 0) <= f.subs) && (f.len === 'all' || (f.len === 'short' ? x.seconds < 480 : x.seconds >= 480)));
      note.textContent = `${v.length} of ${plural(all.length, 'video')} checked`;
      const words = commonPhrases(v.map((x) => x.title), { min: 3, limit: 8 });
      put(grid, v.length ? h('div.stack.lg', words.length > 0 && h('div.row.wrap', h('span.small.dim', 'Recurring in these titles:'), h('div.chips', words.map(([w, n]) => h('a.chip', { href: href('keywords', { q: w }) }, w, h('small', n))))), h('div.cards', v.map(card))) : empty('No matches', 'Lower the multiple or allow bigger channels.'));
    };
    draw();
    return h('div.stack', h('div.row.wrap', { style: { gap: '12px', 'align-items': 'flex-end' } }, field('At least', select([['1.5', '1.5x typical'], ['2', '2x typical'], ['5', '5x typical'], ['10', '10x typical']], '2', (x) => { f.min = +x; draw(); })), field('Channel size', select([['0', 'Any size'], ['10000', 'Under 10K'], ['100000', 'Under 100K'], ['1000000', 'Under 1M']], '0', (x) => { f.subs = +x; draw(); })), field('Length', select([['all', 'Any length'], ['short', 'Under 8 min'], ['long', '8 min and up']], 'all', (x) => { f.len = x; draw(); })), h('div.grow'), note, csvBtn('outliers', all, videoCSV)), grid);
  }, h('div.stack', h('p.dim', 'Comparing each channel with its own history. A new niche takes 10 to 20 seconds; after that it is saved for a day.'), h('div.cards', Array.from({ length: 8 }, () => h('div.skel', { style: { height: '190px' } })))));
}
