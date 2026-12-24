// Pure perception maths. No rendering imports, so node can test it directly.

// CIE D65 relative spectral power, 300-700 nm every 20 nm.
const D65 = [0.03, 20.2, 39.9, 46.6, 50.0, 82.8, 93.4, 104.9, 117.8, 115.9, 109.4, 104.8, 104.4, 100, 95.8, 90.0, 87.7, 83.7, 80.2, 78.3, 71.6];
export const BANDS = ['R', 'G', 'B', 'UV']; // order of the RGBA render target

export function daylight(nm) {
  const t = Math.min(Math.max((nm - 300) / 20, 0), 20);
  const i = Math.min(Math.floor(t), 19);
  return D65[i] + (D65[i + 1] - D65[i]) * (t - i);
}

// Govardovskii et al. 2000 A1 visual pigment template (alpha and beta bands).
export function pigment(nm, peak) {
  const x = peak / nm;
  const a = 0.8795 + 0.0459 * Math.exp(-((peak - 300) ** 2) / 11940);
  const alpha = 1 / (Math.exp(69.7 * (a - x)) + Math.exp(28 * (0.922 - x)) + Math.exp(-14.9 * (1.104 - x)) + 0.674);
  // The beta peak falls below 300 nm for short pigments, where the template is not defined.
  if (peak < 400) return alpha;
  const lb = 189 + 0.315 * peak;
  const b = -40.5 + 0.195 * peak;
  return alpha + 0.26 * Math.exp(-(((nm - lb) / b) ** 2));
}

// Smooth band shapes that sum to one everywhere from 300 to 700 nm.
export function bandShape(nm, bands) {
  const e = bands.edges_nm, w = bands.transition_nm;
  const up = (c) => { const t = Math.min(Math.max((nm - c + w) / (2 * w), 0), 1); return t * t * (3 - 2 * t); };
  const u1 = up(e.UV[1]), u2 = up(e.B[1]), u3 = up(e.G[1]);
  return { UV: 1 - u1, B: u1 * (1 - u2), G: u2 * (1 - u3), R: u3 };
}

// Weights that take four-band radiance (R,G,B,UV) to one receptor's quantum catch,
// normalised so a white reflector in neutral daylight gives 1.
export function receptorWeights(peak, bands, step = 2) {
  const sum = { R: 0, G: 0, B: 0, UV: 0 };
  let total = 0;
  for (let nm = 300; nm <= 700; nm += step) {
    const q = pigment(nm, peak) * daylight(nm) * nm;
    const s = bandShape(nm, bands);
    for (const k of BANDS) sum[k] += q * s[k];
    total += q;
  }
  return BANDS.map((k) => sum[k] / total);
}

// Response gain of von Kries adaptation toward the background, 0 = none, 1 = complete.
// The gain is scaled so the most weakly lit receptor is not pushed past the others' average.
export function adaptationGains(rows, background, amount) {
  const bg = BANDS.map((k) => background[k]);
  const q = rows.map((r) => r.reduce((a, w, i) => a + w * bg[i], 0));
  const ref = Math.exp(q.reduce((a, v) => a + Math.log(v), 0) / q.length);
  return q.map((v) => (ref / v) ** amount);
}

// 3 rows of 4 weights: display R, G, B from scene R, G, B, UV.
export function displayMatrix(name, profiles) {
  const sp = profiles.species[name];
  if (name === 'human') return [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0]];
  const nm = sp.receptors_nm;
  if (name === 'dog') {
    // A dog lens passes some ultraviolet, but no canine UV data is modelled here: drop that band and renormalise.
    const f = (p) => { const w = receptorWeights(p, profiles.bands); w[3] = 0; const s = w[0] + w[1] + w[2]; return w.map((v) => v / s); };
    const L = f(nm.L), S = f(nm.S);
    return [L, L, S];
  }
  if (name === 'bee') {
    const rows = [nm.G, nm.B, nm.UV].map((p) => receptorWeights(p, profiles.bands));
    const g = adaptationGains(rows, profiles.adaptationBackground, sp.adaptation);
    return rows.map((r, i) => r.map((v) => v * g[i]));
  }
  throw new Error('No display mapping for ' + name);
}

export const applyMatrix = (m, v) => m.map((r) => r.reduce((a, w, i) => a + w * v[i], 0));

// Gaussian sigma, in degrees of visual angle.
export function detailSigmaDeg(d) {
  if (!d) return 0;
  if (d.kind === 'acceptance_deg') return d.value / 2.35482;
  // cutoff: contrast of a full-contrast grating falls to 5% at the stated cycles per degree.
  if (d.kind === 'cutoff_cpd') return Math.sqrt(Math.log(20) / (2 * Math.PI ** 2)) / d.value;
  throw new Error('Unknown detail kind ' + d.kind);
}
export const gratingContrast = (cpd, sigmaDeg) => Math.exp(-2 * (Math.PI * sigmaDeg * cpd) ** 2);
export const focalPixels = (heightPx, vfovDeg) => heightPx / (2 * Math.tan((vfovDeg * Math.PI) / 360));
export const sigmaPixels = (sigmaDeg, heightPx, vfovDeg) => (sigmaDeg * Math.PI / 180) * focalPixels(heightPx, vfovDeg);

// Plan the blur: how many halvings, then the sigma left to apply at that size.
export function blurPlan(sigmaPx, maxTapSigma = 2.6) {
  if (sigmaPx < 0.3) return { level: 0, sigma: 0 };
  let level = 0, s = sigmaPx;
  while (s > maxTapSigma && level < 5) { s /= 2; level++; }
  // Each 2x2 box halving already adds variance: 1/4 px^2 at the finer scale.
  let v = sigmaPx * sigmaPx;
  for (let i = 0; i < level; i++) v -= 0.25 * 4 ** i;
  return { level, sigma: Math.sqrt(Math.max(v, 0.01)) / 2 ** level };
}
