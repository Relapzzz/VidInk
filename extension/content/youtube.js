import { h, put, btn, icon, drop, factors, tabs, tagChip, xTag, scoreTag, load, copy, toast, busy, iconBtn, skeleton, stat } from '../ui/ui.js';
import { heatChart } from '../ui/charts.js';
import { mount, brand, until, openApp } from './host.js';
import { yt, track } from '../lib/rpc.js';
import { get, update, uid, onChange } from '../lib/store.js';
import { compact, rate, mult, pct, money, duration, parseCount, parseAge, full, ago } from '../lib/format.js';
import { scoreSEO, scoreKeyword, outlier, outlierLevel, engagement, earnings, nicheOf, replayPeaks, tagPool, fitTags, tagChars, uploadsPerMonth } from '../lib/score.js';

let settings = await get('settings'), panel = null, seq = 0;
onChange('settings', (s) => { settings = s; });
const alive = () => !!chrome.runtime?.id;
const savePlan = async (p) => { await update('plans', (a) => [{ id: uid(), stage: 'idea', title: '', keyword: '', notes: '', due: '', createdAt: Date.now(), ...p }, ...a]); toast('Saved to your VidInk planner'); };
const fold = (key, body) => { const b = iconBtn('chev', 'Collapse or expand', () => { const shut = body.classList.toggle('shut'); localStorage[`vidink-${key}`] = shut ? '1' : ''; b.setAttribute('aria-expanded', String(!shut)); }); if (localStorage[`vidink-${key}`]) body.classList.add('shut'); b.setAttribute('aria-expanded', String(!body.classList.contains('shut'))); return b; };
const visible = (s) => [...document.querySelectorAll(s)].find((e) => e.offsetParent !== null || e.getClientRects().length);

