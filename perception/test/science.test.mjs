import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as P from '../js/perception.mjs';
import { PROFILES } from '../js/profiles.generated.mjs';
const json = f => JSON.parse(readFileSync(new URL(`../${f}`, import.meta.url)));
const spectra = json('data/spectra_5nm.json'), derived = json('data/derived_matrices.json');
const near = (a, b, e, m) => assert.ok(Math.abs(a - b) <= e, `${m ?? ''} ${a} vs ${b} (tolerance ${e})`);
const get = (id, preset) => P.compileProfile(PROFILES[id], preset);
const dog = get('dog'), bee = get('honeybee'), hawk = get('harris_hawk'), snake = get('western_diamondback');
const human = get('human');
const dist = (a, b) => Math.hypot(...a.map((x, i) => x - b[i]));

test('bundled profiles and matrices match their sources', () => {
  for (const [id, p] of Object.entries(PROFILES)) assert.deepEqual(p, json(`profiles/${id}.json`));
  assert.deepEqual(dog.catchMatrix, derived.species.dog.matrix);
  assert.deepEqual(bee.catchMatrix, derived.species.honeybee.matrix);
});

test('every parameter has a status, a known source or none, and a note', () => {
  const known = new Set(Object.keys(json('../research/sources.json')));
  for (const p of Object.values(PROFILES)) for (const [k, x] of [...Object.entries(p.parameters), ...Object.values(p.presets).flatMap(Object.entries)]) {
    assert.ok(['measured', 'estimated', 'playability', 'unknown'].includes(x.status), `${p.id}.${k}`);
    assert.ok(x.note, `${p.id}.${k} note`);
    if (x.source) assert.ok(known.has(x.source), `${p.id}.${k} source ${x.source}`);
    if (x.status === 'measured') assert.ok(x.source, `${p.id}.${k} is measured without a source`);
  }
});

test('independent JS integration reproduces the Python catches', () => {
  for (const [name, refl] of Object.entries(spectra.reflectance)) for (const sp of ['dog', 'honeybee'])
    Object.values(spectra.receptors[sp]).forEach((s, i) =>
      near(P.quantumCatch(spectra.wavelength_nm, refl, spectra.illuminant_D65, s), derived.exemplarCatches[name][sp][i], 2e-5, name));
});

test('band matrix stays close to full spectral integration for the game materials', () => {
  for (const [name, bands] of Object.entries(derived.exemplarBands_RGBU)) for (const [sp, p] of [['dog', dog], ['honeybee', bee]])
    P.receptorCatches(p.catchMatrix, bands).forEach((q, i) => near(q, derived.exemplarCatches[name][sp][i], 0.05, `${name} ${sp} ${i}`));
});

test('white stays white and human reference is untouched', () => {
  for (const p of [dog, bee, human]) P.perceiveColour(p, [1, 1, 1, 1]).forEach(c => near(c, 1, 1e-5));
  assert.deepEqual(P.perceiveColour(human, [0.1, 0.2, 0.3, 0.9]), [0.1, 0.2, 0.3]);
});

const YELLOW = [0.80, 0.56, 0.02];
const flower = (luvp, n = 21) => Array.from({ length: n }, (_, i) =>
  [...YELLOW, P.liguleUv(i / (n - 1), luvp, { base: bee.liguleUvBase, tip: bee.liguleUvTip, edge: bee.liguleUvEdge })]);

test('check 1: twin flowers match for a human and separate for a bee; the pattern follows the map', () => {
  const a = flower(0.33), b = flower(0.78);
  const see = (p, f) => f.map(x => P.perceiveColour(p, x));
  assert.deepEqual(see(human, a), see(human, b));
  assert.deepEqual(see(dog, a), see(dog, b));
  const diff = see(bee, a).map((c, i) => dist(c, see(bee, b)[i]));
  assert.ok(Math.max(...diff) > 0.15, `max difference ${Math.max(...diff)}`);
  const swap = (f, g) => f.map((x, i) => [...x.slice(0, 3), g[i][3]]);
  assert.deepEqual(see(bee, swap(a, b)), see(bee, b));
  assert.deepEqual(see(bee, swap(b, a)), see(bee, a));
});

test('check 1: without UV data the fallback is uniform and invents no marking', () => {
  const seen = flower(0.33).map(x => P.perceiveColour(bee, [...x.slice(0, 3), null]));
  for (const c of seen) assert.deepEqual(c, seen[0]);
  // Purple pixels or brightness must not change the assumed UV.
  const uvOf = rgb => P.receptorCatches([[0, 0, 0, 1]], [...rgb, undefined], bee.uvFallback)[0];
  assert.equal(uvOf([0.6, 0, 0.9]), uvOf([0.1, 0.1, 0.1]));
});

