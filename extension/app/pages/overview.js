import { h, put, load, stat, xTag, btn, icon, drop, busy, tabs } from '../../ui/ui.js';
import { columns, lineChart, spark } from '../../ui/charts.js';
import { get, onChange } from '../../lib/store.js';
import { yt, track, live } from '../../lib/rpc.js';
import { compact, mult, full, ago, rate, plural, shortDate } from '../../lib/format.js';
import { auditChannel, outlier, nextMilestone, earnings } from '../../lib/score.js';
import { launchState } from '../../lib/learn.js';
import { empty, go, section, table, COL, href, vidCell } from '../parts.js';

/** Compare a video with how others on the channel were doing at the same age, where we have readings; else with the median. */
function headline(ch, latest) {
  if (!latest) return 'No uploads yet. Your first one will show up here.';
  const x = outlier(latest.views, ch.medianViews), days = latest.ageHours / 24;
  if (x >= 2) return ['Your latest upload is a hit: ', h('span.mark', `${mult(x)} your typical views`), ` after ${plural(Math.max(1, Math.round(days)), 'day')}. Make the follow-up while it's hot.`];
  if (x >= 0.9) return ['Your latest upload is ', h('span.mark', 'holding its own'), ` at ${mult(x)} your typical views.`];
  if (days < 4) return ['Your latest upload is ', h('span.mark', `getting ${rate(latest.vph)} views an hour`), '. Too early to judge; check back around day four.'];
  return ['Your latest upload is at ', h('span.mark', `${mult(x)} your typical views`), '. A new title or thumbnail is the cheapest thing to try.'];
}

const KIND = { niche: 'Your niche', search: 'Google', wiki: 'Wikipedia', news: 'News', video: 'Taking off' };
/** Today's trends that fit this channel. Loads on its own so the page doesn't wait for it. */
function todayBox() {
  const box = h('div'), draw = (force) => load(box, async () => {
    const b = await live.today(force);
    if (!b?.items.length) return h('p.small.dim', b?.error || 'Nothing new fits your topics today. Check Trending for the wider picture.');
    return h('div.stack', h('div.list', b.items.slice(0, 6).map((i) => h('div.row.between.top', h('div', h('a', { href: i.kind === 'news' ? i.url : i.kind === 'video' ? href('video', { id: i.id }) : href('keywords', { q: i.q }), ...(i.kind === 'news' && { target: '_blank', rel: 'noopener noreferrer' }) }, h('b.clip2', i.title)), h('p.small.dim', i.why)), h('span.tag', { style: { flex: 'none' } }, KIND[i.kind])))), h('div.row.between', h('a.small', { href: '#trends' }, 'See everything trending'), h('a.small', { href: '#settings?s=general', title: `Based on: ${b.topics.slice(0, 3).join(', ')}` }, 'Wrong topics?'), h('span.small.dim', `Updated ${ago(b.at)}`)));
  }, h('p.small.dim', 'Checking your niche, the news and Google Trends.'));
  draw(false);
  return section('Trending for you today', null, box);
}
/** The newest upload against earlier ones at the same age. */
function launchBox(rec) {
  const l = launchState(rec.videos || {});
  if (!l) return null;
  const age = l.hours < 48 ? plural(Math.round(l.hours), 'hour') : plural(Math.round(l.hours / 24), 'day');
  const say = l.x == null ? `${compact(l.views)} views after ${age}. VidInk compares launches once it has watched three of yours (${l.peers} so far). Keep the browser open in the first days to help it learn.`
    : l.x >= 1.3 ? `${mult(l.x)} what your earlier videos had at this age. Reply to comments and line up the follow-up.` : l.x >= 0.7 ? 'In line with your earlier videos at this age.'
      : l.hours < 24 ? `${mult(l.x)} what your earlier videos had at this age. Give it a full day before you change anything.` : `${mult(l.x)} what your earlier videos had at this age. If its click rate in Studio is below your usual, try a clearer title or thumbnail. If people leave early, save that lesson for the next one.`;
  return section('Launch watch', null, h('div.stack.sm', h('a', { href: href('video', { id: l.id }) }, h('b.clip2', l.title)), h('p.small', say), l.points.length > 3 && lineChart([{ name: 'Views', points: l.points.map(([x, y]) => ({ x, y })) }], { height: 130, xfmt: (x) => `${Math.round(x)}h`, zero: true }), h('a.small', { href: href('titles', { t: l.title }) }, 'Try other titles')));
}