/* ---------- video page ---------- */
const seek = (t) => { const v = document.querySelector('video.html5-main-video, video'); if (v) { v.currentTime = t; scrollTo({ top: 0, behavior: 'smooth' }); } };
/** YouTube only serves transcripts to its own page, so open its panel and read it from there. */
async function transcript() {
  const SEG = 'ytd-transcript-segment-renderer, transcript-segment-view-model', read = () => { const a = [...document.querySelectorAll(SEG)]; return a.length ? a : null; };
  let segs = read();
  if (!segs) {
    document.querySelector('ytd-watch-metadata #description-inline-expander #expand, ytd-watch-metadata tp-yt-paper-button#expand')?.click();
    const b = await until(() => document.querySelector('ytd-video-description-transcript-section-renderer button'), 4000);
    if (!b) throw new Error("This video doesn't have a transcript.");
    b.click(); segs = await until(read, 9000);
  }
  if (!segs) throw new Error("The transcript didn't load. Open it on the page once, then try again.");
  return segs.map((s) => { const ts = s.querySelector('.segment-timestamp, [class*="Timestamp"]')?.textContent.trim() || '', tx = (s.querySelector('.segment-text, yt-formatted-string, [role="text"]')?.textContent || s.textContent.replace(ts, '')).replace(/\s+/g, ' ').trim(); return `${ts} ${tx}`.trim(); }).join('\n');
}
async function watchPanel(id, mine) {
  const at = await until(() => visible('ytd-watch-flexy #secondary-inner') || visible('ytd-watch-flexy #secondary'), 15000);
  if (!at || mine !== seq) return;
  panel = mount('watch', (el) => at.prepend(el));
  const { body } = panel, main = h('div');
  body.append(brand(iconBtn('open', 'Open full report', () => openApp(`video?id=${id}`)), fold('watch', body)), main);
  await load(main, async () => {
    const [v, w] = await Promise.all([yt.video(id), yt.watch(id).catch(() => ({}))]), b = await yt.baseline(v.channelId).catch(() => null);
    const x = v.short ? null : outlier(v.views, b?.median), seo = scoreSEO(v), eng = engagement(v), [lo, hi] = earnings(v.views, nicheOf(v)), peaks = replayPeaks(w.heat), box = h('div.scroll');
    const line = x == null ? `${full(v.views)} views` : x >= 2 ? [h('span.mark', `${mult(x)} this channel's usual`), '. Worth studying.'] : x >= 0.8 ? ['About this channel\'s usual: ', h('span.mark', mult(x)), '.'] : v.ageHours < 96 ? [h('span.mark', 'Still early'), `, at ${mult(x)} the usual total.`] : [h('span.mark', `${mult(x)} this channel's usual`), '.'];
    const views = {
      check: () => factors(seo.factors),
      tags: () => (v.tags.length ? h('div.stack', h('span.small.dim', `${v.tags.length} tags, ${tagChars(v.tags)} of 500 characters`), h('div.chips', v.tags.map((t) => tagChip(t))), h('div', btn('Copy all', () => copy(v.tags.join(', '), 'Tags copied'), { ic: 'copy', cls: 'sm' }))) : h('p.dim', 'This video has no tags.')),
      moments: () => (w.heat ? h('div.stack', heatChart(w.heat, peaks, { onseek: seek, fmtT: duration, height: 80 }), h('div.lines', peaks.map((p) => h('div', h('button', { type: 'button', onclick: () => seek(p.t) }, duration(p.t)), h('span.dim.clip', w.chapters?.filter((c) => c.time <= p.t).at(-1)?.title || 'Replayed more than the parts around it'))))) : h('p.dim', 'YouTube shows a "most replayed" curve once a video has enough views. This one doesn\'t have it yet.')),
      channel: () => h('div.grid', stat('Subscribers', compact(w.subs ?? b?.subs)), stat('Typical video', compact(b?.median)), stat('Category', v.category || '–'), stat('Published', ago(v.publishedAt))),
    };
    const show = (k) => put(box, views[k]()); show('check');
    return [h('div.sum', drop(seo.score, 72), h('div', h('p', line), h('span.small.dim', `Search basics for "${seo.keyword}"`))),
      h('div.grid', stat('Views per hour', rate(v.vph)), stat('Viewers who like it', pct(eng)), stat('Vs channel', mult(x)), stat('Est. earnings', `${money(lo)}–${money(hi)}`)),
      tabs([['check', 'Checklist'], ['tags', `Tags ${v.tags.length}`], ['moments', 'Moments'], ['channel', 'Channel']], show), box,
      h('div.acts', btn('Save idea', () => savePlan({ notes: `Inspired by ${v.title}\nhttps://www.youtube.com/watch?v=${id}`, keyword: seo.keyword }), { ic: 'plus', cls: 'sm' }), btn('Copy transcript', (e) => busy(e.currentTarget, async () => copy(await transcript(), 'Transcript copied')), { ic: 'copy', cls: 'sm' }), btn('Comments', () => openApp(`comments?id=${id}`), { ic: 'chat', cls: 'sm' }), btn('Track channel', (e) => busy(e.currentTarget, async () => { await track.add(v.channelId); toast(`Tracking ${v.channel}`); }), { ic: 'users', cls: 'sm' }))];
  }, skeleton(4, 30));
}

/* ---------- search results ---------- */
async function searchPanel(q, mine) {
  const at = await until(() => visible('ytd-search ytd-two-column-search-results-renderer'), 15000);
  if (!at || mine !== seq) return;
  panel = mount('search', (el) => { Object.assign(el.style, { flex: 'none', marginLeft: '24px', alignSelf: 'flex-start', position: 'sticky', top: '76px' }); at.append(el); });
  const fit = () => { if (panel) panel.el.style.display = innerWidth < 1180 ? 'none' : 'block'; }; fit(); addEventListener('resize', fit);
  const { body } = panel, main = h('div');
  const end = panel.destroy; panel.destroy = () => { removeEventListener('resize', fit); end(); };
  body.append(brand(iconBtn('open', 'Open full research', () => openApp(`keywords?q=${encodeURIComponent(q)}`)), fold('search', body)), main);
  await load(main, async () => {
    const [top, fresh, sg, chans] = await Promise.all([yt.search(q), yt.search(q, 'month'), yt.suggest(q), get('channels')]), s = scoreKeyword(q, { top: top.videos, fresh: fresh.videos, suggestions: sg, total: top.total, myMedian: chans[settings.myChannel]?.medianViews }), box = h('div.scroll');
    const views = {
      related: () => h('div.lines', sg.filter((x) => x.toLowerCase() !== q.toLowerCase()).slice(0, 14).map((x) => h('div', h('a', { href: `/results?search_query=${encodeURIComponent(x)}` }, x), iconBtn('copy', `Copy ${x}`, () => copy(x))))),
      tags: async () => { const pool = tagPool(await yt.videos(top.videos.slice(0, 10).map((v) => v.id))).slice(0, 36); return pool.length ? h('div.stack', h('div.chips', pool.map(([t, n]) => tagChip(t, n))), h('div', btn('Copy best fit', () => copy(fitTags([q, ...pool.map(([t]) => t)]).join(', '), 'Tags copied'), { ic: 'copy', cls: 'sm' }))) : h('p.dim', "The top videos don't use tags."); },
      why: () => h('div.stack', h('h3', 'Demand'), factors(s.demandF), h('h3', 'Competition'), factors(s.compF)),
    };
    const show = (k) => load(box, async () => views[k](), skeleton(3, 26)); show('related');
    return [h('div.sum', drop(s.score, 72), h('div.stack.sm', h('b.clip', `"${q}"`), h('div.row.wrap', h('span.tag', `Demand ${s.demand}`), h('span.tag', `Competition ${s.competition}`)), s.reach && h('span', h('span.tag', { class: s.reach.level }, s.reach.label)))),
      h('div.grid', stat('Typical top video', compact(s.medViews)), stat('New this month', compact(s.freshViews))),
      tabs([['related', 'Related'], ['tags', 'Tags used'], ['why', 'Scoring']], show), box,
      h('div.acts', btn('Save idea', () => savePlan({ keyword: q }), { ic: 'plus', cls: 'sm' }), btn('Find outliers', () => openApp(`outliers?q=${encodeURIComponent(q)}`), { ic: 'flame', cls: 'sm' }))];
  }, skeleton(4, 30));
}