test('check 2: dog model separates blue from yellow and confuses a matched red and green', () => {
  const [S, L] = dog.catchMatrix;
  const blue = P.perceiveColour(dog, [0.05, 0.1, 0.45, 0]), straw = P.perceiveColour(dog, [0.45, 0.35, 0.12, 0]);
  assert.ok(blue[2] > blue[0] * 2 && straw[0] > straw[2] * 2);
  // Brightness-controlled: equal L catch, different S catch, still separated.
  const k = P.receptorCatches([L], [0.05, 0.1, 0.45, 0])[0] / P.receptorCatches([L], [0.45, 0.35, 0.12, 0])[0];
  const strawEq = P.perceiveColour(dog, [0.45 * k, 0.35 * k, 0.12 * k, 0]);
  near(P.receptorCatches([L], [blue[0], blue[1], blue[2], 0])[0], P.receptorCatches([L], [strawEq[0], strawEq[1], strawEq[2], 0])[0], 1e-4);
  assert.ok(dist(blue, strawEq) > 0.2);
  // Red and green with solved equal S and L catches look the same to the dog, not to a human.
  const red = [0.6, 0.1, 0.1, 0], s = P.receptorCatches([S], red)[0], l = P.receptorCatches([L], red)[0], r = 0.1;
  const det = S[1] * L[2] - S[2] * L[1], x = s - S[0] * r, y = l - L[0] * r;
  const green = [r, (x * L[2] - S[2] * y) / det, (S[1] * y - x * L[1]) / det, 0];
  assert.ok(green[1] > 0 && green[2] > 0 && dist(red, green) > 0.4);
  assert.ok(dist(P.perceiveColour(dog, red), P.perceiveColour(dog, green)) < 1e-4);
});

test('check 2: dog display is a metamer, applying it twice changes nothing, and red does not vanish', () => {
  for (const c of [[0.6, 0.1, 0.1, 0], [0.1, 0.3, 0.5, 0], [0.3, 0.3, 0.3, 0]]) {
    const once = P.perceiveColour(dog, c), q0 = P.receptorCatches(dog.catchMatrix, c), q1 = P.receptorCatches(dog.catchMatrix, [...once, 0]);
    q0.forEach((q, i) => near(q, q1[i], 1e-4));
    assert.ok(dist(once, P.perceiveColour(dog, [...once, 0])) < 1e-4);
  }
  assert.ok(P.perceiveColour(dog, [0.6, 0.02, 0.02, 0])[0] > 0.05);
  for (const c of [[1, 0.8, 0, 0], [0, 0, 1, 0]]) P.perceiveColour(dog, c).forEach(x => assert.ok(x >= -1e-9));
});

test('check 2: grating detail depends on visual angle, not on resolution, distance or FOV', () => {
  for (const [p, cpd] of [[dog, 12], [snake, 4.25]]) near(P.gaussianMtf(cpd, p.sigmaDeg), 0.1, 1e-9);
  for (const h of [1080, 1440, 2160]) for (const fov of [40, 60, 90]) {
    const px = P.pixelsPerDegree(h, fov).radial;
    // Blur a grating in pixels, as the shader does, and compare with the angular prediction.
    const sigma = dog.sigmaDeg * px, freq = 3 / px, R = Math.ceil(sigma * 5) + 2;
    let c = 0, w = 0;
    for (let i = -R; i <= R; i++) { const g = Math.exp(-i * i / (2 * sigma * sigma)); c += g * Math.cos(2 * Math.PI * freq * i); w += g; }
    if (sigma > 0.6) near(c / w, P.gaussianMtf(3, dog.sigmaDeg), 0.01, `${h}p ${fov} deg`);
  }
  near(P.visualAngle(0.1, 1), P.visualAngle(0.2, 2), 1e-9);
});

test('check 2: a 1440p screen cannot show full hawk detail, and the limit is reported', () => {
  const d = P.displayLimit(hawk.acuityCpd, 1440, 60);
  assert.ok(d.limited && d.nyquistCpd < 12);
  assert.equal(P.displayLimit(dog.acuityCpd, 2160, 60).limited, false);
});

test('check 2: hawk keeps high contrast and loses faint contrast, more so for fine detail', () => {
  const cs = f => P.contrastSensitivity(f, { peak: hawk.contrastPeak, peakCpd: hawk.contrastPeakCpd, acuityCpd: hawk.acuityCpd });
  near(cs(6.5), 11.7, 1e-9); near(cs(42.8), 1, 1e-9);
  assert.ok(P.contrastGain(0.8, 1 / cs(6)) > 0.98);
  assert.ok(P.contrastGain(0.03, 1 / cs(6)) < 0.15);
  assert.ok(P.contrastGain(0.2, 1 / cs(20)) < P.contrastGain(0.2, 1 / cs(6)));
});

