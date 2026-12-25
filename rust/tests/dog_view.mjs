// Checks the dog's view against perception/profiles/dog.json and research/dog.md, in the finished picture of the built page.
// Usage: node tests/dog_view.mjs color [FOLDER]   matched and brightness-controlled samples. FOLDER also saves them as pictures
//        node tests/dog_view.mjs 704|1088|1440    gratings at that many lines, with 3 fields of view and 3 places in the picture
//        node tests/dog_view.mjs distance         gratings at several distances, and what the display can show
// Run after tools/build.mjs. The parts do not depend on each other and can run at the same time.
// Expected values come from perception/js, a separate implementation from the game's Rust and shader.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import * as P from '../../perception/js/perception.mjs';
import { PROFILES } from '../../perception/js/profiles.generated.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const part = process.argv[2] ?? 'color', out = process.argv[3], dog = P.compileProfile(PROFILES.dog, 'research'), [S, L] = dog.catchMatrix, R2D = 180 / Math.PI;
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 640, height: 384 } }), log = [], failed = [];
page.on('console', (m) => m.type() === 'error' && !/fonts\.g|ERR_/.test(m.text()) && log.push(m.text())); page.on('pageerror', (e) => log.push(e.message));
await page.goto(new URL('../dist/index.html?test', import.meta.url).href, { waitUntil: 'commit' });
await page.waitForFunction(() => globalThis.tte || globalThis.tteError, null, { timeout: 280000 }); assert.equal(await page.evaluate(() => globalThis.tteError ?? ''), '');
const ok = (name, pass, note = '') => { console.log(pass ? 'ok  ' : 'FAIL', name, note); if (!pass) failed.push(name); };
await page.evaluate(() => {
  const { W, G, canvas } = tte, gl = G.gl;
  globalThis.size = (w, h) => { canvas.width = w; canvas.height = h; W.resize(w, h); };
  globalThis.strip = (x, y, w, h) => { const p = new Uint8Array(w * h * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(x, y, w, h, gl.RGBA, gl.UNSIGNED_BYTE, p); return p; };
  // Mean color of each sample, away from its edges. Averaging removes the dither.
  globalThis.samples = (list, person) => { const o = []; for (let i = 0; i < list.length; i += 8) { const part = list.slice(i, i + 8), n = part.length, w = Math.floor(canvas.width / n); part.forEach((c) => W.test_sample(...c)); W.test_samples(person); part.forEach((_, k) => { const p = strip(Math.round((k + 0.5) * canvas.width / n) - (w >> 2), 160, w >> 1, 32), s = [0, 0, 0]; for (let j = 0; j < p.length; j++) if (j % 4 < 3) s[j % 4] += p[j] / (p.length / 4); o.push(s); }); } return o; };
  // Contrast near a point, from a least-squares fit of a sine of known period and phase. `at` is a share of the half width or height.
  globalThis.contrast = ({ period, distance, level, raw = 1, vfov, at }) => {
    W.test_bars(period, distance, 1, level, raw); const f = canvas.height / 2 / Math.tan((vfov * Math.PI) / 360), px = (period / distance) * f, half = Math.min(40, Math.max(6, Math.ceil(px * 2)));
    const cx = Math.round((canvas.width / 2) * (1 + at)), cy = canvas.height >> 1, x0 = level ? cx : cx - half, y0 = level ? cy - half : cy, p = level ? strip(x0, y0, 1, 2 * half) : strip(x0, y0, 2 * half, 1);
    const m = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], b = [0, 0, 0];
    for (let i = 0; i < 2 * half; i++) { const u = level ? y0 + i + 0.5 - canvas.height / 2 : x0 + i + 0.5 - canvas.width / 2, a = (2 * Math.PI * u) / px, v = [1, Math.cos(a), Math.sin(a)]; for (let r = 0; r < 3; r++) { b[r] += v[r] * p[i * 4] / 255; for (let c = 0; c < 3; c++) m[r][c] += v[r] * v[c]; } }
    const det = (q) => q[0][0] * (q[1][1] * q[2][2] - q[1][2] * q[2][1]) - q[0][1] * (q[1][0] * q[2][2] - q[1][2] * q[2][0]) + q[0][2] * (q[1][0] * q[2][1] - q[1][1] * q[2][0]), D = det(m), sol = [0, 1, 2].map((k) => det(m.map((row, r) => row.map((v, c) => (c === k ? b[r] : v)))) / D);
    return sol[1] / 0.5; // signed: negative means light and dark bars have changed places
  };
});
const see = (list, person = 0) => page.evaluate(([l, p]) => samples(l, p), [list, person]);
const gap = (a, b) => Math.max(...a.map((x, i) => Math.abs(x - b[i]))), scaled = (c, k) => [c[0] * k, c[1] * k, c[2] * k, c[3]];
const catches = (c) => P.receptorCatches(dog.catchMatrix, c), lum = (c) => catches(c)[1];
// The page's tone curve and screen encoding, written out again so the finished pixels can be predicted.
const curve = (x) => (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), clip = (x) => Math.min(1, Math.max(0, x));
const screen = (rgb) => { const c = rgb.map((x) => Math.max(x, 0) * 0.8), p = Math.max(...c), k = curve(p) / Math.max(p, 1e-5); return c.map((x) => { const t = clip(x * k * 0.38 + curve(x) * 0.62); return 255 * (t <= 0.0031308 ? t * 12.92 : 1.055 * t ** (1 / 2.4) - 0.055); }); };

