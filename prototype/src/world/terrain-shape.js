// Shape of the land. Shared by physics, placement and the mesh. Metres. +y up.
export function hash2(x, y) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export function noise(x, y) {
  const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j;
  const u = f * f * f * (f * (f * 6 - 15) + 10), v = g * g * g * (g * (g * 6 - 15) + 10);
  const a = hash2(i, j), b = hash2(i + 1, j), c = hash2(i, j + 1), d = hash2(i + 1, j + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x, y, o = 4) {
  let s = 0, a = 0.5;
  for (let i = 0; i < o; i++) { s += a * noise(x, y); x = x * 2.03 + 17.1; y = y * 2.03 + 9.7; a *= 0.5; }
  return s;
}
export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const clamp = (x, a = 0, b = 1) => Math.min(Math.max(x, a), b);
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const lerp = (a, b, t) => a + (b - a) * t;

export const WATER_Y = -0.655;
export const washCentre = (x) => -3.1 + 0.55 * Math.sin(x * 0.31 + 0.4) + 1.5 * Math.sin(x * 0.07) - 1.5 * Math.sin(0.0);
export function washProfile(x, z) {
  const c = washCentre(x), half = 2.15 + 0.35 * Math.sin(x * 0.5 + 2);
  const d = Math.abs(z - c) + 0.35 * (fbm(x * 0.9, z * 0.9, 3) - 0.45);
  return 1 - smooth(half - 0.75, half + 0.3, d); // 1 in the bed, 0 on the flat
}
export function height(x, z) {
  const w = washProfile(x, z);
  const r = Math.hypot(x, z);
  let h = 0.16 * (fbm(x * 0.28 + 4, z * 0.28, 4) - 0.47) + 0.035 * (fbm(x * 1.7, z * 1.7 + 8, 3) - 0.45);
  h += 0.010 * (fbm(x * 8, z * 8, 3) - 0.45);
  // Bed: braided channels and small bars
  const bed = -0.60 + 0.12 * (fbm(x * 0.55 + 30, z * 1.1, 3) - 0.48) + 0.035 * Math.sin((z + 0.35 * Math.sin(x * 1.3)) * 7 + 2 * fbm(x, z, 2));
  h = h * (1 - w) + bed * w;
  // Rising slope beyond the wash, and gentle distance undulation
  h += 0.045 * Math.max(0, -z - 7) + 1.8 * smooth(25, 120, r) * (fbm(x * 0.02, z * 0.02 + 5, 3) - 0.35);
  return h;
}
export function normalAt(x, z, e = 0.02) {
  const hx = height(x + e, z) - height(x - e, z), hz = height(x, z + e) - height(x, z - e);
  const n = [-hx, 2 * e, -hz], l = Math.hypot(...n);
  return n.map((v) => v / l);
}
