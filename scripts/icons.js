// Renders the logo to the PNG sizes Chrome needs.
import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';
const svg = (s) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="${s}" height="${s}"><path d="M16 1.5C16 1.5 5 13 5 20a11 11 0 0 0 22 0C27 13 16 1.5 16 1.5Z" fill="#2340E8"/><path d="M13 15.2v9.6a.8.8 0 0 0 1.2.7l7.6-4.8a.8.8 0 0 0 0-1.4l-7.6-4.8a.8.8 0 0 0-1.2.7Z" fill="#fff"/></svg>`;
const b = await chromium.launch(), p = await b.newPage();
for (const s of [16, 32, 48, 128]) {
  await p.setViewportSize({ width: s, height: s });
  await p.setContent(`<style>body{margin:0}svg{display:block}</style>${svg(s)}`);
  await p.screenshot({ path: `extension/icons/${s}.png`, omitBackground: true });
}
writeFileSync('extension/icons/logo.svg', svg(32));
await b.close();
