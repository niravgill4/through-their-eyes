// Plays the built page in a browser with real key events and measures the pictures. Run after tools/build.mjs.
// Usage: node tests/browser.mjs vision     what each eye sees, Compare and blur
//        node tests/browser.mjs play       the encounter from the first flower to the last
//        node tests/browser.mjs retrieve   the dog's lost retrieve
//        node tests/browser.mjs FOLDER     pictures only (add 'retrieve' for that chapter)
// The parts do not depend on each other and can run at the same time.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const part = process.argv[2] ?? 'vision', out = ['vision', 'play', 'retrieve'].includes(part) ? null : part; if (out) mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: part === 'play' || part === 'retrieve' ? { width: 384, height: 256 } : { width: 640, height: 384 } }), log = [];
page.on('console', (m) => m.type() === 'error' && !/fonts\.g|ERR_/.test(m.text()) && log.push(m.text())); page.on('pageerror', (e) => log.push(e.message));
const t0 = Date.now(); await page.goto(new URL('../dist/index.html?test', import.meta.url).href, { waitUntil: 'commit' });
await page.waitForFunction(() => globalThis.tte || globalThis.tteError, null, { timeout: 280000 }); assert.equal(await page.evaluate(() => globalThis.tteError ?? ''), ''); console.log(`loaded in ${((Date.now() - t0) / 1000).toFixed(1)} s on a software renderer`);
await page.evaluate(() => {
  const { W, G, canvas } = tte, gl = G.gl; globalThis.S = { FIND: 0, LIFTED: 1, LEARN: 2, CHOOSE: 3, KNOWN: 4 };
  globalThis.shot = () => { const p = new Uint8Array(canvas.width * canvas.height * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, p); return p; };
  globalThis.diff = (a, b) => { let most = 0, many = 0; for (let i = 0; i < a.length; i++) { const d = Math.abs(a[i] - b[i]); most = Math.max(most, d); many += d > 12; } return { most, many }; };
  globalThis.run = (n, dt = 0.04) => { for (let i = 0; i < n; i++) tte.step(dt); };
  globalThis.until = (f, n = 200) => { for (let i = 0; i < n; i++) { if (f()) return true; tte.step(0.04); } return false; };
});
const check = async (name, f) => { const r = await page.evaluate(f); console.log(name, JSON.stringify(r)); return r; };

