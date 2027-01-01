// Tracked channels, title/thumbnail change log, keyword ranks and alerts. Runs in the service worker.
import * as yt from './yt.js';
import { get, update, uid } from './store.js';
import { compact, dayKey, mult } from './format.js';
import { MILESTONES, outlier } from './score.js';

const MAX_SNAPS = 400, MAX_POINTS = 120;

/** Perceptual hash plus a small preview, so a swapped thumbnail is noticed and can be shown later. */
async function thumbPrint(id) {
  try {
    const res = await fetch(`https://i.ytimg.com/vi/${id}/mqdefault.jpg`, { cache: 'no-store', credentials: 'omit' });
    if (!res.ok) return null;
    const bmp = await createImageBitmap(await res.blob());
    const s = new OffscreenCanvas(9, 8), c = s.getContext('2d');
    c.drawImage(bmp, 0, 0, 9, 8);
    const d = c.getImageData(0, 0, 9, 8).data, g = (x, y) => { const i = (y * 9 + x) * 4; return d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11; };
    let hash = '';
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) hash += g(x, y) > g(x + 1, y) ? 1 : 0;
    const p = new OffscreenCanvas(160, 90);
    p.getContext('2d').drawImage(bmp, 0, 0, 160, 90);
    const bytes = new Uint8Array(await (await p.convertToBlob({ type: 'image/jpeg', quality: 0.7 })).arrayBuffer());
    return { hash, img: 'data:image/jpeg;base64,' + btoa(String.fromCharCode(...bytes)) };
  } catch { return null; }
}
const distance = (a, b) => { let n = 0; for (let i = 0; i < 64; i++) if (a[i] !== b[i]) n++; return n; };

export async function add(input, mine = false) {
  const ch = await yt.channel(input);
  await update('channels', (all) => {
    if (mine) for (const id in all) all[id].mine = false;
    all[ch.id] = { snaps: [], videos: {}, addedAt: Date.now(), ...all[ch.id], id: ch.id, title: ch.title, avatar: ch.avatar, handle: ch.handle, subs: ch.subs, medianViews: ch.medianViews, mine: mine || !!all[ch.id]?.mine };
    return all;
  });
  if (mine) await update('settings', (s) => ({ ...s, myChannel: ch.id }));
  await refresh(ch.id).catch((e) => console.warn('VidInk first reading', e.message)); // it's saved; the next scheduled check fills this in
  return ch.id;
}
export async function remove(id) {
  await update('channels', (all) => { delete all[id]; return all; });
  await update('settings', (s) => (s.myChannel === id ? { ...s, myChannel: null } : s));
}

