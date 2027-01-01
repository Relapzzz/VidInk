// Zips extension/ into dist/ for sharing or for the Chrome Web Store.
import { execFileSync } from 'node:child_process'; import { mkdirSync, readFileSync, rmSync, statSync } from 'node:fs';
const { version } = JSON.parse(readFileSync('extension/manifest.json')), out = `dist/vidink-${version}.zip`;
mkdirSync('dist', { recursive: true }); rmSync(out, { force: true });
if (process.platform === 'win32') execFileSync(`${process.env.SystemRoot}\\System32\\tar.exe`, ['-a', '-c', '-f', out, '-C', 'extension', '.']);
else execFileSync('zip', ['-qr', `../${out}`, '.'], { cwd: 'extension' });
console.log(out, `${Math.round(statSync(out).size / 1024)} KB`);
