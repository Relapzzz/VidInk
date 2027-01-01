import { chromium } from 'playwright';
import { mkdtempSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
export const EXT = path.resolve('extension');
export const OUT = path.resolve('test/e2e/out');
mkdirSync(OUT, { recursive: true });
/** Chromium with VidInk loaded, a fresh profile, and console errors collected. */
export async function launch({ dark = false, width = 1360, height = 900 } = {}) {
  const ctx = await chromium.launchPersistentContext(mkdtempSync(path.join(tmpdir(), 'vidink-')), {
    channel: process.env.VIDINK_BROWSER || 'msedge', headless: true, viewport: { width, height }, colorScheme: dark ? 'dark' : 'light', locale: 'en-US',
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
  });
  const sw = ctx.serviceWorkers().find((w) => w.url().includes('background/sw.js')) || await ctx.waitForEvent('serviceworker', { predicate: (w) => w.url().includes('background/sw.js'), timeout: 15000 });
  const id = new URL(sw.url()).host, errors = [];
  const watch = (p) => { p.on('pageerror', (e) => errors.push(`${p.url().slice(0, 90)}: ${e.message}`)); p.on('console', (m) => { if (m.type() === 'error' && /VidInk|chrome-extension/.test(m.text() + m.location().url)) errors.push(`${p.url().slice(0, 90)}: ${m.text().slice(0, 300)}`); }); };
  ctx.on('page', watch); ctx.pages().forEach(watch);
  return { ctx, sw, id, errors, app: (hash) => `chrome-extension://${id}/app/index.html#${hash}` };
}
/** Wait until a dashboard page has finished loading. */
export async function settle(page, ms = 60000) {
  await page.evaluate(() => { window.__idle = 0; });
  // Ready means nothing has been loading for a full second, since pages load in stages.
  await page.waitForFunction(() => {
    const idle = document.querySelector('#main')?.childElementCount && !document.querySelector('#main .skel, .btn.busy, #main .spin');
    if (!idle) { window.__idle = 0; return false; }
    window.__idle ||= performance.now();
    return performance.now() - window.__idle > 1000;
  }, null, { timeout: ms, polling: 100 });
}