// ---------- color ----------
if (part === 'color') {
{ // 1. Pairs matched in both receptor signals. The partner's red is chosen, its green and blue are solved for.
  const partner = (c, r) => { const [s, l] = catches(c), x = s - S[0] * r, y = l - L[0] * r, d = S[1] * L[2] - S[2] * L[1]; return [r, (x * L[2] - S[2] * y) / d, (S[1] * y - x * L[1]) / d, 0]; };
  const pairs = { 'red and green': [[0.6, 0.1, 0.1, 0], 0.1], 'orange and green': [[0.6, 0.25, 0.05, 0], 0.15], 'violet and blue': [[0.35, 0.06, 0.45, 0], 0.03], 'pink and gray-green': [[0.6, 0.3, 0.35, 0], 0.2] };
  const list = Object.values(pairs).flatMap(([c, r]) => [c, partner(c, r)]); assert(list.flat().every((x) => x >= 0 && x <= 1), 'the samples can be shown');
  const d = await see(list), h = await see(list, 1);
  Object.keys(pairs).forEach((n, i) => { const a = gap(d[2 * i], d[2 * i + 1]), b = gap(h[2 * i], h[2 * i + 1]); ok(`${n}, matched in both receptors: same to the dog, different to a person`, a < 1 && b > 25, `dog ${a.toFixed(2)}, person ${b.toFixed(0)} of 255`); });
}
{ // 2. Blue against yellow at the same long-wave (brightness) signal, then with either one brighter by more than the 0.22 to 0.27 step dogs need.
  const blue = [0.05, 0.1, 0.45, 0], straw = [0.45, 0.35, 0.12, 0], even = scaled(straw, lum(blue) / lum(straw)), steps = [1 / 1.6, 1 / 1.27, 1, 1.27, 1.6];
  const b = await see(steps.map((k) => scaled(blue, k))), y = await see(steps.map((k) => scaled(even, k)));
  ok('blue and yellow of equal brightness stay apart for the dog', gap(b[2], y[2]) > 40, `${gap(b[2], y[2]).toFixed(0)} of 255`);
  ok('blue stays blue and yellow stays yellow in all 25 brightness pairings', b.every((c) => c[2] - c[0] > 20) && y.every((c) => c[0] - c[2] > 20), `least blue ${Math.min(...b.map((c) => c[2] - c[0])).toFixed(0)}, least yellow ${Math.min(...y.map((c) => c[0] - c[2])).toFixed(0)}`);
}
{ // 3. A circle of hues at one brightness, bright and dim. Every finished pixel against the reference maths.
  const list = []; for (const v of [0.12, 0.3]) for (let i = 0; i < 24; i++) { const a = (i / 24) * 2 * Math.PI, c = [0, 1, 2].map((k) => 0.5 + 0.5 * Math.cos(a - (k * 2 * Math.PI) / 3)); const k = v / lum([...c, 0]); if (Math.max(...c) * k <= 1) list.push([...c.map((x) => x * k), 0]); }
  const d = await see(list), e = list.map((c, i) => gap(d[i], screen(P.perceiveColour(dog, c))));
  ok(`${list.length} hues at two set brightnesses match the reference maths`, Math.max(...e) < 1.5, `worst ${Math.max(...e).toFixed(2)} of 255`);
  ok('red and green are equal in every dog color', d.every((c) => Math.abs(c[0] - c[1]) < 0.6));
  const uv = await see([[0.3, 0.3, 0.3, 0], [0.3, 0.3, 0.3, 1], [0.5, 0.35, 0.02, 0], [0.5, 0.35, 0.02, 1]]);
  ok('gray stays gray, and ultraviolet changes nothing (a known omission)', Math.max(...uv[0]) - Math.min(...uv[0]) < 1 && gap(uv[0], uv[1]) < 0.6 && gap(uv[2], uv[3]) < 0.6);
}
{ // Limit of the display: colors whose dog match lies outside the screen's range are pulled toward gray.
  let n = 0, pulled = 0, worst = 0, at; for (let r = 0; r <= 10; r++) for (let g = 0; g <= 10; g++) for (let b = 0; b <= 10; b++) { if (!(r + g + b)) continue; const c = [r / 10, g / 10, b / 10, 0], q = catches(c), z = catches([...P.perceiveColour(dog, c), 0]), e = Math.abs(z[0] - q[0]); n++; pulled += e > 1e-4; if (e > worst) { worst = e; at = c; } }
  console.log(`note display range: ${((100 * pulled) / n).toFixed(0)}% of the screen's linear colors are pulled toward gray, worst short-wave signal change ${worst.toFixed(3)} at ${at.slice(0, 3)}`);
}
}

