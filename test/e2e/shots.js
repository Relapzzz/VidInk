// node test/e2e/shots.js [--dark] [--mobile] hash[=name] ...   Screenshots dashboard pages in parallel tabs.
import { launch, settle, OUT } from './harness.js';
const a = process.argv.slice(2), dark = a.includes('--dark'), mobile = a.includes('--mobile'), pages = a.filter((x) => !x.startsWith('--'));
const b = await launch({ dark, ...(mobile && { width: 400, height: 860 }) });
await b.sw.evaluate(async () => { await new Promise((r) => setTimeout(r, 600)); });
const seed = await b.ctx.newPage(); await seed.goto(b.app('settings'));
await seed.evaluate(async () => { const { track } = await import('/lib/rpc.js'); await track.add('@aliabdaal', true); await track.add('@mkbhd'); await track.add('@thomasfrank'); });
await Promise.all(pages.map(async (hash) => {
  const p = await b.ctx.newPage(), name = hash.replace(/[^\w]+/g, '_') + (dark ? '-dark' : '') + (mobile ? '-m' : ''), t = Date.now();
  try {
    await p.goto(b.app(hash)); await settle(p, 50000);
    const hgt = await p.evaluate(() => { document.body.style.height = 'auto'; document.documentElement.style.height = 'auto'; const c = document.getElementById('col'); c.style.height = 'auto'; c.style.overflow = 'visible'; return Math.min(c.scrollHeight, 2600); });
    await p.setViewportSize({ width: mobile ? 400 : 1360, height: Math.max(700, hgt) }); await p.waitForTimeout(700);
    const wide = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    await p.screenshot({ path: `${OUT}/${name}.png` });
    console.log('ok', name, `${Date.now() - t}ms`, wide > 0 ? `OVERFLOW ${wide}px` : '', (await p.locator('.msg.bad').allTextContents()).join(' | '));
  } catch (e) { console.log('FAIL', name, e.message.split('\n')[0]); await p.screenshot({ path: `${OUT}/${name}.png` }); }
}));
console.log('errors:', b.errors.length ? b.errors.join('\n') : 'none');
await b.ctx.close();
