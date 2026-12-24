// A small repeatable scene for checking the vision pipeline: two flowers, band-exact colour cards and gratings.
// It uses the game's own materials, textures, sky and Post. Nothing here is copied from them.
import * as THREE from 'three';
import { makeTextures, fsMaterial, drawQuad } from '../../src/render/textures.js';
import { bakeSky } from '../../src/render/sky.js';
import { makeHead, sunflowerMaterials } from '../../src/world/sunflower.js';
import { Post } from '../../src/render/post.js';
import { sigmaFromFwhm, gaussianMtf, focalPixels, compileProfile } from '../../../perception/js/perception.mjs';
import { PROFILES } from '../../../perception/js/profiles.generated.mjs';
const r = new THREE.WebGLRenderer({ canvas: document.getElementById('c'), preserveDrawingBuffer: true }); r.setPixelRatio(1); r.shadowMap.enabled = true; const errs = (globalThis.shaderErrors = []); r.debug.onShaderError = (gl, p, v, f) => errs.push(gl.getShaderInfoLog(v) + gl.getShaderInfoLog(f));
const post = new Post(r), T = makeTextures(r, 512), { env } = bakeSky(r, 1);
let out = null; const size = (w, h) => { r.setSize(w, h, false); post.setSize(w, h, w, h, 4); out?.dispose(); out = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false }); };
const view = (scene, cam, o) => { Object.assign(post.opts, { ao: false, split: 0, colour: true, detail: true, motionBlur: 0, animal: 1 }, o); post.setPreset(o.preset ?? 'cinematic'); r.setRenderTarget(post.scene); r.clear(); r.render(scene, cam); post.render(cam, out); const b = new Uint8Array(out.width * out.height * 4); r.readRenderTargetPixels(out, 0, 0, out.width, out.height, b); return b; };
const uvSpread = (k) => { const t = new THREE.WebGLRenderTarget(64, 128, { type: THREE.HalfFloatType, depthBuffer: false }); drawQuad(r, fsMaterial('precision highp float; in vec2 v; layout(location=0) out vec4 o; uniform sampler2D t; void main(){ o=texture(t,v); }', { t: { value: T.uv[k] } }), t); const q = half(t).filter((_, i) => i % 4 === 0); r.setRenderTarget(null); t.dispose(); return [Math.min(...q), Math.max(...q)]; };
const half = (t) => { const b = new Uint16Array(t.width * t.height * 4); r.readRenderTargetPixels(t, 0, 0, t.width, t.height, b); return Float32Array.from(b, (x) => THREE.DataUtils.fromHalfFloat(x)); };
const mad = (a, b, x0 = 0, x1 = 1, w = out.width) => { let s = 0, n = 0; const h = a.length / 4 / w; for (let y = 0; y < h; y++) for (let x = Math.floor(x0 * w); x < x1 * w; x++) for (let c = 0; c < 3; c++) { s += Math.abs(a[(y * w + x) * 4 + c] - b[(y * w + x) * 4 + c]); n++; } return s / n; };
// ---- flowers: same seed, so the visible surfaces are identical; only the UV map differs
globalThis.flowers = (animal = 'bee') => {
  const W = 800, H = 400; size(W, H); const scene = new THREE.Scene(); scene.environment = env; scene.environmentIntensity = 0.95; const L = new THREE.DirectionalLight(0xffeac9, 4.1); L.position.set(0, 1, 3); scene.add(L); const cam = new THREE.OrthographicCamera(-0.2, 0.2, 0.1, -0.1, 0.01, 2); cam.position.z = 0.5; cam.updateMatrixWorld();
  const m = sunflowerMaterials(T), A = makeHead(T, { seed: 23, uv: 'large' }), B = makeHead(T, { seed: 23, uv: 'large' }); A.position.x = -0.1; B.position.x = 0.1; scene.add(A, B); const set = (a, b) => { A.userData.ray.material = m.rayFor(a); B.userData.ray.material = m.rayFor(b); };
  const cut = (buf, side) => { const o = new Uint8Array((W / 2) * H * 4); for (let y = 0; y < H; y++) o.set(buf.subarray((y * W + side * W / 2) * 4, (y * W + side * W / 2 + W / 2) * 4), y * (W / 2) * 4); return o; }; const lr = (b) => mad(cut(b, 0), cut(b, 1), 0, 1, W / 2);
  const cam1 = Object.assign(cam, { fov: 60 }); const shot = (a, b, sp, an = 1) => { set(a, b); return view(scene, cam1, { species: sp, animal: an }); };
  // UV-to-green ratio near the petal base and near the tip, measured from the raw bands
  const ratio = (k) => { set(k, k); r.setRenderTarget(post.scene); r.clear(); r.render(scene, cam); r.setRenderTarget(null); const q = half(post.scene), bin = (a, b) => { let u = 0, g = 0; for (let y = 0; y < H; y++) for (let x = 0; x < W / 2; x++) { const d = Math.hypot(x - W / 4 + 0.5, y - H / 2 + 0.5) / W * 0.4; if (d > a && d < b) { const i = (y * W + x) * 4; if (q[i] > 0.05) { u += q[i + 3]; g += q[i]; } } } return u / g; }; return { base: bin(0.024, 0.030), tip: bin(0.050, 0.060) }; };
  const human = shot('large', 'small', 'human', 0), bee = shot('large', 'small', 'bee'), swapped = shot('small', 'large', 'bee'), none = shot('none', 'none', 'bee'), humanSwap = shot('small', 'large', 'human', 0);
  const res = { humanLeftRight: lr(human), beeLeftRight: lr(bee), afterSwapLeftEqualsOldRight: mad(cut(swapped, 0), cut(bee, 1), 0, 1, W / 2), afterSwapLeftVsOldLeft: mad(cut(swapped, 0), cut(bee, 0), 0, 1, W / 2), humanChangedBySwap: mad(human, humanSwap), noneLeftRight: lr(none), noneRange: uvSpread('none'), largeRange: uvSpread('large'), ratio: { large: ratio('large'), small: ratio('small'), none: ratio('none') } };
  shot('large', 'small', animal, animal === 'human' ? 0 : 1); post.render(cam); return res;
};
globalThis.flowerPicture = (a, b, sp) => { flowers(sp); };
// ---- flat cards with exact band values, unlit
const card = (v, x, w) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, 2), new THREE.ShaderMaterial({ toneMapped: false, uniforms: { c: { value: new THREE.Vector4(...v) } }, vertexShader: 'void main(){ gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'uniform vec4 c; void main(){ gl_FragColor=c; }' })); m.position.set(x, 0, -1); return m; };
globalThis.dogCards = () => {
  size(400, 200); const M = compileProfile(PROFILES.dog, 'cinematic').catchMatrix, [s, l] = M.map((q) => q.slice(0, 3)); // the one direction in RGB that neither dog cone can see
  let n = [s[1] * l[2] - s[2] * l[1], s[2] * l[0] - s[0] * l[2], s[0] * l[1] - s[1] * l[0]]; const k = Math.max(...n.map(Math.abs)); n = n.map((x) => x / k); const base = [0.32, 0.32, 0.16], a = 0.14; const P = base.map((x, i) => x + a * n[i]), Q = base.map((x, i) => x - a * n[i]);
  const run = (p, q, sp) => { const scene = new THREE.Scene(); scene.add(card([...p, 0], -0.5, 1), card([...q, 0], 0.5, 1)); const cam = Object.assign(new THREE.OrthographicCamera(-1, 1, 0.5, -0.5, 0.1, 3), { fov: 60 }); const b = view(scene, cam, { species: sp, animal: sp === 'human' ? 0 : 1, detail: false }); const at = (x) => [0, 1, 2].map((c) => { let t = 0; for (let i = 0; i < 40; i++) t += b[(100 * 400 + x + i) * 4 + c]; return t / 40; }); const A = at(60), B = at(300); return { a: A, b: B, diff: Math.max(...A.map((x, i) => Math.abs(x - B[i]))) }; };
  const lum = (c) => c.reduce((t, x, i) => t + x * l[i], 0), blue = [0.16, 0.20, 0.42], g = lum(blue) / lum([1, 1, 0.45]); return { P, Q, human: run(P, Q, 'human'), dog: run(P, Q, 'dog'), blueYellow: run(blue, [g, g, g * 0.45], 'dog') };
};
// ---- gratings: the spatial frequency on the retina is fixed; distance, resolution and field of view vary
globalThis.gratings = (species) => {
  const id = species === 'bee' ? 'honeybee' : 'dog', rows = [], list = species === 'bee' ? [0.05, 0.1, 0.2] : [1.5, 3, 5];
  for (const preset of ['cinematic', 'research']) for (const cpd of list) for (const [dist, h, fov] of [[0.5, 720, 62], [2, 720, 62], [8, 720, 62], [2, 1080, 62], [2, 720, 90], [2, 1080, 40]]) {
    const w = 640; size(w, h); const period = 2 * dist * Math.tan((0.5 / cpd) * Math.PI / 180); const scene = new THREE.Scene(); const g = new THREE.Mesh(new THREE.PlaneGeometry(400 * dist, 400 * dist), new THREE.ShaderMaterial({ toneMapped: false, uniforms: { k: { value: (2 * Math.PI) / period } }, vertexShader: 'varying vec2 q; void main(){ q=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 q; uniform float k; void main(){ gl_FragColor=vec4(.5+.4*cos(q.y*k)); }' })); g.position.z = -dist; scene.add(g); const cam = new THREE.PerspectiveCamera(fov, w / h, 0.01, 100); cam.updateMatrixWorld(); view(scene, cam, { species, preset });
    const c = post.compiled[species], F = focalPixels(h, fov), sigma = c.sigmaDeg * Math.PI / 180 * F, plan = post._gauss(sigma, F, 0); const t = plan ? post.res[plan.level][0] : post.lit, B = half(t), x = t.width >> 1, amp = (() => { // least-squares cosine at the centre, where one cycle spans 1/cpd degrees
      let cc = 0, ss = 0, sc = 0, cy = 0, sy = 0, m = 0, n = 0; const Y = [], half2 = Math.min(t.height / 2 - 1, F / (t.height ? h / t.height : 1) * Math.tan((0.5 / cpd) * Math.PI / 180)); for (let y = Math.ceil(t.height / 2 - half2); y < t.height / 2 + half2; y++) { const p = ((y + 0.5 - t.height / 2) * (h / t.height)) / F * dist, v = B[(y * t.width + x) * 4]; Y.push([p, v]); m += v; n++; } m /= n; let C = 0, S = 0; for (const [p] of Y) { C += Math.cos(p * 2 * Math.PI / period); S += Math.sin(p * 2 * Math.PI / period); } C /= n; S /= n; for (const [p, v] of Y) { const a = Math.cos(p * 2 * Math.PI / period) - C, b = Math.sin(p * 2 * Math.PI / period) - S; cc += a * a; ss += b * b; sc += a * b; cy += a * (v - m); sy += b * (v - m); } const D = cc * ss - sc * sc; return Math.hypot((cy * ss - sy * sc) / D, (sy * cc - cy * sc) / D) / 0.4; })();
    rows.push({ preset, cpd, dist, h, fov, measured: +amp.toFixed(3), expected: +gaussianMtf(cpd, c.sigmaDeg).toFixed(3), nyquist: +(F * Math.PI / 180 / 2).toFixed(1) });
  } return rows;
};
globalThis.ready = true;
