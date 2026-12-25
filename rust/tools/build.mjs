// Compiles the Rust to WebAssembly and folds it, the scripts and the styles into one page: dist/index.html
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
const root = new URL('../', import.meta.url), read = (p) => readFileSync(new URL(p, root), 'utf8');
execFileSync('cargo', ['build', '--release', '--target', 'wasm32-unknown-unknown'], { cwd: root, stdio: 'inherit' });
const wasm = readFileSync(new URL('target/wasm32-unknown-unknown/release/tte.wasm', root));
const script = ['web/gl.js', 'web/sound.js', 'web/main.js'].map((p) => read(p).replace(/^import .*$/gm, '').replace(/^export /gm, '')).join('\n');
const page = read('web/index.html').replace('/*STYLE*/', () => read('web/style.css')).replace('/*SCRIPT*/', () => script).replace('id="wasm"><', () => `id="wasm">${wasm.toString('base64')}<`);
mkdirSync(new URL('dist/', root), { recursive: true }); writeFileSync(new URL('dist/index.html', root), page);
console.log(`dist/index.html ${(page.length / 1024).toFixed(0)} KB, of which WebAssembly ${(wasm.length / 1024).toFixed(0)} KB`);
