import { h, put, load, btn, busy, stat, msg, select, toast, bars, field } from '../../ui/ui.js';
import { scatter, lineChart } from '../../ui/charts.js';
import { get, set } from '../../lib/store.js';
import { yt } from '../../lib/rpc.js';
import * as google from '../../lib/google.js';
import { parseCSV, median, compact, pct, duration, sum, full, mean } from '../../lib/format.js';
import { head, section, table, go, vidCell, empty } from '../parts.js';

const num = (s) => { const n = parseFloat(String(s ?? '').replace(/[,%$₹€£\s]/g, '')); return Number.isFinite(n) ? n : null; };
/** Map Studio's column names, which vary a little by export, to ours. */
export function readStudio(text) {
  const rows = parseCSV(text), keys = Object.keys(rows[0] || {}), col = (...re) => keys.find((k) => re.some((r) => r.test(k)));
  const c = { id: col(/^(content|video)$/i), title: col(/video title/i), pub: col(/publish time/i), views: col(/^views$/i), imp: col(/^(thumbnail )?impressions$/i), ctr: col(/click-through/i), avp: col(/average percentage viewed/i), avd: col(/average view duration/i), wt: col(/watch time/i), subs: col(/^subscribers$/i) };
  if (!c.title || !c.views) throw new Error('This doesn\'t look like a Studio export. Choose "Table data.csv" from the downloaded zip.');
  const out = rows.filter((r) => !/^total$/i.test(r[c.id] || '') && r[c.title]).map((r) => ({ id: r[c.id], title: r[c.title], published: r[c.pub], views: num(r[c.views]), imp: num(r[c.imp]), ctr: num(r[c.ctr]), avp: num(r[c.avp]), avd: r[c.avd], watch: num(r[c.wt]), subs: num(r[c.subs]) }));
  if (!out.length) throw new Error('That file has no video rows.');
  return out;
}
export const diagnose = (v, mc, ma) => v.ctr == null || v.avp == null ? null : v.ctr >= mc && v.avp >= ma ? ['good', 'Working', 'Make more like this.'] : v.ctr < mc && v.avp >= ma ? ['ok', 'Good video, weak packaging', 'People who click stay. Change the title or thumbnail.'] : v.ctr >= mc ? ['ok', 'Good packaging, loses people', 'The click lands but the video drifts. Tighten the first minute, and check the title\'s promise is met early.'] : ['bad', 'Rethink the idea', 'Neither the click nor the watch. Spend the time elsewhere.'];