/* ---------- channel page ---------- */
let pageChannel = null;
async function channelStrip(key, mine) {
  const ch = await yt.channel(key).catch(() => null);
  if (!ch || mine !== seq) return;
  pageChannel = { key, median: ch.medianViews, shortMedian: ch.medianShortViews }; scan(true);
  if (!settings.channelPanel) return;
  const at = await until(() => visible('ytd-tabbed-page-header #tabs-inner-container') || visible('ytd-tabbed-page-header #tabsContainer'), 10000);
  if (!at || mine !== seq) return;
  panel = mount('channel', (el) => { const w = visible('#page-header yt-page-header-renderer, yt-page-header-renderer'); w ? w.append(el) : at.before(el); });
  const pace = uploadsPerMonth(ch.videos), hits = ch.videos.filter((v) => outlier(v.views, ch.medianViews) >= 2).length, tracked = (await get('channels'))[ch.id];
  panel.body.append(brand(), stat('Typical video', compact(ch.medianViews)), stat('Typical Short', compact(ch.medianShortViews)), stat('Uploads a month', pace ? pace.toFixed(1) : '–'), stat('Hits', `${hits} of ${ch.videos.length}`), stat('Total views', compact(ch.totalViews)),
    h('div.row.wrap', btn('Full audit', () => openApp(`audit?c=${ch.id}`), { cls: 'sm pri' }), tracked ? h('span.tag.good', 'Tracking') : btn('Track', (e) => busy(e.currentTarget, async () => { await track.add(ch.id); toast(`Tracking ${ch.title}`); }), { ic: 'plus', cls: 'sm' })));
}

