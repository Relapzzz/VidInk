// Checks every overlay on live YouTube, plus the popup. node test/e2e/overlays.js
import { launch, OUT } from './harness.js';
const b = await launch({ width: 1500, height: 950 }), fails = [], ok = (n, c, x = '') => { console.log(c ? 'ok  ' : 'FAIL', n, x); if (!c) fails.push(n); };
const open = async (name, url, fn) => { const p = await b.ctx.newPage(); try { await p.goto(url, { waitUntil: 'domcontentloaded' }); await fn(p); } catch (e) { ok(name, false, e.message.split('\n')[0]); } await p.screenshot({ path: `${OUT}/ov-${name}.png` }); };
const ready = (p, kind) => p.waitForFunction((k) => { const r = document.querySelector(`.vidink-host[data-kind=${k}]`)?.shadowRoot; return r && r.querySelector('.stat') && !r.querySelector('.skel'); }, kind, { timeout: 30000 });
const until = async (fn, ms = 12000) => { const end = Date.now() + ms; let r; do { r = await fn(); if (r) return r; await new Promise((z) => setTimeout(z, 200)); } while (Date.now() < end); return r; };
const badges = (p) => p.evaluate(() => [...document.querySelectorAll('.vidink-badge')].map((e) => e.textContent));
await Promise.all([
  open('watch', 'https://www.youtube.com/watch?v=bBon6WwkdJE', async (p) => {
    await ready(p, 'watch'); ok('watch panel', true); await until(async () => (await badges(p)).length >= 5); const bd = await badges(p); ok('suggested badges', bd.length >= 5, bd.slice(0, 4).join(' '));
    const panel = p.locator('.vidink-host[data-kind=watch]'); await panel.getByRole('tab', { name: 'Moments' }).click(); ok('moments chart', await until(async () => await panel.locator('.chart svg').count() === 1, 4000));
    await p.screenshot({ path: `${OUT}/ov-watch-moments.png` }); await panel.getByRole('tab', { name: 'Tags' }).click(); ok('tags', await panel.locator('.chip').count() > 3);
    await b.ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: 'https://www.youtube.com' }).catch(() => {});
    await panel.getByRole('button', { name: 'Copy transcript' }).click(); await panel.locator('.toast').waitFor({ timeout: 16000 }); const t = await panel.locator('.toast').textContent(), clip = await p.evaluate(() => navigator.clipboard.readText()).catch(() => ''); ok('transcript', /copied/i.test(t) && clip.length > 500, `${t} ${clip.slice(0, 80).replace(/\n/g, ' / ')}`);
    await p.locator('yt-lockup-view-model a[href*="/watch?v="]').nth(1).click(); await p.waitForFunction(() => !location.href.includes('bBon6WwkdJE')); await p.waitForTimeout(600); await ready(p, 'watch'); ok('follows in-page navigation', await p.locator('.vidink-host').count() === 1);
  }),
  open('search', 'https://www.youtube.com/results?search_query=mechanical+keyboard', async (p) => { await ready(p, 'search'); ok('search panel', true); await until(async () => (await badges(p)).filter((t) => /x/.test(t)).length >= 3); const bd = await badges(p); ok('search badges', bd.length >= 5, bd.slice(0, 6).join(' ')); ok('outlier badges', bd.some((t) => /x/.test(t))); }),
  open('channel', 'https://www.youtube.com/@mkbhd/videos', async (p) => { await ready(p, 'channel'); ok('channel strip', true); await until(async () => { const a = await badges(p); return a.length >= 10 && a.every((t) => /x/.test(t)); }); const bd = await badges(p); ok('channel badges', bd.length >= 10 && bd.every((t) => /x/.test(t)), bd.slice(0, 4).join(' ')); }),
  open('popup', `chrome-extension://${b.id}/popup/popup.html`, async (p) => { await p.setViewportSize({ width: 352, height: 420 }); await p.getByText('Add my channel').waitFor(); ok('popup', true); }),
]);
ok('no console errors', !b.errors.length, b.errors.join('\n'));
await b.ctx.close(); process.exit(fails.length ? 1 : 0);