// ---------- angular detail ----------
const rows = [];
const bars = async (o) => { // expected contrast from the angle one cycle covers where it is seen
  const { w, h, vfov, preset, cpd, distance, at = 0, level = 0 } = o, ty = Math.tan(vfov / 2 / R2D), q = at * ty * (w / h), stretch = level ? Math.sqrt(1 + q * q) : 1 + q * q, period = distance / (cpd * R2D), px = (period / distance) * (h / 2 / ty);
  if (px < 2.5) return; const sigma = dog.sigmaDeg * (preset ? 1 : PROFILES.dog.presets.cinematic.blurScale.value);
  const got = await page.evaluate((a) => contrast(a), { period, distance, level, vfov, at }), want = P.gaussianMtf(cpd * stretch, sigma);
  rows.push({ ...o, seen: +(cpd * stretch).toFixed(1), px: +px.toFixed(1), want: +want.toFixed(3), got: +got.toFixed(3), e: Math.abs(got - want) });
};
for (const [w, h] of [[1280, 704], [1920, 1088], [2560, 1440]]) { if (part !== `${h}`) continue; await page.evaluate(([w, h]) => size(w, h), [w, h]);
  for (const vfov of [40, 62, 80]) { await page.evaluate((v) => tte.W.test_fov(v), vfov);
    for (const preset of [1, 0]) { await page.evaluate((v) => tte.W.option(0, v), preset);
      for (const cpd of [2, 4, 7]) for (const at of [0, 0.55, 0.92]) for (const level of [0, 1]) await bars({ w, h, vfov, preset, cpd, distance: 3, at, level }); } } }
