import * as THREE from 'three';
import { banded, mesh } from '../render/bands.js';
import { rng, height, lerp } from './terrain-shape.js';
import { windAt } from './wind.js';
import { Build } from './geo.js';
// Helianthus annuus, wild branching form. Head span about 13 cm, disc about 3.6 cm.
let M = null;
export function sunflowerMaterials(T) {
  if (M) return M;
  M = { rays: {}, T };
  M.rayFor = (k) => (M.rays[k] ??= banded(new THREE.MeshStandardMaterial({ roughness: 0.55, side: THREE.DoubleSide }), {
    key: 'ray', uv: 0.1, uniforms: { tP: { value: T.petal.map }, tPN: { value: T.petal.nrm }, tUV: { value: T.uv[k] } }, vpars: 'attribute vec4 aA;', local: 'vT=aA;',
    pars: 'uniform sampler2D tP,tPN,tUV;',
    albedo: /* glsl */`{ vec4 a=texture2D(tP,vUvB); vec3 c=a.rgb*a.rgb; float age=vT.y; c*=.86+.22*vT.x; c=mix(c,vec3(.34,.17,.035),age*smoothstep(.55,1.,vUvB.y+.35*texture2D(tPN,vUvB*vec2(1.,.6)).a)); diffuseColor.rgb=c;
      bTrans=c*vec3(.60,.46,.25)*(1.-.4*age); bRough=.52; bAO=mix(.50,1.,smoothstep(.0,.35,vUvB.y));
      bandUV=texture2D(tUV,vUvB).r; bTransUV=bandUV*.08; }`,
    normal: 'normal=nmapV(normal,-vViewPosition,vUvB,(texture2D(tPN,vUvB).xyz*2.-1.)*vec3(1.4,1.4,1.));',
  }));
  M.plain = banded(new THREE.MeshStandardMaterial({ roughness: 0.6, side: THREE.DoubleSide, vertexColors: true }), {
    key: 'fplain', uv: 0.04, vpars: 'attribute vec4 aA; uniform vec4 uBend;', local: 'vT=aA;', uniforms: { uBend: { value: new THREE.Vector4() } },
    albedo: 'bandUV=vT.y; bTrans=diffuseColor.rgb*vT.z; bAO=vT.w; bRough=.62; diffuseColor.rgb*=.80+.36*vnB(vLP.xy*9000.+vLP.z*7000.);' });
  M.stemFor = () => { const u = { uBend: { value: new THREE.Vector4() } }; const m = banded(new THREE.MeshStandardMaterial({ roughness: 0.6, vertexColors: true, side: THREE.DoubleSide }), {
    key: 'stem', uv: 0.045, uniforms: u, vpars: 'attribute vec4 aA; uniform vec4 uBend;', local: 'vT=aA;', world: 'wp.xyz+=uBend.xyz*aA.x*aA.x;',
    albedo: '{ float st=sin(vUvB.x*6.283*9.)*.5+.5; float n=hash1(floor(vWP*2600.)); diffuseColor.rgb*=.78+.28*st+.10*n; bTrans=diffuseColor.rgb*vT.y; bRough=.58; bAO=mix(.4,1.,smoothstep(0.,.12,vT.x)); }' }); m.userData.bend = u.uBend.value; return m; };
  M.hairFor = () => { const u = { uBend: { value: new THREE.Vector4() } }; const m = banded(new THREE.MeshStandardMaterial({ roughness: 0.35 }), {
    key: 'hair', uv: 0.10, uniforms: u, vpars: 'attribute float aH; uniform vec4 uBend;', world: 'wp.xyz+=uBend.xyz*aH*aH;', albedo: 'diffuseColor.rgb=vec3(.62,.66,.50); bTrans=vec3(.55,.58,.42); bTransUV=.08;' }); m.userData.bend = u.uBend.value; return m; };
  M.leaf = banded(new THREE.MeshStandardMaterial({ roughness: 0.6, side: THREE.DoubleSide }), {
    key: 'sfleaf', uv: 0.04, uniforms: { tL: { value: T.leaf.map }, tLN: { value: T.leaf.nrm } }, pars: 'uniform sampler2D tL,tLN;', vpars: 'attribute vec4 aA;', local: 'vT=aA;',
    albedo: '{ vec4 a=texture2D(tL,vUvB); vec3 c=a.rgb*a.rgb*(.85+.3*vT.x); if(!gl_FrontFacing) c=mix(c,vec3(.16,.22,.10),.55); diffuseColor.rgb=c; bTrans=c*vec3(1.0,1.25,.40); bTransUV=.004; bRough=.68; }',
    normal: 'normal=nmapV(normal,-vViewPosition,vUvB,(texture2D(tLN,vUvB).xyz*2.-1.)*vec3(1.5,1.5,1.));' });
  return M;
}
function rays(b, R, o) {
  const n = o.rays;
  for (let k = 0; k < n; k++) {
    const layer = k % 2, th = (k / n) * Math.PI * 2 + (R() - 0.5) * 0.10, L = o.rayLen * (0.90 + 0.18 * R()) * (layer ? 0.97 : 1), W = L * (0.235 + 0.05 * R()), rx = o.rd * 0.93;
    const pitch = 0.10 + 0.20 * R() - layer * 0.10 + o.droop * 0.6, curl = (R() - 0.35) * 0.55 + o.droop, twist = (R() - 0.5) * 0.5, side = (R() - 0.5) * 0.22, rnd = R(), age = o.age * (0.5 + R()), cup = 0.16 + 0.14 * R(), rip = R() * 6;
    const ct = Math.cos(th), st = Math.sin(th);
    b.grid(8, 18, (u, v) => {
      const x0 = u * 2 - 1; let w = Math.pow(Math.sin(Math.PI * Math.min(0.10 + 0.90 * v, 1) ** 0.82), 0.62); w = v > 0.985 ? w * 0.6 + 0.02 : w; w = Math.max(w, 0.16 * (1 - v));
      const notch = v > 0.93 ? 0.012 * Math.cos(x0 * Math.PI * 2.5) : 0; const tw = twist * v; let x = x0 * W * 0.5 * w, z = Math.abs(x0) ** 1.6 * W * cup * w + Math.sin(v * 9 + rip) * 0.0007 * x0 * v * 2;
      const X = x * Math.cos(tw) - z * Math.sin(tw) + side * L * v * v, Z = x * Math.sin(tw) + z * Math.cos(tw); const s = (v + notch) * L;
      const y = rx + s * Math.cos(pitch) - curl * 0.12 * L * v * v, zz = Z + 0.0025 - layer * 0.0014 + s * Math.sin(0.34 - pitch * 0.6) - (0.30 + curl) * L * v * v;
      return { p: [X * -st + y * ct, X * ct + y * st, zz], a: [rnd, age, 0, 0] };
    });
  }
}
function floretGeo(open, R) {
  const b = new Build();
  if (open) {
    const C = [0.62, 0.30, 0.02], H = 0.0056;
    b.grid(10, 4, (u, v) => { const a = u * 6.2832, lobe = v > 0.75 ? (0.5 + 0.5 * Math.cos(a * 5)) : 1, r = lerp(0.00042, 0.00062, v) + (v > 0.75 ? 0.0011 * (v - 0.75) * 4 * (0.35 + 0.65 * lobe) : 0); return { p: [Math.cos(a) * r, Math.sin(a) * r, H * v * (v > 0.75 ? 0.94 + 0.10 * lobe : 1)], c: v > 0.6 ? [0.82, 0.44, 0.02] : C, a: [0, 0.03, 0.25, 0.25 + 0.75 * v] }; }, { wrapU: true });
    b.tube([[0, 0, H * 0.7], [0, 0, H + 0.0010], [0, 0, H + 0.0021]], (t) => 0.00042 * (1 - 0.15 * t), 6, { c: (t) => [0.055 + 0.05 * t, 0.026 + 0.03 * t, 0.018], a: () => [0, 0.02, 0, 1] });
    for (const s of [-1, 1]) { const pts = []; for (let k = 0; k <= 5; k++) { const t = k / 5, a = t * 3.6; pts.push([s * (0.00012 + 0.00062 * (1 - Math.cos(a)) * 0.9), 0, H + 0.0019 + 0.0010 * Math.sin(a) * 0.9 + 0.0004 * t]); } b.tube(pts, (t) => 0.00017 * (1 - 0.35 * t), 4, { c: () => [0.80, 0.42, 0.03], a: () => [0, 0.05, 0.2, 1] }); }
  } else {
    b.grid(15, 7, (u, v) => { const a = u * 6.2832, lobe = 0.5 + 0.5 * Math.cos(a * 5), k = v > 0.55 ? (v - 0.55) / 0.45 : 0, r = v >= 1 ? 0.00004 : 0.00060 * (0.62 + 0.55 * Math.sin(Math.PI * Math.min(1, 0.15 + v * 0.62))) * (1 - 0.80 * k ** 1.7) * (1 - 0.20 * (1 - lobe) * (0.3 + k)); const t = lerp(0.35, 1.0, lobe); return { p: [Math.cos(a) * r, Math.sin(a) * r, 0.0029 * v + 0.00012 * lobe * k], c: v < 0.5 ? [0.17, 0.17, 0.035] : [lerp(0.30, 0.60, k) * t, lerp(0.21, 0.31, k) * t, 0.022], a: [0, 0.03, 0.22, 0.25 + 0.75 * v] }; }, { wrapU: true });
    // chaffy bract that wraps each young floret
    b.grid(4, 4, (u, v) => { const a = (u - 0.5) * 2.4 + 3.14, r = 0.00078 * (1 - 0.35 * v * v), w = 1 - v * v * 0.9; const q = 3.14 + (a - 3.14) * w; return { p: [Math.cos(q) * r, Math.sin(q) * r, 0.0033 * v], c: [lerp(0.10, 0.24, v), lerp(0.13, 0.17, v), 0.04], a: [0, 0.03, 0.5, 0.3 + 0.7 * v] }; });
  }
  return b.geometry();
}
let florets = null, pollenGeo = null;
export function makeHead(T, o) {
  const m = sunflowerMaterials(T), R = rng(o.seed), g = new THREE.Group(); o = { rays: 27, rayLen: 0.049, rd: 0.0185, droop: 0, age: 0.05, uv: 'small', hero: true, ...o };
  florets ??= { open: floretGeo(true, R), bud: floretGeo(false, R) };
  const b = new Build(); rays(b, R, o); const ray = mesh(b.geometry(), m.rayFor(o.uv)); g.add(ray); g.userData.ray = ray;
  // receptacle and bracts
  const back = new Build(); const G = [0.105, 0.17, 0.045];
  back.grid(28, 8, (u, v) => { const a = u * 6.2832, t = v * 1.45, r = v < 0.2 ? lerp(0.0045, 0.012, v / 0.2) : lerp(0.012, o.rd, Math.sin((v - 0.2) / 0.8 * 1.57)); return { p: [Math.cos(a) * r, Math.sin(a) * r, lerp(-0.021, -0.0005, v)], c: G, a: [0, 0.04, 0, 0.8] }; }, { wrapU: true });
  back.grid(28, 4, (u, v) => { const a = u * 6.2832, r = o.rd * v; return { p: [Math.cos(a) * r, Math.sin(a) * r, 0.0034 * (1 - v * v) - 0.0005], n: [0, 0, 1], c: [0.05, 0.05, 0.015], a: [0, 0.02, 0, 0.25] }; });
  for (let k = 0; k < 34; k++) { const a = k * 2.399963, row = k % 2, L = 0.021 + 0.011 * R(), w = 0.0085, c = Math.cos(a), s = Math.sin(a), cu = 0.25 + 0.5 * R(), sh = 0.85 + 0.35 * R();
    back.grid(4, 8, (u, v) => { const x = (u * 2 - 1) * w * 0.5 * Math.pow(1 - v, 0.75) * (0.8 + 0.8 * v * (1 - v)), y = o.rd * 0.72 + L * v * 0.82, z = -0.0085 - row * 0.002 + L * 0.42 * v - cu * L * v * v - Math.abs(u - 0.5) * 0.002; return { p: [x * -s + y * c, x * c + y * s, z], c: [G[0] * sh, G[1] * sh, G[2] * sh], a: [0, 0.04, 0.6, 0.9] }; }); }
  g.add(mesh(back.geometry(), m.plain));
  // disc florets on a golden-angle spiral
  const N = o.hero ? 400 : 230, c = o.rd / Math.sqrt(N), dm = new THREE.Object3D(), col = new THREE.Color(), openList = [], budList = [];
  for (let k = 0; k < N; k++) { const r = c * Math.sqrt(k + 0.5), a = k * 2.399963, f = r / o.rd; (f > 0.60 && f < 0.93 ? openList : budList).push([Math.cos(a) * r, Math.sin(a) * r, f, a]); }
  for (const [list, geo, open] of [[openList, florets.open, true], [budList, florets.bud, false]]) {
    const im = mesh(geo, m.plain, { instances: list.length });
    list.forEach(([x, y, f, a], i) => { const z = 0.0034 * (1 - f * f) - 0.0008; const tilt = f * 0.42; dm.position.set(x, y, z); dm.up.set(0, 1, 0); dm.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(Math.cos(a) * tilt + (R() - 0.5) * 0.14, Math.sin(a) * tilt + (R() - 0.5) * 0.14, 1).normalize()); dm.rotateZ(R() * 6.28); const s = open ? 0.82 + 0.35 * R() : (f > 0.9 ? 0.7 : 0.72 + 0.55 * f + 0.1 * R()) * (c / 0.00092); dm.scale.setScalar(s); dm.updateMatrix(); im.setMatrixAt(i, dm.matrix); const t = 0.8 + 0.35 * R(); if (open) col.setRGB(t, t, t); else col.setRGB(t * (0.75 + f), t * (1.05 + 0.2 * f), t); im.setColorAt(i, col); });
    im.frustumCulled = false; g.add(im);
  }
  // Pollen: spiny grains, drawn at 38 micrometres. Only visible at landing distance.
  if (o.hero) {
    if (!pollenGeo) { const pb = new Build(), base = new THREE.IcosahedronGeometry(1, 1), P = base.attributes.position; for (let i = 0; i < P.count; i++) pb.vert([P.getX(i), P.getY(i), P.getZ(i)], [P.getX(i), P.getY(i), P.getZ(i)], 0, 0, [0.95, 0.60, 0.05], [0, 0.03, 0.3, 1]); for (let i = 0; i < P.count; i++) pb.i.push(i); const seen = new Set(); for (let i = 0; i < P.count; i++) { const d = new THREE.Vector3().fromBufferAttribute(P, i), k = d.toArray().map((q) => q.toFixed(2)).join(); if (seen.has(k)) continue; seen.add(k); const t = new THREE.Vector3(d.y, d.z, -d.x).cross(d).normalize().multiplyScalar(0.13), t2 = t.clone().cross(d); const cc = [1.0, 0.72, 0.12], aa = [0, 0.03, 0.3, 1]; const q = [t, t2.clone().sub(t.clone().multiplyScalar(0.5)), t2.clone().negate().sub(t.clone().multiplyScalar(0.5))].map((e) => pb.vert(e.add(d).toArray(), d.toArray(), 0, 0, cc, aa)); const tip = pb.vert(d.clone().multiplyScalar(1.42).toArray(), d.toArray(), 0, 0, cc, aa); pb.i.push(q[0], q[1], tip, q[1], q[2], tip, q[2], q[0], tip); } pollenGeo = pb.geometry(); }
    const n = 2600, im = mesh(pollenGeo, m.plain, { instances: n, cast: false });
    for (let i = 0; i < n; i++) { const [x, y, f, a] = openList[Math.floor(R() * openList.length)], th = R() * 6.283, tall = 0.0034 * (1 - f * f) + (R() < 0.7 ? 0.0053 + 0.0021 * R() : 0.0045 * R()); const tilt = f * 0.42; const r = R() < 0.7 ? 0.00047 : 0.0008; dm.position.set(x + Math.cos(a) * tilt * tall * 0.9 + Math.cos(th) * r, y + Math.sin(a) * tilt * tall * 0.9 + Math.sin(th) * r, tall); dm.rotation.set(R() * 6, R() * 6, 0); dm.scale.setScalar(0.0000165 + 0.000004 * R()); dm.updateMatrix(); im.setMatrixAt(i, dm.matrix); im.setColorAt(i, col.setRGB(1, 1, 1)); }
    im.visible = false; im.frustumCulled = false; g.add(im); g.userData.pollen = im;
  }
  g.userData.opts = o; return g;
}
function leafGeo(seed, S) {
  const R = rng(seed), b = new Build(), fold = 0.22 + 0.2 * R(), arch = 0.35 + 0.5 * R(), rnd = R(), wav = R() * 6;
  b.grid(18, 22, (u, v) => { const x0 = u * 2 - 1; const t = v; let w = 0.40 * Math.pow(Math.sin(Math.PI * Math.pow(Math.min(t * 0.965 + 0.035, 1), 0.58)), 0.85); const ser = 1 + 0.045 * (Math.abs(((t * 15) % 1) - 0.5) * 2 - 0.5) * (t < 0.95 ? 1 : 0); w *= ser; const lobe = Math.abs(x0) * 0.12 * Math.max(0, 1 - t * 5);
    const x = x0 * w * S, y = (t - lobe) * S; const z = Math.abs(x0) * w * S * fold - arch * S * 0.5 * t * t + 0.018 * S * Math.sin(t * 14 + wav + x0 * 2) * Math.abs(x0); return { p: [x, y, z], u: 0.5 + x0 * 0.5 * Math.max(w / 0.40, 0.06), v: t, a: [rnd, 0, 0, 0] }; });
  return b.geometry();
}
export class Sunflower {
  // spec: base [x,z], head [x,y,z] relative to the base, face [yawDeg, pitchDeg], uv, seed, leaves
  constructor(T, spec) {
    this.spec = spec; const m = sunflowerMaterials(T), R = rng(spec.seed * 31 + 7); const g = (this.group = new THREE.Group()); const [bx, bz] = spec.base; this.base = new THREE.Vector3(bx, height(bx, bz) - 0.01, bz); g.position.copy(this.base);
    const yaw = (spec.face[0] * Math.PI) / 180, pit = (spec.face[1] * Math.PI) / 180; this.restN = new THREE.Vector3(Math.sin(yaw) * Math.cos(pit), Math.sin(pit), Math.cos(yaw) * Math.cos(pit));
    const H = new THREE.Vector3(...spec.head), n = this.restN; this.H = H.y; const attach = H.clone().addScaledVector(n, -0.020), neck = H.clone().addScaledVector(n, -0.058).add(new THREE.Vector3(0, -0.028, 0));
    const c = new THREE.CatmullRomCurve3([new THREE.Vector3(), new THREE.Vector3(H.x * 0.10 - n.x * 0.02, H.y * 0.33, H.z * 0.1), new THREE.Vector3(neck.x * 0.55 - n.x * 0.02, H.y * 0.68, neck.z * 0.6 - n.z * 0.02), neck, attach], false, 'centripetal');
    this.curve = c; const pts = c.getPoints(44).map((p) => p.toArray()); const r0 = spec.r0 ?? 0.0062, r1 = 0.0036; const sb = new Build(); const maxY = H.y;
    const rad = (t) => lerp(r0, r1, Math.min(1, t * 1.1)) + (t > 0.93 ? (t - 0.93) * 0.03 : 0); this.rad = rad;
    const frac = (y) => Math.min(1, Math.max(0, y / maxY)); sb.tube(pts, rad, 14, { vScale: 60, c: (t) => [lerp(0.13, 0.115, t) + 0.05 * (1 - t), 0.165, 0.045], a: (t) => { const p = pts[Math.round(t * 44)]; return [frac(p[1]), 0.05, 0, 0]; } });
    const sm = m.stemFor(), hm = m.hairFor(); this.bends = [sm.userData.bend, hm.userData.bend]; const stem = mesh(sb.geometry(), sm); stem.frustumCulled = false; g.add(stem);
    this.leaves = []; const nl = spec.leaves ?? 7;
    for (let k = 0; k < nl; k++) { const t = 0.14 + (0.52 * k) / nl + 0.03 * R(), p = c.getPoint(t), a = k * 2.4 + spec.seed + R() * 0.5, S = (spec.leafSize ?? 0.125) * (0.65 + 0.5 * Math.sin(Math.PI * (0.25 + 0.6 * k / nl))) * (0.85 + 0.3 * R()); const lg = new THREE.Group(); const L = 0.035 + 0.03 * R(), el = 0.65 + 0.3 * R(); const pet = new Build(); const e = [0, L * Math.cos(el), L * Math.sin(el)]; pet.tube([[0, 0, 0], [0, L * 0.4, L * 0.5 * Math.sin(el)], e], (q) => 0.0017 - 0.0006 * q, 7, { c: () => [0.13, 0.18, 0.05], a: () => [0, 0.04, 0.1, 1] }); lg.add(mesh(pet.geometry(), m.plain)); const lf = mesh(leafGeo(spec.seed * 13 + k, S), m.leaf); lf.position.set(...e); lf.rotation.x = 0.12 - 0.5 * R(); lg.add(lf);
      const inner = new THREE.Group(); inner.add(lg); inner.rotation.set(0, 0, 0); const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0)); lg.quaternion.copy(q); inner.rotation.y = a; inner.position.copy(p); g.add(inner); this.leaves.push({ g: inner, p: p.clone(), f: frac(p.y), a, S, L, seed: R() * 6, tip: null, lf }); }
    // Hairs, planted on the stem surface
    const nh = spec.hairs ?? 1500; if (nh) { const hb = new THREE.ConeGeometry(0.000045, 1, 3, 1, true); hb.translate(0, 0.5, 0); hb.setAttribute('aH', new THREE.InstancedBufferAttribute(new Float32Array(nh), 1)); const im = mesh(hb, hm, { instances: nh, cast: false }), d = new THREE.Object3D(); const up = new THREE.Vector3(0, 1, 0);
      for (let i = 0; i < nh; i++) { const t = 0.02 + 0.97 * R(), p = c.getPoint(t), tan = c.getTangent(t), a = R() * 6.283; const s = new THREE.Vector3(Math.cos(a), 0, Math.sin(a)); s.addScaledVector(tan, -s.dot(tan)).normalize(); d.position.copy(p).addScaledVector(s, rad(t) * 0.97); d.quaternion.setFromUnitVectors(up, s.clone().addScaledVector(tan, (R() - 0.35) * 0.8).normalize()); d.scale.set(1, 0.0011 + 0.0019 * R(), 1); d.updateMatrix(); im.setMatrixAt(i, d.matrix); hb.attributes.aH.setX(i, frac(p.y)); } im.frustumCulled = false; g.add(im); this.hairs = im; }
    this.head = makeHead(T, { seed: spec.seed, uv: spec.uv, hero: spec.hero ?? true, ...spec.headOpts }); g.add(this.head); this.headPos = H; this.q0 = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), n); this.head.quaternion.copy(this.q0); this.head.position.copy(H);
    this.rd = this.head.userData.opts.rd; this.radius = this.rd + this.head.userData.opts.rayLen; this.bend = new THREE.Vector3(); this.kick = new THREE.Vector3(); this.kickV = new THREE.Vector3();
    this.centre = new THREE.Vector3(); this.normal = new THREE.Vector3(); this.uv = spec.uv; this.update(0);
  }
  setUV(k, T) { this.uv = k; this.head.userData.ray.material = sunflowerMaterials(T).rayFor(k); }
  update(t, dt = 0) {
    const w = windAt(this.base.x, this.base.z, t), H = this.H;
    if (dt > 0) { // small spring so a landing bee moves the flower
      this.kickV.addScaledVector(this.kick, -90 * dt).multiplyScalar(Math.exp(-2.6 * dt)); this.kick.addScaledVector(this.kickV, dt); }
    this.bend.set(w[0] * 0.040 * H, 0, w[1] * 0.040 * H).add(this.kick); this.bend.y = -this.bend.lengthSq() / (2 * H);
    for (const b of this.bends) b.set(this.bend.x, this.bend.y, this.bend.z, 0);
    this.head.position.copy(this.headPos).add(this.bend); const ax = new THREE.Vector3(this.bend.z, 0, -this.bend.x), l = ax.length(); this.head.quaternion.copy(this.q0); if (l > 1e-7) this.head.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(ax.divideScalar(l), Math.min(0.4, (1.7 * l) / H)));
    for (const L of this.leaves) { L.g.position.copy(L.p).addScaledVector(this.bend, L.f * L.f); const f = windAt(this.base.x + L.p.x * 3 + L.seed, this.base.z, t * 1.15); L.g.rotation.set(0.10 * f[1] - 0.05, L.a, 0.12 * f[0]); }
    this.group.updateMatrixWorld(true); this.centre.setFromMatrixPosition(this.head.matrixWorld); this.normal.set(0, 0, 1).applyQuaternion(this.head.quaternion);
  }
  // closest stem point to p, for collision
  stemHit(p, r) { const y = p.y - this.base.y; if (y < -0.02 || y > this.H + 0.02) return null; let best = null, bd = 1e9; for (let i = 0; i <= 40; i++) { const q = (this.pts ??= this.curve.getPoints(40))[i], f = Math.min(1, Math.max(0, q.y / this.H)) ** 2; const dx = this.base.x + q.x + this.bend.x * f - p.x, dy = this.base.y + q.y - p.y, dz = this.base.z + q.z + this.bend.z * f - p.z, d = dx * dx + dy * dy + dz * dz; if (d < bd) { bd = d; best = [dx, dy, dz]; } } const d = Math.sqrt(bd); return d < r + 0.006 ? { d, n: new THREE.Vector3(-best[0], -best[1], -best[2]).normalize(), depth: r + 0.006 - d } : null; }
}
