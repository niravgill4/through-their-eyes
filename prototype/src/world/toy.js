import * as THREE from 'three';
import { banded, mesh } from '../render/bands.js';
import { rng, height } from './terrain-shape.js';
import { bakeImage } from '../render/textures.js';
import { Build } from './geo.js';
// A canvas retrieving dummy: 24 cm long, 7 cm across, hand stitched along one seam with coarse twine.
export const TOY = { len: 0.24, r: 0.034 };
const TW = Math.PI * 2;
function radius(t) { const e = Math.min(t, 1 - t); return TOY.r * Math.pow(Math.min(1, e / 0.085), 0.42) * (1 + 0.035 * Math.sin(t * 9 + 1) - 0.05 * Math.sin(Math.PI * t)); }
function surfaceAt(t, a, lift = 0) { const r = radius(t) * (1 + 0.022 * Math.sin(a * 3 + t * 5) + 0.010 * Math.sin(a * 7 - t * 17)) + lift; return [(t - 0.5) * TOY.len, Math.cos(a) * r, Math.sin(a) * r]; }
function rope(b, path, r, plies, turns, segs, sides, c, a) {
  // path(t) -> Vector3. Each ply is a tube wound round the path.
  const P = [], T = []; for (let k = 0; k <= segs; k++) P.push(path(k / segs)); for (let k = 0; k <= segs; k++) T.push(P[Math.min(k + 1, segs)].clone().sub(P[Math.max(k - 1, 0)]).normalize());
  let up = Math.abs(T[0].y) > 0.8 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0); const F = T.map((t) => { const B = t.clone().cross(up).normalize(), N = B.clone().cross(t).normalize(); up = N; return [N, B]; });
  for (let q = 0; q < plies; q++) { const pts = P.map((p, k) => { const th = (q / plies) * TW + (k / segs) * turns * TW; return p.clone().addScaledVector(F[k][0], Math.cos(th) * r).addScaledVector(F[k][1], Math.sin(th) * r).toArray(); }); b.tube(pts, () => r * 1.08, sides, { c, a, uScale: 1, vScale: 1 / (r * 8), cap: true }); }
}
export function makeToy(T, renderer, { colour = [0.038, 0.100, 0.245], uv = 0.09, seed = 3, seams = true, detail = 1 } = {}) {
  const g = new THREE.Group(), R = rng(seed);
  const wear = bakeImage(renderer, /* glsl */`void main(){ vec2 u=v*vec2(7.,6.); float n=fb(u,0.,6), m=fb(u*3.+4.,0.,5); float ridge=pow(1.-abs(fb(u*1.3+7.,0.,4)*2.-1.),5.); float fade=smoothstep(.42,.72,n)*.75+ridge*.45; float dirt=smoothstep(.50,.72,m)*.8+smoothstep(.10,.0,min(v.y,1.-v.y))*.6; float damp=smoothstep(.45,.60,fb(u*.8+2.,0.,4)); o=vec4(fade,dirt,damp,n); }`, 1024, 1024);
  const body = new Build(); body.grid(96, 72, (u, v) => { const a = u * TW; let lift = 0; const sd = Math.min(u, 1 - u) * TW * radius(v); if (seams) lift += 0.0017 * Math.exp(-((sd / 0.0045) ** 2)) + 0.0006 * Math.sin(v * 190) * Math.exp(-((sd / 0.012) ** 2)); lift += 0.0011 * Math.sin(v * 31 + 4 * Math.sin(a)) * Math.sin(a * 2 + 1); return { p: surfaceAt(v, a, lift) }; }, { wrapU: true, flip: false });
  const cm = banded(new THREE.MeshStandardMaterial({ roughness: 0.95, side: THREE.DoubleSide }), { key: 'canvas' + uv, uv, uniforms: { tC: { value: T.canvas.map }, tCN: { value: T.canvas.nrm }, tWear: { value: wear }, uDye: { value: new THREE.Vector3(...colour) } },
    pars: 'uniform sampler2D tC,tCN,tWear; uniform vec3 uDye; vec2 cuv;',
    albedo: /* glsl */`{ cuv=vUvB*vec2(32.,36.); vec4 w=texture2D(tWear,vUvB); vec4 a=texture2D(tC,cuv); float hh=texture2D(tCN,cuv).a; vec3 dye=mix(uDye,uDye*1.3+vec3(.15,.155,.15),w.r*.85*(.35+.9*hh)); dye=mix(dye,vec3(.20,.14,.085),w.g*.75*(1.25-hh)); dye*=mix(1.,.45,w.b); diffuseColor.rgb=dye*a.rgb*a.rgb*1.7; bandUV*=(.7+.6*w.r)*mix(1.,.6,w.b); bAO=.45+.55*smoothstep(.45,.62,hh); bRough=mix(.95,.62,w.b); }`,
    normal: 'normal=nmapV(normal,-vViewPosition,cuv,(texture2D(tCN,cuv).xyz*2.-1.)*vec3(1.2,1.2,1.));' });
  g.add(mesh(body.geometry(), cm));
  if (seams) {
    const tw = new Build(), tone = [0.50, 0.40, 0.26]; const cc = () => tone, aa = () => [0, 0.11, 0.1, 1]; const n = 27;
    for (let k = 0; k < n; k++) { const t0 = 0.10 + (0.80 * k) / n, broken = k > 11 && k < 16; const v0 = new THREE.Vector3(), jit = (R() - 0.5) * 0.004; const s = 0.0052 + 0.0008 * R();
      const f = (q) => { const a = ((q - 0.5) * 2 * s) / radius(t0), h = -0.0004 + 0.0040 * Math.pow(Math.sin(Math.PI * Math.min(Math.max(q, 0), 1)) + 1e-9, 0.42); let loose = 0; if (broken) loose = 0.0042 * Math.sin(Math.PI * q) * (k % 2 ? 1 : 0.6); const p = surfaceAt(t0 + (q - 0.5) * 0.022 + jit, a, h + loose); return v0.clone().fromArray(p); };
      const wob = f; const sh = 0.8 + 0.4 * R(); rope(tw, wob, 0.00036, 3, 3.1 + R() * 0.4, 44 * detail, 9, () => tone.map((x) => x * sh), aa); }
    // loose ends and frayed yarns
    const fr = new Build(); for (let i = 0; i < 230; i++) { const near = R() < 0.6, t = near ? 0.50 + 0.10 * (R() - 0.5) * 2 : 0.09 + 0.82 * R(), a0 = (R() - 0.5) * (near ? 0.42 : 0.30), L = 0.003 + (near ? 0.014 : 0.006) * R() * R(), cu = (R() - 0.5) * 9, dx = (R() - 0.5) * 1.4, p0 = surfaceAt(t, a0, 0.0015), sd = Math.sign(a0) || 1; const pts = []; for (let k = 0; k <= 9; k++) { const q = k / 9, s = q * L; pts.push([p0[0] + dx * s + 0.12 * L * Math.sin(cu * q), p0[1] + s * (0.9 - 0.75 * q) * 0.9, p0[2] + sd * s * 0.7 + 0.12 * L * Math.cos(cu * q) - 0.12 * L]); } const blue = R() < 0.55, k = 0.8 + 0.5 * R(); fr.tube(pts, (q) => (blue ? 0.000085 : 0.00006) * (1 - 0.5 * q), 5, { c: () => (blue ? [0.10 * k, 0.19 * k, 0.40 * k] : [0.55 * k, 0.46 * k, 0.32 * k]), a: () => [0, 0.10, 0.5, 1] }); }
    const tm = banded(new THREE.MeshStandardMaterial({ roughness: 0.85, vertexColors: true, side: THREE.DoubleSide }), { key: 'twine', uv: 0.11, vpars: 'attribute vec4 aA;', local: 'vT=aA;', pars: '', albedo: '{ float f=sin((vUvB.x*3.+vUvB.y*1.0)*25.13)*.5+.5; float f2=sin((vUvB.x*11.+vUvB.y*2.7)*25.13)*.5+.5; diffuseColor.rgb*=.62+.30*f+.22*f2; bandUV=vT.y; bTrans=diffuseColor.rgb*vT.z; }' });
    g.add(mesh(tw.geometry(), tm)); g.add(mesh(fr.geometry(), tm));
    const rp = new Build(); const curve = new THREE.CatmullRomCurve3([[0.112, 0, 0], [0.128, 0.004, 0.0], [0.150, -0.012, 0.014], [0.178, -0.024, 0.044], [0.205, -0.027, 0.060], [0.222, -0.027, 0.040], [0.205, -0.027, 0.020], [0.18, -0.020, 0.030], [0.158, -0.027, 0.052], [0.150, -0.028, 0.085]].map((p) => new THREE.Vector3(...p)), false, 'centripetal'); rope(rp, (t) => curve.getPoint(t), 0.0019, 3, 24, 260, 8, () => [0.40, 0.33, 0.22], () => [0, 0.10, 0, 1]); g.add(mesh(rp.geometry(), tm)); g.userData.twine = tm;
  }
  g.userData.surfaceAt = surfaceAt; g.userData.canvas = cm; return g;
}
