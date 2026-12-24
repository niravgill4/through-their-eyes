// node tools/shot.mjs out-dir name '{"pos":[..],"at":[..]}' [name json ...]   env: Q quality, SIZE 1280x720
import { createRequire } from 'node:module'; const { chromium } = createRequire(import.meta.url)('playwright'); import { createServer } from 'vite';
const [, , dir, ...a] = process.argv; const [w, h] = (process.env.SIZE ?? '1280x720').split('x');
const s = await createServer({ server: { port: 0 }, logLevel: 'error' }); await s.listen(); const url = s.resolvedUrls.local[0];
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }); const p = await b.newPage({ viewport: { width: +w, height: +h } });
let errs = 0; p.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|GL Driver Message/.test(m.text()) && errs++ < 6) console.log(m.type(), m.text().slice(0, 1500)); }); p.on('pageerror', (e) => { console.log('PAGEERROR', e.message, e.stack?.slice(0, 500)); process.exit(1); });
let t = Date.now(); await p.goto(`${url}viewer.html?w=${w}&h=${h}&q=${process.env.Q ?? 'medium'}`); await p.waitForFunction('window.ready', null, { timeout: 100000 }).catch((e) => { console.log(e.message); process.exit(1); }); console.log('build', Date.now() - t);
for (let i = 0; i < a.length; i += 2) { t = Date.now(); const info = await p.evaluate((o) => { const r = window.shot(o); return { r, url: document.getElementById('c').toDataURL('image/png') }; }, JSON.parse(a[i + 1])); const fs = await import('node:fs'); fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(`${dir}/${a[i]}.png`, Buffer.from(info.url.split(',')[1], 'base64')); console.log(a[i], JSON.stringify(info.r), Date.now() - t, 'ms'); }
await b.close(); await s.close(); process.exit(0);