const chapter = part === 'retrieve' || process.argv[3] === 'retrieve' ? 'retrieve' : 'patch';
await page.getByRole('button', { name: chapter === 'retrieve' ? 'The lost retrieve' : 'The flower patch' }).click();
const look = (k, from) => page.evaluate(([k, from]) => { const x = tte.W.info(20 + k * 2), z = tte.W.info(21 + k * 2); tte.W.test_place(x + Math.sin(0.4) * from, 0, z + Math.cos(0.4) * from, 0.4, -Math.atan(0.46 / from)); }, [k, from]);
if (chapter === 'retrieve' && !out) {
  const key = async (k) => { await page.keyboard.press(k); await page.evaluate(() => run(15, 0.05)); }, state = () => page.evaluate(() => ({ stage: tte.W.info(14), carry: tte.W.info(16), misses: tte.W.info(15) }));
  await look(0, 0.6); await key('KeyE'); let r = await state(); assert.deepEqual([r.stage, r.carry], [1, 1], 'takes the toy by the gate');
  const mark = (n) => console.log(n, ((Date.now() - t0) / 1000).toFixed(1) + ' s'); mark('taken');
  await key('Tab'); assert.equal(await page.evaluate(() => tte.W.info(1)), 0, 'no bee in this chapter');
  assert(await page.evaluate(() => until(() => tte.W.info(14) === 2)), 'thrown'); r = await state(); assert.equal(r.carry, 0); await page.evaluate(() => run(9, 0.05)); mark('thrown'); // the eyes open again
  // The violet roll and the blue toy: one color to the dog, two to a person. Averages the cloth near the middle of the picture, leaving out sand, grass and rope.
  const middle = async (k, person) => { await look(k, 0.5); return page.evaluate((p) => { tte.W.test_draw(p); const q = shot(), w = tte.canvas.width, h = tte.canvas.height, s = [0, 0, 0]; let n = 0; for (let y = -20; y < 21; y++) for (let x = -20; x < 21; x++) { const i = (((h >> 1) + y) * w + (w >> 1) + x) * 4; if (q[i + 2] > 1.25 * Math.max(q[i], q[i + 1])) { n++; for (let c = 0; c < 3; c++) s[c] += q[i + c]; } } if (n < 60) throw new Error(`only ${n} pixels of cloth in view`); return s.map((v) => v / n); }, person); };
  const hue = (c) => { const m = Math.max(...c); return c.map((x) => +(x / m).toFixed(2)); }, c = {}; for (const [n, k] of [['toy', 0], ['violet', 3]]) for (const who of [0, 1]) c[`${n} ${who ? 'person' : 'dog'}`] = hue(await middle(k, who));
  console.log('colors', JSON.stringify(c)); const gap = (a, b) => Math.max(...a.map((x, i) => Math.abs(x - b[i]))); assert(gap(c['toy dog'], c['violet dog']) < 0.12 && gap(c['toy person'], c['violet person']) > 0.2, 'the violet roll fools only the dog');
  await look(3, 0.6); await key('KeyE'); r = await state(); assert.deepEqual([r.carry, r.misses], [4, 1], 'a wrong pick'); await key('KeyE');
  await look(0, 0.6); await page.keyboard.down('KeyF'); await page.evaluate(() => run(12, 0.05)); assert.match(await page.locator('#nose').textContent(), /home/); await page.keyboard.up('KeyF'); await page.evaluate(() => run(6, 0.05));
  await key('KeyE'); r = await state(); assert.deepEqual([r.stage, r.carry], [3, 1], 'found'); mark('found');
  await page.evaluate(() => tte.W.test_place(0.1, 0, 7.4, 0, -0.2)); await key('KeyE'); r = await state(); assert.deepEqual([r.stage, r.carry], [4, 0], 'home');
  await page.keyboard.press('Escape'); await page.getByRole('button', { name: 'Choose another chapter' }).click(); await page.getByRole('button', { name: 'The flower patch' }).click(); await page.evaluate(() => run(2)); assert.equal(await page.evaluate(() => tte.W.info(13)), 0, 'the flower patch still opens');
  assert.deepEqual(log, []); console.log('retrieve: all checks passed');
} else if (chapter === 'retrieve') {
  const take = async (name, person = 0) => { const [url, tris, draws] = await page.evaluate((p) => { tte.W.test_draw(p); return [tte.canvas.toDataURL('image/jpeg', 0.92), tte.W.info(5), tte.W.info(6)]; }, person); (await import('node:fs')).writeFileSync(`${out}/${name}.jpg`, Buffer.from(url.split(',')[1], 'base64')); console.log(name, Math.round(tris / 1000) + 'k triangles', draws, 'draws'); };
  // Waiting is done small: many large frames in a row exhaust a software renderer's memory.
  const big = async (on) => { await page.setViewportSize(on ? { width: 1280, height: 704 } : { width: 384, height: 256 }); await page.waitForTimeout(300); };
  await big(1); await page.evaluate(() => run(1)); await take('gate'); await big(0);
  await look(0, 0.6); await page.keyboard.press('KeyE'); await page.evaluate(() => run(110)); await big(1); await page.evaluate(() => { tte.W.test_place(0.6, 0, -5.6, 0.05, -0.12); run(1); }); await take('meadow');
  await look(3, 1.3); await page.evaluate(() => run(1)); await take('violet-dog'); await take('violet-person', 1);
  await look(0, 1.3); await page.evaluate(() => run(1)); await take('toy-dog'); await take('toy-person', 1);
  await big(0); await look(0, 0.6); await page.keyboard.press('KeyE'); await page.evaluate(() => run(22)); await big(1); await page.evaluate(() => { tte.W.test_place(0.5, 0, -1.5, 3.1, -0.05); run(1); }); await take('carry');
} else if (!out) {
await page.keyboard.down('KeyW'); await page.evaluate(() => run(12)); await page.keyboard.up('KeyW');
let r = await check('dog: color', () => { tte.W.test_place(0, 0, 1.6, 0, -0.1); tte.W.test_draw(0); const p = shot(); let gap = 0, blue = 0; for (let i = 0; i < p.length; i += 4) { gap = Math.max(gap, Math.abs(p[i] - p[i + 1])); blue = Math.max(blue, Math.abs(p[i + 2] - p[i])); } return { gap, blue, stage: tte.W.info(0) }; });
assert(r.gap <= 1 && r.blue > 60, 'dog view keeps only the blue to yellow axis');
await page.evaluate(() => { tte.W.test_place(-0.04, 0, 1.2, 0, -0.4); run(2); }); await page.keyboard.press('Tab'); await page.waitForTimeout(400);
r = await check('switched', () => { run(1); return [tte.W.info(1), tte.W.info(0)]; }); assert.deepEqual(r, [1, 2]);

if (part === 'vision') {
r = await check('two flowers: markings swapped, seen by person and bee', () => {
  const W = tte.W, draw = (uv, person) => { W.test_uv(uv); W.test_draw(person); return shot(); }; W.test_place(0.0, 1.05, 0.25, 0, 0);
  const o = { person: diff(draw(0, 1), draw(1, 1)), bee: diff(draw(0, 0), draw(1, 0)), noData: diff(draw(2, 0), draw(0, 0)) }; W.test_uv(0); return o; });
assert.equal(r.person.most, 0, 'to a person the two markings are the same picture'); assert(r.bee.many > 300 && r.noData.many > 300, 'a bee can tell');

await page.evaluate(() => { run(1); tte.step(0); globalThis.before = shot(); globalThis.time = tte.W.info(10); }); await page.keyboard.down('KeyC');
r = await check('compare held', () => { run(3); return { time: tte.W.info(10) - time, change: diff(before, shot()).many }; }); assert(r.time === 0 && r.change > 1000); await page.keyboard.up('KeyC');
r = await check('compare released', () => { tte.step(0); return diff(before, shot()); }); assert.equal(r.most, 0, 'the same instant comes back');

// The middle pixel sits half a pixel off the grating's crest, so its reading is divided by cos(pi / period).
r = await check('gratings: worst contrast error', () => {
  const { W, canvas } = tte, rows = [], size = (w, h) => { canvas.width = w; canvas.height = h; W.resize(w, h); };
  const measure = (name, wide, vfov, cpd, want) => { const px = (canvas.height / 2 / Math.tan((vfov * Math.PI) / 360)) * Math.tan(Math.PI / 180 / cpd); if (px < 3) return; W.test_grating(cpd, wide + 1); const p = shot(), got = ((p[((canvas.height >> 1) * canvas.width + (canvas.width >> 1)) * 4] / 255 - 0.5) * 2) / Math.cos(Math.PI / px); rows.push([name, +want.toFixed(2), +(got - want).toFixed(3)]); };
  for (const research of [0, 1]) { W.option(0, research); for (const wide of [0, 1]) for (const m of [0.75, 0.5, 0.25]) measure(`bee ${research ? 'research' : 'cinematic'} ${wide ? 'color' : 'fine'}`, wide, 74, Math.sqrt(-Math.log(m) / 2) / (Math.PI * W.test_sigma(wide)), m); }
  W.press(0); size(640, 1408); // the dog's blur is so slight that only a tall picture can show it
  for (const research of [0, 1]) { W.option(0, research); for (const px of [3.5, 5]) { const cpd = 1 / ((Math.atan(px / (704 / Math.tan((31 * Math.PI) / 180))) * 180) / Math.PI); measure(`dog ${research ? 'research' : 'cinematic'}`, 0, 62, cpd, Math.exp(-2 * (Math.PI * W.test_sigma(0) * cpd) ** 2)); } }
  W.option(0, 0); W.press(0); size(640, 384); return { worst: Math.max(...rows.map((q) => Math.abs(q[2]))), rows }; });
assert(r.rows.length >= 14 && r.worst < 0.05);

} else {
await page.evaluate(() => { tte.W.test_face(0, 0.07); }); await page.keyboard.down('KeyW'); r = await check('landed on the first flower', () => until(() => tte.W.info(12))); assert(r); await page.keyboard.up('KeyW');
r = await check('learned', () => until(() => tte.W.info(0) === S.CHOOSE)); assert(r);
await page.keyboard.press('KeyH'); await page.keyboard.down('Space'); await page.evaluate(() => run(6)); await page.keyboard.up('Space');
await page.evaluate(() => { tte.W.test_face(tte.W.info(11), 0.07); }); await page.keyboard.down('KeyW'); r = await check('landed on the match', () => until(() => tte.W.info(12))); assert(r); await page.keyboard.up('KeyW');
r = await check('chosen', () => until(() => tte.W.info(0) === S.KNOWN)); assert(r);
await page.keyboard.press('Escape'); assert(await page.locator('#pause').isVisible(), 'Escape pauses'); await page.getByRole('button', { name: 'Go on' }).click();
}
assert.deepEqual(log, []); console.log(`${part}: all checks passed`);
} else {
  await page.evaluate(() => { tte.W.test_place(-0.04, 0, 1.2, 0, -0.4); run(1); });
  await page.setViewportSize({ width: 1280, height: 704 }); await page.waitForTimeout(500);
  const pose = { dog: () => { if (tte.W.info(1)) tte.W.press(0); tte.W.test_place(0.02, 0, 2.0, 0, -0.06); }, pair: () => { if (!tte.W.info(1)) tte.W.press(0); tte.W.test_place(-0.02, 1.06, 0.12, 0, 0.0); }, face: () => { tte.W.test_face(2, 0.11); } };
  for (const [name, f] of Object.entries(pose)) { await page.evaluate(f); for (const [who, person] of [['person', 1], ['animal', 0]]) { const url = await page.evaluate((p) => { tte.W.test_draw(p); return [tte.canvas.toDataURL('image/jpeg', 0.92), tte.W.info(5), tte.W.info(6)]; }, person); (await import('node:fs')).writeFileSync(`${out}/${name}-${who}.jpg`, Buffer.from(url[0].split(',')[1], 'base64')); if (person) console.log(name, Math.round(url[1] / 1000) + 'k triangles', url[2], 'draws'); } }
  await page.keyboard.press('Escape'); await page.screenshot({ path: `${out}/pause.jpg`, type: 'jpeg', quality: 90 });
}
await browser.close();