function studioView(a, reset) {
  const ok = a.rows.filter((r) => r.ctr != null && r.avp != null), mc = median(ok.map((r) => r.ctr)), ma = median(ok.map((r) => r.avp)), fix = ok.filter((r) => r.ctr < mc && r.avp >= ma && (r.imp || 0) > 0).sort((p, q) => (q.imp || 0) - (p.imp || 0));
  const gain = fix[0] && Math.round(((mc - fix[0].ctr) / 100) * fix[0].imp);
  return h('div.stack.lg', h('p.finding', fix.length ? [h('span.mark', `${fix.length} good ${fix.length === 1 ? 'video is' : 'videos are'} held back by packaging`), `. Start with "${fix[0].title}".${gain > 0 ? ` Lifting it to your usual click rate would have meant about ${full(gain)} more views.` : ''}`] : ok.length ? 'No clear packaging problems: the videos people stay for are also the ones they click.' : 'This export has no click-through or retention columns, so only totals are shown.'),
    h('div.stats', stat('Videos', full(a.rows.length)), stat('Views', compact(sum(a.rows.map((r) => r.views || 0)))), ok.length > 0 && stat('Typical click rate', pct(mc)), ok.length > 0 && stat('Typical share watched', pct(ma)), stat('Impressions', compact(sum(a.rows.map((r) => r.imp || 0))))),
    ok.length > 2 && section('Clicks against watching', 'Each dot is a video. Dashed lines are your own medians. Top left is where a new thumbnail pays off most.', scatter(ok.map((r) => ({ x: r.ctr, y: r.avp, label: r.title, id: r.id })), { xName: 'Click-through rate', yName: 'Average share watched', xfmt: (v) => `${+v.toFixed(1)}%`, yfmt: (v) => `${Math.round(v)}%`, xMid: mc, yMid: ma, onpick: (p) => go('video', { id: p.id }) })),
    section('Video by video', null, table(a.rows, [{ label: 'Video', cell: (r) => vidCell(r, r.published) }, { label: 'Views', r: true, cell: (r) => compact(r.views), sort: (r) => r.views }, { label: 'Impressions', r: true, cell: (r) => compact(r.imp), sort: (r) => r.imp }, { label: 'Click rate', r: true, cell: (r) => pct(r.ctr), sort: (r) => r.ctr }, { label: 'Watched', r: true, cell: (r) => pct(r.avp), sort: (r) => r.avp }, { label: 'Diagnosis', cell: (r) => { const d = diagnose(r, mc, ma); return d ? h('div', h('span.tag', { class: d[0] }, d[1]), h('div.small.dim', d[2])) : '–'; } }], { sort: 2 })), h('div.row', h('span.small.dim', `Imported ${new Date(a.at).toLocaleString()}`), btn('Replace file', reset, { cls: 'sm' })));
}
const SRC = { YT_SEARCH: 'YouTube search', RELATED_VIDEO: 'Suggested videos', SUBSCRIBER: 'Home and subscriptions', YT_CHANNEL: 'Channel pages', EXT_URL: 'Other websites', NO_LINK_OTHER: 'Direct or unknown', PLAYLIST: 'Playlists', NOTIFICATION: 'Notifications', SHORTS: 'Shorts feed', YT_OTHER_PAGE: 'Other YouTube pages', END_SCREEN: 'End screens', HASHTAGS: 'Hashtags', ADVERTISING: 'Ads', NO_LINK_EMBEDDED: 'Embedded players', YT_PLAYLIST_PAGE: 'Playlist pages' };
async function live(days) {
  const r = await google.overview(days), t = r.total, titles = new Map((await yt.videos(r.videos.map((v) => v.video))).map((v) => [v.id, v]));
  return h('div.stack.lg', h('div.stats', stat('Views', compact(t.views)), stat('Watch time', `${compact((t.estimatedMinutesWatched || 0) / 60)} h`), stat('Average view', duration(t.averageViewDuration), `${pct(t.averageViewPercentage)} of the video`), stat('Subscribers', `${(t.subscribersGained || 0) - (t.subscribersLost || 0) >= 0 ? '+' : ''}${full((t.subscribersGained || 0) - (t.subscribersLost || 0))}`, `${full(t.subscribersGained)} gained, ${full(t.subscribersLost)} lost`)),
    section('Views per day', null, lineChart([{ name: 'Views', points: r.daily.map((d) => ({ x: +new Date(`${d.day}T12:00`), y: d.views })) }], { zero: true })),
    h('div.cols', section('Top videos', null, table(r.videos.map((v) => ({ ...v, id: v.video, title: titles.get(v.video)?.title || v.video })), [{ label: 'Video', cell: (v) => vidCell(v, false) }, { label: 'Views', r: true, cell: (v) => compact(v.views), sort: (v) => v.views }, { label: 'Watched', r: true, cell: (v) => pct(v.averageViewPercentage), sort: (v) => v.averageViewPercentage }, { label: 'Subs', r: true, cell: (v) => `+${full(v.subscribersGained)}`, sort: (v) => v.subscribersGained }])), section('Where views come from', null, bars(r.traffic.slice(0, 9).map((x) => ({ label: SRC[x.insightTrafficSourceType] || x.insightTrafficSourceType, value: x.views })), compact))));
}
export default async function (root) {
  const s = await get('settings'), out = h('div'), file = h('input', { type: 'file', accept: '.csv,text/csv', hidden: true });
  const take = async (f) => { try { await set('analytics', { at: Date.now(), rows: readStudio(await f.text()).slice(0, 2000) }); draw(); } catch (e) { toast(e.message); } };
  file.addEventListener('change', () => { if (file.files[0]) take(file.files[0]); file.value = ''; });
  const liveBox = h('div'), on = await google.connected();
  const connect = (b) => busy(b, async () => { await google.connect(); go('analytics', { t: Date.now() }); });
  let days = 28;
  const drawLive = () => load(liveBox, () => live(days));
  async function draw() {
    const a = await get('analytics');
    const zone = h('div.dropzone', { ondragover: (e) => { e.preventDefault(); zone.classList.add('over'); }, ondragleave: () => zone.classList.remove('over'), ondrop: (e) => { e.preventDefault(); zone.classList.remove('over'); if (e.dataTransfer.files[0]) take(e.dataTransfer.files[0]); } }, h('b', 'Drop "Table data.csv" here'), btn('Choose file', () => file.click(), { cls: 'pri' }));
    put(out, a ? studioView(a, () => file.click()) : h('div.cols.even', h('div.stack', zone), h('div', h('h2', 'Get the file from Studio'), h('ol', { style: { 'list-style': 'decimal', 'padding-left': '20px', display: 'grid', gap: '8px', 'margin-top': '12px' } }, ['Open YouTube Studio, then Analytics, then Advanced mode.', 'Choose Content and the period you want. Add the columns "Impressions click-through rate" and "Average percentage viewed".', 'Click the download arrow and pick "Comma-separated values".', 'Unzip it and drop "Table data.csv" here.'].map((x) => h('li', x))), h('p.small.dim', { style: { 'margin-top': '14px' } }, 'The file is read in your browser and never leaves it.'))));
  }
  put(root, head('Analytics', 'Click rate and watch time are private to you, so YouTube only hands them to the channel owner. Bring them in and VidInk tells you which videos need a new thumbnail and which need a better opening.', on ? btn('Disconnect Google', async () => { await google.disconnect(); go('analytics', { t: Date.now() }); }) : s.oauthClientId ? btn('Connect Google', (e) => connect(e.currentTarget)) : btn('Live data setup', () => go('settings', { s: 'google' }))), file,
    on && h('div.stack', { style: { 'margin-bottom': '48px' } }, h('div', { style: { width: '170px' } }, select([['7', 'Last 7 days'], ['28', 'Last 28 days'], ['90', 'Last 90 days'], ['365', 'Last 365 days']], '28', (v) => { days = +v; drawLive(); }, { 'aria-label': 'Period' })), liveBox), out);
  if (on) drawLive();
  await draw();
}
