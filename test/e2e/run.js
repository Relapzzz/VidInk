// Runs the browser suites side by side.
import { spawn } from 'node:child_process';
const codes = await Promise.all(['app', 'overlays', 'studio', 'chatgpt', 'grow'].map((s) => new Promise((r) => { const c = spawn(process.execPath, [`test/e2e/${s}.js`]); let o = ''; c.stdout.on('data', (d) => (o += d)); c.stderr.on('data', (d) => (o += d)); c.on('close', (k) => { console.log(`\n== ${s}\n${o.trim()}`); r(k); }); })));
process.exit(codes.some(Boolean) ? 1 : 0);
