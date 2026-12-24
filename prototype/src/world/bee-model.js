import * as THREE from 'three';
import { banded, mesh } from '../render/bands.js';
import { Build } from './geo.js';
import { rng, lerp } from './terrain-shape.js';
// Worker honeybee, 13 mm long, facing +Z. Also supplies the player's own forelegs and antennae.
let mat, fur, wing;
function mats() {
  mat ??= banded(new THREE.MeshStandardMaterial({ roughness: 0.42, vertexColors: true, side: THREE.DoubleSide }), { key: 'beeb', uv: 0.03 });
  fur ??= banded(new THREE.MeshStandardMaterial({ roughness: 0.7 }), { key: 'beef', uv: 0.05, albedo: 'bTrans=diffuseColor.rgb*.7;' });
  wing ??= banded(new THREE.MeshStandardMaterial({ roughness: 0.18, side: THREE.DoubleSide }), { key: 'beew', uv: 0.2, albedo: '{ float vv=step(.93,abs(sin(vUvB.x*14.+vUvB.y*3.)))+step(.95,abs(sin(vUvB.y*9.))); if(vv<.5 && fract(dot(floor(gl_FragCoord.xy),vec2(.7548,.5698)))>.34) discard; diffuseColor.rgb=mix(vec3(.42,.40,.36),vec3(.10,.06,.03),min(vv,1.)); bTrans=vec3(.35); }' });
  return { mat, fur, wing };
}
const ell = (b, c, r, colr, nu = 20, nv = 14) => b.grid(nu, nv, (u, v) => { const a = u * 6.2832, e = (v - 0.5) * Math.PI; const n = [Math.cos(a) * Math.cos(e), Math.sin(a) * Math.cos(e), Math.sin(e)]; return { p: [c[0] + n[0] * r[0], c[1] + n[1] * r[1], c[2] + n[2] * r[2]], n: [n[0] / r[0], n[1] / r[1], n[2] / r[2]].map((x, _, q) => x / Math.hypot(...q)), c: colr(v, n) }; }, { wrapU: true });
const D = [0.028, 0.017, 0.010], AMB = [0.36, 0.165, 0.035];
export function makeBee() {
  const m = mats(), g = new THREE.Group(), b = new Build(), mm = 0.001;
  ell(b, [0, 0, 0], [2.0 * mm, 1.9 * mm, 2.2 * mm], () => D); ell(b, [0, -0.35 * mm, 3.1 * mm], [1.85 * mm, 1.6 * mm, 1.05 * mm], () => D);
  for (const s of [-1, 1]) ell(b, [s * 1.45 * mm, -0.2 * mm, 3.1 * mm], [0.62 * mm, 1.35 * mm, 0.85 * mm], () => [0.012, 0.009, 0.008]);
  ell(b, [0, -0.7 * mm, -5.0 * mm], [2.25 * mm, 2.0 * mm, 3.9 * mm], (v) => { const k = (1 - v) * 6.4; const f = k % 1; return k < 0.6 ? D : f < 0.52 && k < 5 ? AMB : D; }, 26, 60);
  for (const s of [-1, 1]) { for (const [z, sp, back] of [[1.2, 2.6, 1.4], [0, 3.2, 0], [-1.1, 3.0, -2.4]]) b.tube([[s * 1.2 * mm, -1.4 * mm, z * mm], [s * sp * mm, -1.2 * mm, (z + back * 0.3) * mm], [s * (sp + 0.6) * mm, -3.2 * mm, (z + back * 0.7) * mm], [s * (sp + 0.4) * mm, -4.6 * mm, (z + back) * mm]], (t) => (0.30 - 0.18 * t) * mm, 6, { c: () => D }); b.tube([[s * 0.4 * mm, 0.4 * mm, 4.0 * mm], [s * 0.9 * mm, 1.1 * mm, 5.1 * mm], [s * 1.4 * mm, 0.2 * mm, 6.6 * mm]], () => 0.11 * mm, 6, { c: () => D }); }
  g.add(mesh(b.geometry(), m.mat));
  const R = rng(4), n = 1500, h = new THREE.ConeGeometry(0.00004, 1, 3, 1, true); h.translate(0, 0.5, 0); const im = mesh(h, m.fur, { instances: n, cast: false }), d = new THREE.Object3D(), c = new THREE.Color(), up = new THREE.Vector3(0, 1, 0); for (let i = 0; i < n; i++) { const a = R() * 6.283, z = R() * 2 - 1, s = Math.sqrt(1 - z * z), v = new THREE.Vector3(s * Math.cos(a), s * Math.sin(a), z); const ab = R() < 0.25; if (ab) d.position.set(v.x * 2.1 * mm, -0.7 * mm + v.y * 1.9 * mm, -5 * mm + v.z * 3.7 * mm); else d.position.set(v.x * 1.9 * mm, v.y * 1.8 * mm, v.z * 2.1 * mm); d.quaternion.setFromUnitVectors(up, v.add(new THREE.Vector3((R() - 0.5) * 0.6, (R() - 0.5) * 0.6, -0.3)).normalize()); d.scale.set(1, (ab ? 0.4 : 0.8 + 0.5 * R()) * mm, 1); d.updateMatrix(); im.setMatrixAt(i, d.matrix); im.setColorAt(i, c.setRGB(0.40 + 0.2 * R(), 0.25 + 0.1 * R(), 0.09)); } g.add(im);
  g.userData.wings = []; for (const s of [-1, 1]) for (const f of [0, 1]) { const w = new Build(), L = (f ? 6.2 : 8.8) * mm, W = (f ? 2.3 : 3.0) * mm; w.grid(6, 12, (u, v) => { const wd = Math.pow(Math.sin(Math.PI * (0.06 + 0.90 * Math.pow(v, 0.8))), 0.6); return { p: [s * L * v, 0.0001 * Math.sin(v * 8), (0.35 - u) * W * wd - (f ? 1.2 * mm : 0) - v * v * 1.2 * mm] }; }); const wm = mesh(w.geometry(), m.wing, { cast: false }); wm.position.set(s * 0.9 * mm, 1.35 * mm, 0.4 * mm); g.add(wm); g.userData.wings.push([wm, s, f]); }
  g.userData.pose = (t, flying) => { for (const [w, s, f] of g.userData.wings) { if (flying) { w.rotation.set(0, 0, s * (0.25 + 0.95 * Math.sin(t * 230 * 6.2832 * 0.137 + f * 0.3))); } else w.rotation.set(0.10, s * (1.15 + 0.12 * f), s * 0.10); } }; return g;
}
export function makeBeeOwnBody() {
  // Seen from between the eyes: antennae above, forelegs below when settled. Camera space, -Z forward.
  const m = mats(), g = new THREE.Group(), mm = 0.001, legs = new THREE.Group(), ant = new THREE.Group();
  for (const s of [-1, 1]) { const b = new Build(); const pts = [], N = 26; for (let k = 0; k <= N; k++) { const t = k / N; pts.push([s * (1.5 + 1.6 * t - 0.35 * t * t) * mm, (1.15 + 1.15 * Math.sin(t * 2.0) - 0.8 * t * t) * mm, (-1.9 - 3.6 * t) * mm]); } b.tube(pts, (t) => (0.085 + 0.012 * Math.abs(Math.sin(t * 34))) * mm, 8, { c: () => [0.05, 0.030, 0.017] }); const a = new THREE.Group(); a.add(mesh(b.geometry(), m.mat, { cast: false })); ant.add(a); 
    const l = new Build(); l.tube([[s * 2.6 * mm, -4.4 * mm, -0.6 * mm], [s * 2.5 * mm, -3.2 * mm, -2.5 * mm], [s * 2.1 * mm, -3.25 * mm, -3.6 * mm], [s * 1.7 * mm, -4.3 * mm, -4.9 * mm], [s * 1.6 * mm, -4.9 * mm, -5.6 * mm]], (t) => (0.26 - 0.17 * t) * mm, 9, { c: () => D }); const R = rng(5 + s), H = new Build(); for (let i = 0; i < 150; i++) { const t = R(), a2 = R() * 6.28; const base = [lerp(2.6, 1.6, t) * s * mm, (t < 0.35 ? lerp(-4.4, -3.2, t / 0.35) : lerp(-3.2, -4.8, (t - 0.35) / 0.65)) * mm, lerp(-0.6, -5.4, t) * mm], L = 0.55 * mm; H.tube([base, [base[0] + Math.cos(a2) * L, base[1] + Math.sin(a2) * L, base[2] - 0.35 * L]], (q) => 0.022 * mm * (1 - q * 0.8), 3, { c: () => [0.45, 0.30, 0.11] }); } l.add(H); legs.add(mesh(l.geometry(), m.mat, { cast: false })); }
  g.add(ant, legs); g.userData = { ant, legs }; return g;
}
export function makeDogMuzzle() {
  const b = new Build(); const furC = [0.20, 0.115, 0.052];
  b.grid(22, 18, (u, v) => { const a = Math.PI * u, w = lerp(0.045, 0.020, Math.pow(v, 0.8)), h = lerp(0.036, 0.017, v); return { p: [Math.cos(a) * w, -0.098 + Math.sin(a) * h - 0.012 * v, -0.055 - 0.105 * v], c: furC.map((x) => x * (0.8 + 0.4 * Math.abs(Math.cos(a)))) }; });
  ell(b, [0, -0.099, -0.166], [0.0155, 0.0125, 0.0105], () => [0.012, 0.010, 0.010]);
  const R = rng(3); for (let i = 0; i < 2600; i++) { const u = R(), v = R() * 0.93, a = Math.PI * u, w = lerp(0.045, 0.020, Math.pow(v, 0.8)), h = lerp(0.036, 0.017, v), p = [Math.cos(a) * w, -0.098 + Math.sin(a) * h - 0.012 * v, -0.055 - 0.105 * v], L = 0.006 + 0.004 * R(), k = 0.7 + 0.8 * R(), n = [Math.cos(a), Math.sin(a), 0]; const i0 = b.vert([p[0] - 0.0004, p[1], p[2]], n, 0, 0, furC), i1 = b.vert([p[0] + 0.0004, p[1], p[2]], n, 0, 0, furC), i2 = b.vert([p[0] + n[0] * 0.0022, p[1] + n[1] * 0.0022, p[2] + L], n, 0, 0, furC.map((x) => x * k * 1.4)); b.i.push(i0, i1, i2); }
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) b.tube([[s * 0.021, -0.104 - i * 0.0012, -0.145 + i * 0.005], [s * 0.05, -0.100 - i * 0.004, -0.150 + i * 0.010], [s * 0.078, -0.104 - i * 0.008, -0.140 + i * 0.016]], (t) => 0.00035 * (1 - 0.8 * t), 4, { c: () => [0.35, 0.33, 0.30] });
  const g = new THREE.Group(); g.add(mesh(b.geometry(), mats().mat, { cast: false })); return g;
}