/* ---------- badges on cards ---------- */
const CARD = 'yt-lockup-view-model, ytd-video-renderer, ytd-compact-video-renderer, ytd-grid-video-renderer';
const STYLE = { hot: ['#ffe45c', '#11131a'], good: ['#dcf3e5', '#0a7a3d'], ok: ['#8886', 'inherit'], low: ['#8883', 'inherit'] };
const ID = /[?&]v=([\w-]{11})/;
/** Reads "1.2M views · 3 days ago". Newer layouts drop the word "views", so look for a count sitting right before an age. */
export function readCard(card) {
  const bits = [], walk = document.createTreeWalker(card, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) { const n = walk.currentNode, t = n.data.trim(); if (t && !n.parentElement.closest('h3, .vidink-badge, #video-title, yt-thumbnail-view-model, ytd-thumbnail')) bits.push(t); }
  const i = bits.findIndex((t) => /^(streamed\s+)?\d+\s*[a-z]+\s+ago$/i.test(t));
  if (i < 0) return null;
  for (let j = i - 1; j >= 0 && j >= i - 4; j--) if (/^[\d.,]+\s*[KMB]?(\s+views?)?$/i.test(bits[j])) return { views: parseCount(bits[j]), hours: parseAge(bits[i]) };
  return null;
}
const queue = [], seen = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { seen.unobserve(e.target); queue.push(e.target); pump(); } }, { rootMargin: '120px' });
let busyN = 0;
async function pump() {
  while (busyN < 2 && queue.length && alive()) {
    const el = queue.shift(); if (!el.isConnected) continue;
    busyN++;
    const key = el.dataset.ch, d = el._vi;
    (async () => { const id = key.startsWith('UC') ? key : await yt.resolve({ type: 'channel', handle: key }); return yt.baseline(id); })().then((b) => { if (b?.n >= 5 && el._vi === d) paint(el, d, outlier(d.views, b.median)); }).catch(() => {}).finally(() => { busyN--; pump(); });
  }
}
function paint(el, d, x) {
  el.replaceChildren();
  const bit = (t, [bg, fg], title) => { const s = document.createElement('span'); s.textContent = t; s.title = title; s.style.cssText = `background:${bg};color:${fg};border-radius:4px;padding:1px 6px;font-weight:600`; el.append(s); };
  if (x != null) bit(mult(x), STYLE[outlierLevel(x)], `VidInk: ${mult(x)} this channel's typical views`);
  if (settings.cardBadges) bit(`${rate(d.views / Math.max(d.hours, 1))}/h`, ['#8883', 'inherit'], 'VidInk: average views per hour since publishing');
}
function scan(force) {
  if (!alive() || (!settings.cardBadges && !settings.outlierBadges)) return;
  for (const card of document.querySelectorAll(CARD)) {
    const id = card.querySelector('a[href*="/watch?v="]')?.href.match(ID)?.[1];
    if (!id || (card.dataset.vidink === id && !force)) continue;
    const d = readCard(card);
    if (!d?.views || !d.hours) continue;
    card.dataset.vidink = id;
    let el = card.querySelector('.vidink-badge');
    if (!el) {
      el = document.createElement('div'); el.className = 'vidink-badge';
      el.style.cssText = 'display:flex;gap:5px;font:12px/1.5 Roboto,Arial,sans-serif;margin-top:4px;color:var(--yt-spec-text-secondary,#606060)';
      const spot = card.querySelector('#metadata-line')?.parentElement || card.querySelector('h3')?.parentElement;
      if (!spot) continue;
      spot.append(el);
    }
    el._vi = d;
    const link = [...card.querySelectorAll('a[href^="/@"], a[href^="/channel/UC"], a[href*="youtube.com/@"]')][0]?.getAttribute('href') || '', key = link.match(/\/(@[^/?]+)/)?.[1] || link.match(/(UC[\w-]{22})/)?.[1];
    if (pageChannel && settings.outlierBadges) paint(el, d, outlier(d.views, pageChannel.median));
    else { paint(el, d, null); if (key && settings.outlierBadges) { el.dataset.ch = decodeURIComponent(key); seen.observe(el); } }
  }
}

/* ---------- follow YouTube's in-page navigation ---------- */
let lastUrl = '';
function route() {
  if (!alive()) return;
  const u = new URL(location.href), key = u.pathname + (u.searchParams.get('v') || '') + (u.searchParams.get('search_query') || '');
  if (key === lastUrl && panel?.el.isConnected) return;
  lastUrl = key; panel?.destroy(); panel = null;
  const mine = ++seq, fail = (e) => console.warn('VidInk', e);
  const c = u.pathname.match(/^\/(@[^/]+|channel\/UC[\w-]{22}|c\/[^/]+|user\/[^/]+)/)?.[1];
  const sameChannel = c && pageChannel?.key === decodeURIComponent(c.replace('channel/', ''));
  if (!sameChannel) pageChannel = null;
  if (u.pathname === '/watch' && u.searchParams.get('v') && settings.watchPanel) watchPanel(u.searchParams.get('v'), mine).catch(fail);
  else if (u.pathname === '/results' && u.searchParams.get('search_query') && settings.searchPanel) searchPanel(u.searchParams.get('search_query').trim(), mine).catch(fail);
  else if (c) { const k = decodeURIComponent(c.replace('channel/', '')); channelStrip(k.startsWith('UC') || k.startsWith('@') ? k : `https://www.youtube.com/${k}`, mine).catch(fail); }
}
document.addEventListener('yt-navigate-finish', route);
let t; new MutationObserver(() => { clearTimeout(t); t = setTimeout(scan, 350); }).observe(document.documentElement, { childList: true, subtree: true });
route(); scan();