export default async function (root) {
  const { myChannel } = await get('settings');
  if (!myChannel) return void put(root, empty('Start with your channel', 'Add it once and this page shows how each upload is doing, what changed since yesterday, and what to fix next.', btn('Add my channel', () => go('welcome'), { cls: 'pri' }), btn('Just research', () => go('keywords'))));
  const todayEl = todayBox();
  live.launch().catch(() => {});
  const draw = () => load(root, async () => {
    const ch = await yt.channel(myChannel, 1);
    const details = await yt.videos(ch.videos.slice(0, 12).map((v) => v.id));
    const rec = (await get('channels'))[myChannel] || { snaps: [], videos: {} }, changes = (await get('changes')).filter((c) => c.channelId === myChannel).slice(0, 4);
    const a = auditChannel(ch, details);
    const all = [...ch.videos, ...ch.shorts].filter((v) => !v.live).map((v) => ({ ...v, x: outlier(v.views, v.short ? ch.medianShortViews : ch.medianViews) })).sort((p, q) => (p.ageHours ?? 1e9) - (q.ageHours ?? 1e9));
    const latest = all.find((v) => !v.short) || all[0], first = rec.snaps[0], days = first ? Math.max(1, Math.round((Date.now() - first.t) / 864e5)) : 0;
    const gained = (k, now) => (rec.snaps.length > 1 && first[k] != null ? `${now >= first[k] ? '+' : ''}${compact(now - first[k])} in ${plural(days, 'day')}` : 'Tracking from today');
    const mile = nextMilestone(ch.subs), perDay = rec.snaps.length > 2 ? (ch.subs - first.subs) / days : 0;
    const charts = h('div'), pick = (k) => put(charts, k === 'uploads' ? columns(ch.videos.filter((v) => !v.live).slice(0, 24).reverse().map((v) => ({ label: v.publishedAt ? shortDate(v.publishedAt) : new Date(Date.now() - v.ageHours * 36e5).toLocaleDateString('en', { month: 'short' }), value: v.views, note: v.title })), { name: 'Views per upload' })
      : rec.snaps.length < 2 ? h('p.dim', "VidInk takes one reading a day. Come back tomorrow for the first line.") : lineChart([{ name: k === 'subs' ? 'Subscribers' : 'Total views', points: rec.snaps.map((s) => ({ x: s.t, y: s[k] })) }]));
    pick('uploads');
    const sync = btn('Refresh', (e) => busy(e.currentTarget, async () => { await track.refresh(myChannel); }), { ic: 'refresh', cls: 'sm' });
    return h('div.stack.lg',
      h('div.row.between.wrap', h('div.row', { style: { gap: '14px' } }, h('img.avatar', { src: ch.avatar, width: 52, height: 52, alt: '' }), h('div', h('h1', { style: { 'font-size': '24px' } }, ch.title), h('span.dim.small', `Checked ${rec.checkedAt ? ago(rec.checkedAt) : 'just now'}`))), h('div.row', sync, btn('Plan a video', () => go('planner'), { ic: 'plus', cls: 'sm pri' }))),
      h('p.finding', headline(ch, latest)),
      h('div.stats', stat('Subscribers', compact(ch.subs), gained('subs', ch.subs)), stat('Total views', compact(ch.totalViews), gained('views', ch.totalViews)), stat('Typical video', compact(ch.medianViews), 'Median of recent uploads'), stat('Uploads', a.perMonth ? a.perMonth.toFixed(1) : '–', 'a month lately'),
        mile && stat('Next milestone', compact(mile), perDay > 0 ? `About ${plural(Math.ceil((mile - ch.subs) / perDay), 'day')} at this pace` : `${compact(mile - ch.subs)} subscribers to go`)),
      h('div.cols', h('div.stack.lg',
        h('section', tabs([['uploads', 'Views per upload'], ['subs', 'Subscribers'], ['views', 'Total views']], pick), h('div', { style: { 'margin-top': '16px' } }, charts)),
        section('Latest uploads', null, table(all.slice(0, 40), [COL.video, COL.views, COL.vph, { label: 'Growth', cell: (v) => spark((rec.videos[v.id]?.points || []).map((p) => p[1])) }, COL.x], { limit: 10 }))),
      h('div.stack.lg',
        todayEl, launchBox(rec),
        h('div.panel.stack', h('div.row', { style: { gap: '16px' } }, drop(a.score, 74), h('div', h('h2', 'Do next'), h('a.small', { href: '#grow' }, 'See all your growth tips'))),
          h('ol.list', a.factors.filter((f) => f.fix).sort((p, q) => (100 - q.score) * q.weight - (100 - p.score) * p.weight).slice(0, 3).map((f) => h('li', h('b', f.name), h('p.small.dim', f.fix))))),
        section('Recent swaps', 'When you change a title or thumbnail, VidInk logs the views per hour before and after.', changes.length ? h('div.list', changes.map((c) => h('div.small', h('b', c.type === 'title' ? 'Title changed' : 'Thumbnail changed'), h('div.clip', c.title), h('span.dim', ago(c.t))))) : h('p.small.dim', 'No swaps seen yet.'), h('a.small', { href: '#competitors?t=changes' }, 'Open the change log')))));
  });
  await draw();
  return onChange('channels', draw);
}