export async function refresh(id) {
  const [feed, ch] = await Promise.all([yt.feed(id), yt.channel(id)]);
  const before = (await get('channels'))[id];
  if (!before) return [];
  const known = Object.keys(before.videos).length > 0, now = Date.now();
  const prints = new Map(await Promise.all(feed.map(async (v) => [v.id, await thumbPrint(v.id)])));
  const changes = [], alerts = [];

  await update('channels', (all) => {
    const c = all[id];
    if (!c) return all;
    Object.assign(c, { title: ch.title, avatar: ch.avatar, subs: ch.subs, medianViews: ch.medianViews, totalViews: ch.totalViews, videoCount: ch.videoCount, checkedAt: now });
    const day = dayKey(), snap = { d: day, t: now, subs: ch.subs, views: ch.totalViews, videos: ch.videoCount };
    const last = c.snaps.at(-1);
    if (last?.d === day) c.snaps[c.snaps.length - 1] = snap; else c.snaps.push(snap);
    c.snaps = c.snaps.slice(-MAX_SNAPS);
    for (const v of feed) {
      const old = c.videos[v.id], print = prints.get(v.id);
      const rec = old || { id: v.id, publishedAt: v.publishedAt, short: v.short, points: [] };
      if (old) {
        const base = { id: uid(), t: now, channelId: id, channel: ch.title, mine: c.mine, videoId: v.id, title: v.title, viewsAt: v.views, vphBefore: speed(old.points) };
        if (old.title !== v.title) changes.push({ ...base, type: 'title', from: old.title, to: v.title });
        if (print && old.hash && distance(print.hash, old.hash) > 10) changes.push({ ...base, id: uid(), type: 'thumbnail', from: old.img, to: print.img });
      } else if (known) alerts.push({ kind: 'upload', channel: ch.title, mine: c.mine, v });
      const x = outlier(v.views, ch.medianViews);
      if (!v.short && x >= 3 && !rec.alerted) { rec.alerted = true; if (known && v.ageHours < 24 * 14) alerts.push({ kind: 'outlier', channel: ch.title, mine: c.mine, v, x }); }
      Object.assign(rec, { title: v.title, views: v.views, likes: v.likes });
      if (print) Object.assign(rec, print);
      const lp = rec.points.at(-1);
      if (!lp || now - lp[0] > 36e5) rec.points = [...rec.points, [now, v.views]].slice(-MAX_POINTS);
      c.videos[v.id] = rec;
    }
    // Keep the newest 40 videos per channel.
    c.videos = Object.fromEntries(Object.entries(c.videos).sort((a, b) => new Date(b[1].publishedAt) - new Date(a[1].publishedAt)).slice(0, 40));
    return all;
  });
  if (changes.length) await update('changes', (a) => [...changes, ...a].slice(0, 300));
  await notify(alerts, before, ch);
  return changes;
}
/** Views per hour over the latest stretch of readings. */
export function speed(points, from = 0) {
  const p = points.filter(([t]) => t >= from);
  if (p.length < 2) return null;
  const a = p[Math.max(0, p.length - 5)], b = p.at(-1);
  return b[0] > a[0] ? (b[1] - a[1]) / ((b[0] - a[0]) / 36e5) : null;
}

async function notify(alerts, before, ch) {
  const s = await get('settings');
  const show = (id, title, message) => chrome.notifications.create(id, { type: 'basic', iconUrl: chrome.runtime.getURL('icons/128.png'), title, message });
  for (const a of alerts) {
    if (a.kind === 'upload' && s.notifyUploads && !a.mine) show(`v:${a.v.id}:u`, `${a.channel} posted`, a.v.title);
    if (a.kind === 'outlier' && s.notifyOutliers) show(`v:${a.v.id}:o`, a.mine ? 'Your video is taking off' : `${a.channel} has an outlier`, `${a.v.title}: ${mult(a.x)} their typical views`);
  }
  if (before.mine && s.notifyMilestones && before.subs && ch.subs) {
    const hit = MILESTONES.filter((m) => before.subs < m && ch.subs >= m).at(-1);
    if (hit) show(`m:${hit}`, `You passed ${compact(hit)} subscribers`, 'Open VidInk to see how you got here.');
  }
}

export async function refreshAll() {
  for (const id of Object.keys(await get('channels'))) await refresh(id).catch((e) => console.warn('VidInk refresh', id, e.message));
}

export async function addRank(keyword, videoId) {
  const v = await yt.video(videoId), id = uid();
  await update('ranks', (r) => {
    if (r.some((x) => x.videoId === videoId && x.keyword.toLowerCase() === keyword.toLowerCase())) throw new Error("You're already tracking that keyword for this video.");
    return [{ id, keyword, videoId, title: v.title, history: [] }, ...r];
  });
  await checkRank(id);
}
export async function checkRank(id) {
  const r = (await get('ranks')).find((x) => x.id === id);
  if (!r) return;
  const { pos, checked } = await yt.rank(r.keyword, r.videoId);
  await update('ranks', (a) => a.map((x) => {
    if (x.id !== id) return x;
    const day = dayKey(), h = x.history.filter((p) => p.d !== day);
    return { ...x, checked, history: [...h, { d: day, t: Date.now(), pos }].slice(-365) };
  }));
}
export async function checkRanks() {
  for (const r of await get('ranks')) if (r.history.at(-1)?.d !== dayKey()) await checkRank(r.id).catch((e) => console.warn('VidInk rank', e.message));
}
