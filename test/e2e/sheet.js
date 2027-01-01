// node test/e2e/sheet.js out.png a b c ...   Tiles screenshots into one contact sheet.
import { chromium } from 'playwright'; import { readFileSync } from 'node:fs'; import { OUT } from './harness.js';
const [name, ...f] = process.argv.slice(2), b = await chromium.launch(), w = 800;
const p = await b.newPage({ viewport: { width: w * Math.min(f.length, 3) + 20, height: 800 } });
await p.setContent(`<body style="margin:0;background:#888;display:flex;flex-wrap:wrap;gap:8px;align-items:flex-start">${f.map((x) => `<img width="${w - 8}" src="data:image/png;base64,${readFileSync(`${OUT}/${x}.png`, 'base64')}">`).join('')}`);
await p.screenshot({ path: `${OUT}/${name}`, fullPage: true }); await b.close();