const worst = (l) => l.reduce((a, b) => (b.e > a.e ? b : a)), show = (r) => JSON.stringify({ ...r, e: +r.e.toFixed(3) });
for (const [n, f] of [['at the middle of the picture', (r) => !r.at], ['halfway out', (r) => r.at === 0.55], ['near the side edges', (r) => r.at === 0.92]]) { const l = rows.filter(f); if (l.length) ok(`gratings ${n}: contrast within 0.05 of the profile at ${part} lines (${l.length} cases, 3 fields of view, both presets)`, worst(l).e < 0.05, show(worst(l))); }
if (part === 'distance') { // The same angle from different distances, and the same board moved away.
  await page.evaluate(() => { size(1920, 1088); tte.W.test_fov(0); tte.W.option(0, 1); });
  const near = rows.length; for (const distance of [0.5, 2, 8]) await bars({ w: 1920, h: 1088, vfov: 62, preset: 1, cpd: 5, distance });
  const same = rows.slice(near).map((r) => r.got); ok('bars twice as wide at twice the distance look the same', Math.max(...same) - Math.min(...same) < 0.005, same.join(' '));
  const far = rows.length; for (const distance of [0.5, 1, 1.5, 2, 3]) await bars({ w: 1920, h: 1088, vfov: 62, preset: 1, cpd: (distance / 0.0125) / R2D, distance });
  const l = rows.slice(far); ok('12.5 mm bars fade as they move from 0.5 to 3 m', l.length > 3 && l.every((r, i) => r.e < 0.05 && (!i || r.got < l[i - 1].got)), l.map((r) => `${r.distance} m ${r.got}`).join(', '));
}
if (part === 'distance') { // Limit of the display: what the game can draw at all, and what is left when it lowers its own resolution.
  for (const [h, k] of [[720, 1], [1080, 1], [1440, 1], [1080, 0.75], [1080, 0.48]]) { const d = P.displayLimit(dog.acuityCpd, h * k, 62); console.log(`note ${h} lines${k < 1 ? ` drawn at ${k * 100}%` : ''}: finest detail at the middle ${d.nyquistCpd.toFixed(1)} cycles per degree`); }
  const soft = []; for (const [w, h, k] of [[1536, 730, 1], [1920, 1080, 0.75], [1920, 1080, 0.48]]) { await page.evaluate(([w, h, k]) => { size(w, h); tte.W.test_scale(k); }, [w, h, k]); const from = rows.length; for (const cpd of [1, 2]) await bars({ w, h, vfov: 62, preset: 1, cpd, distance: 3 }); soft.push(...rows.slice(from).map((r) => ({ k, ...r }))); }
  await page.evaluate(() => tte.W.test_scale(1)); ok('enlarging a smaller picture only ever softens it', soft.every((r) => r.got < r.want + 0.03), soft.map((r) => `${r.h} lines at ${r.k}, ${r.cpd} cpd: ${r.got} for ${r.want}`).join('; '));
}
if (part === 'color' && out) { mkdirSync(out, { recursive: true }); await page.evaluate(() => { size(1280, 384); tte.W.option(0, 1); });
  const blue = [0.05, 0.1, 0.45, 0], straw = [0.45, 0.35, 0.12, 0], k = lum(blue) / lum(straw), g = (c, r) => { const [s, l] = catches(c), x = s - S[0] * r, y = l - L[0] * r, d = S[1] * L[2] - S[2] * L[1]; return [r, (x * L[2] - S[2] * y) / d, (S[1] * y - x * L[1]) / d, 0]; };
  const red = [0.6, 0.1, 0.1, 0], violet = [0.35, 0.06, 0.45, 0], board = [red, g(red, 0.1), violet, g(violet, 0.03), blue, scaled(straw, k), scaled(blue, 1 / 1.6), scaled(straw, k * 1.6)];
  for (const who of ['person', 'dog']) writeFileSync(`${out}/samples-${who}.png`, Buffer.from((await page.evaluate(([b, p]) => { b.forEach((c) => tte.W.test_sample(...c)); tte.W.test_samples(p); return tte.canvas.toDataURL(); }, [board, +(who === 'person')])).split(',')[1], 'base64')); }
await browser.close(); assert.deepEqual(log, []); assert.deepEqual(failed, []); console.log(part, 'dog view: all checks passed');
