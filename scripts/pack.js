// Zips extension/ into dist/: one file for the Chrome Web Store, and one with install steps to send to people.
import { execFileSync } from 'node:child_process'; import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'; import path from 'node:path';
const { version } = JSON.parse(readFileSync('extension/manifest.json'));
mkdirSync('dist', { recursive: true });
function zip(from, name) {
  const out = path.resolve('dist', name); rmSync(out, { force: true });
  const items = readdirSync(from); // by name, not ".": File Explorer shows a zip whose entries start with "./" as empty
  if (process.platform === 'win32') execFileSync(`${process.env.SystemRoot}\\System32\\tar.exe`, ['-a', '-c', '-f', out, '-C', from, ...items]);
  else execFileSync('zip', ['-qr', out, ...items], { cwd: from });
  console.log(`dist/${name}`, `${Math.round(statSync(out).size / 1024)} KB`);
}
zip('extension', `vidink-${version}.zip`);
const share = 'dist/share'; rmSync(share, { recursive: true, force: true });
cpSync('extension', `${share}/VidInk`, { recursive: true });
writeFileSync(`${share}/How to install.txt`, readFileSync('scripts/friend.txt', 'utf8').replace(/\r?\n/g, '\r\n'));
zip(share, `VidInk-${version}-to-share.zip`);
rmSync(share, { recursive: true, force: true });