test('bee detection passes through the measured thresholds and rises smoothly', () => {
  for (const t of [bee.detectGreenContrastDeg, bee.detectColourOnlyDeg]) near(P.detectionProbability(t, { thresholdDeg: t }), 0.6, 1e-9);
  let last = 0.5;
  for (let a = 0.5; a < 60; a *= 1.1) { const p = P.detectionProbability(a, { thresholdDeg: 5 }); assert.ok(p >= last && p - last < 0.06); last = p; }
});

test('bee landing slows with distance and still touches down', () => {
  let y = 0.35, t = 0;
  while (y > 0 && t < 10) { y -= P.landingSpeed(y, bee.landingExpansionRate, bee.landingTouchdownSpeed, bee.landingMaxSpeed) / 100; t += 0.01; }
  assert.ok(t > 0.5 && t < 3, `took ${t} s`);
});

// ---- rattlesnake ----
const K = 273.15;
const grid = (tempAt) => { const s = []; for (let az = -60; az <= 60; az += 2) for (let el = -40; el <= 40; el += 2) s.push({ az, el, tempK: tempAt(az, el) }); return s; };
const cue = (s, az = 0, el = 0) => P.thermalCue(az, el, s, snake);
const inDisc = (az, el, d) => Math.hypot(az, el) < d / 2;

test('check 3: a hot surface behind rock adds nothing', () => {
  const rock = { distance: 1, tempK: K + 30 }, hot = { distance: 2, tempK: K + 60 };
  const behind = grid((az, el) => P.visibleSurface(inDisc(az, el, 20) ? [hot, rock] : [rock]).tempK);
  const alone = grid(() => P.visibleSurface([rock]).tempK);
  assert.equal(cue(behind), cue(alone));
  const exposed = grid((az, el) => P.visibleSurface(inDisc(az, el, 20) ? [hot] : [rock]).tempK);
  assert.ok(P.cueStrength(cue(exposed), snake.thresholdK) > 0.9);
});

test('check 3: equal temperatures give no cue; cool and warm targets give opposite signs', () => {
  near(cue(grid(() => K + 30)), 0, 1e-9);
  const target = t => cue(grid((az, el) => (inDisc(az, el, 20) ? t : K + 40)));
  near(target(K + 40), 0, 1e-9);
  assert.ok(target(K + 30) < -0.5 && target(K + 50) > 0.5);
});

test('check 3: smaller and off-axis targets are weaker, and fine thermal texture is lost', () => {
  const size = d => Math.abs(cue(grid((az, el) => (inDisc(az, el, d) ? K + 45 : K + 30))));
  assert.ok(size(6) < size(12) && size(12) < size(24));
  const texture = w => { const s = grid(az => (Math.floor(az / w) % 2 ? K + 45 : K + 30)); let lo = 1e9, hi = -1e9; for (let az = -10; az <= 10; az++) { const c = cue(s, az); lo = Math.min(lo, c); hi = Math.max(hi, c); } return hi - lo; };
  assert.ok(texture(4) < 0.5 && texture(20) > 5, `${texture(4)} ${texture(20)}`);
  assert.ok(P.pitDirectionalGain(80, 12, snake.direction) < P.pitDirectionalGain(20, 12, snake.direction));
  assert.equal(P.pitDirectionalGain(-20, 12, snake.direction), 1);
});

test('check 3: rock cools gradually, never overshoots, and is frame-rate independent', () => {
  const run = dt => { let t = K + 45; for (let i = 0; i < 3600 / dt; i++) { const n = P.stepSurfaceTemperature(t, K + 28, 20, 0, snake.surfaceTau.boulder, dt); assert.ok(n < t && n > K + 28 && t - n < 0.1); t = n; } return t; };
  near(run(1), run(1 / 30), 1e-6);
});

test('presets differ only where declared; Research has no aids', () => {
  assert.equal(hawk.allowInspectionZoom, false);
  assert.ok(P.presetDifferences(PROFILES.honeybee).some(d => d.field === 'blurScale' && d.note));
  assert.throws(() => P.compileProfile(PROFILES.dog, 'nope'), /unknown preset/);
  for (const p of Object.values(PROFILES)) for (const k of Object.keys(p.presets.cinematic)) assert.ok(k in p.presets.research, `${p.id}.${k}`);
});
