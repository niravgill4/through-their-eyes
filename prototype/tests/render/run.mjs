// Runs the browser checks side by side. Build first with "npm run build".
import { spawn } from 'node:child_process'; import { ROOT } from './harness.mjs';
const run = (f) => new Promise((done) => { let t = ''; const c = spawn(process.execPath, [ROOT + 'tests/render/' + f], { env: process.env }); c.stdout.on('data', (d) => (t += d)); c.stderr.on('data', (d) => (t += d)); c.on('close', (code) => { console.log(`== ${f}\n${t}`); done(code); }); });
const codes = await Promise.all(['vision.mjs', 'system.mjs', 'playthrough.mjs'].map(run)); process.exit(codes.some(Boolean) ? 1 : 0);
