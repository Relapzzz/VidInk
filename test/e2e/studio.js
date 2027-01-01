// The Studio drawer against a mock of Studio's editor.
import { launch, OUT } from './harness.js'; import { readFileSync } from 'node:fs';
const b = await launch({ width: 1200, height: 860 }), fails = [], ok = (n, c, x = '') => { console.log(c ? 'ok  ' : 'FAIL', `studio: ${n}`, x); if (!c) fails.push(n); };
try {
  const p = await b.ctx.newPage(); await p.route('https://studio.youtube.com/**', (r) => r.fulfill({ contentType: 'text/html', body: readFileSync('test/e2e/studio.html', 'utf8') }));
  const a = await b.ctx.newPage(); await a.goto(b.app('saved'));
  await a.evaluate(() => chrome.storage.local.set({ replies: [{ id: 'r', name: 'Thanks', text: 'Thank you for watching!' }], templates: [{ id: 't', name: 'Links', text: 'More on {keyword}: https://example.com' }] }));
  await p.goto('https://studio.youtube.com/video/bBon6WwkdJE/edit'); const d = p.locator('.vidink-host[data-kind=studio]');
  await p.locator('.vidink-host[data-kind=launch] .btn').click(); await d.locator('.factor').first().waitFor(); ok('checklist', true);
  const score = () => d.locator('.sum .t1').textContent(), s0 = await score();
  await p.locator('#title-textarea #textbox').fill('Why I Swapped My $2,000 Espresso Machine for a $300 One'); await p.waitForFunction((s) => document.querySelector('.vidink-host[data-kind=studio]').shadowRoot.querySelector('.sum .t1').textContent !== s, s0, { timeout: 4000 }); ok('updates while typing', true, `${s0} → ${await score()}`);
  await p.screenshot({ path: `${OUT}/ov-studio.png` });
  await d.getByRole('tab', { name: 'Titles' }).click(); const t = await d.locator('.lines span').first().textContent(); await d.getByRole('button', { name: 'Use' }).first().click(); ok('replaces title', (await p.locator('#title-textarea #textbox').innerText()).trim() === t, t);
  await d.getByRole('tab', { name: 'Tags' }).click(); await d.locator('.chip').first().waitFor({ timeout: 25000 }); const c = await d.locator('.chip').nth(2).textContent(); await d.locator('.chip').nth(2).click(); ok('adds a tag', (await p.locator('ytcp-chip').allTextContents()).includes(c), c);
  await d.getByRole('tab', { name: 'Description' }).click(); await d.getByRole('button', { name: 'Add to end' }).click(); const desc = await p.locator('#description-textarea #textbox').innerText(); ok('appends template', /^Trying a new machine\./.test(desc) && /https:\/\/example\.com/.test(desc) && !/\{/.test(desc), JSON.stringify(desc));
  await p.locator('#reply').click(); await d.getByRole('tab', { name: 'Replies' }).click(); await d.getByRole('button', { name: 'Use' }).click(); ok('inserts reply', await p.locator('#reply').inputValue() === 'Thank you for watching!');
  ok('no console errors', !b.errors.length, b.errors.join('\n'));
} catch (e) { ok(e.message.split('\n')[0], false); }
await b.ctx.close(); process.exit(fails.length ? 1 : 0);
