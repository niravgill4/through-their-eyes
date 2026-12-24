import * as THREE from 'three';
import { makeTextures } from '../render/textures.js';
import { bakeSky, SUN_DIR } from '../render/sky.js';
import { makeGround } from './ground.js';
import { makeGrass } from './grass.js';
import { makeCover } from './cover.js';
import { Sunflower } from './sunflower.js';
import { makeToy } from './toy.js';
import { makeProps } from './props.js';
import { makeBee } from './bee-model.js';
import { dropUniforms, solidDropMaterial, grassDrops, beadsOn, hangingDrop } from './drops.js';
import { windUniforms } from './wind.js';
import { height, rng } from './terrain-shape.js';
export const QUALITY = {
  low: { terrain: 200, grass: 26000, bladeSegs: 3, stones: 2600, bushes: 160, shadow: 1024, tex: 512, samples: 2, low: true },
  medium: { terrain: 280, grass: 52000, bladeSegs: 5, stones: 6000, bushes: 220, shadow: 2048, tex: 1024, samples: 4 },
  high: { terrain: 340, grass: 95000, bladeSegs: 7, stones: 11000, bushes: 320, shadow: 2048, tex: 1024, samples: 4 },
  ultra: { terrain: 420, grass: 150000, bladeSegs: 8, stones: 18000, bushes: 420, shadow: 4096, tex: 2048, samples: 4 },
};
/** Builds the whole flower patch. Order matters: textures, sky, land, plants, then one capture for the water drops. */
export async function buildPatch(renderer, qName, progress = () => {}) {
  const q = QUALITY[qName], scene = new THREE.Scene(), W = { scene, q, flowers: [] }; const step = async (n, s) => { progress(n, s); await new Promise((r) => setTimeout(r, 0)); };
  await step(0.05, 'Mixing sand and pigment'); const T = (W.T = makeTextures(renderer, q.tex)); T.time = windUniforms.uTime; T.low = !!q.low;
  await step(0.25, 'Raising the mountains'); const { sky, env } = bakeSky(renderer, 1); scene.add(sky); W.sky = sky; scene.environment = env; scene.environmentIntensity = 0.95;
  W.suns = []; for (const [ext, res] of [[0.55, q.shadow], [3.2, q.shadow], [17, q.shadow]]) { const L = new THREE.DirectionalLight(new THREE.Color(1, 0.915, 0.79), 4.1); L.castShadow = true; const c = L.shadow.camera; c.left = c.bottom = -ext; c.right = c.top = ext; c.near = 0.1; c.far = 60; L.shadow.mapSize.set(res, res); L.shadow.bias = -0.00002 - ext * 0.000022; L.shadow.normalBias = ext * 0.0016; L.shadow.radius = ext < 1 ? 1.6 : 1; L.userData = { ext, res }; scene.add(L, L.target); W.suns.push(L); }
  await step(0.40, 'Cutting the wash'); W.ground = makeGround(T, q); scene.add(W.ground); const props = makeProps(T, q); scene.add(props.group); W.cover = makeCover(T, q); scene.add(W.cover); W.colliders = props.colliders; W.props = props.group;
  await step(0.60, 'Growing grass'); W.grass = makeGrass(T, q); scene.add(W.grass);
  await step(0.75, 'Opening flowers');
  const F = (s) => { const f = new Sunflower(T, s); scene.add(f.group); W.flowers.push(f); return f; };
  W.teach = F({ id: 'teach', base: [-0.50, 0.10], head: [-0.035, 0.40, 0.055], face: [-24, 30], uv: 'large', seed: 11, leaves: 5, leafSize: 0.095, r0: 0.0048 });
  W.left = F({ id: 'left', base: [-0.13, -0.40], head: [-0.115, 1.06, 0.13], face: [-32, 6], uv: 'large', seed: 23, leaves: 8 });
  W.right = F({ id: 'right', base: [0.17, -0.44], head: [0.075, 1.11, 0.15], face: [-14, 7], uv: 'small', seed: 37, leaves: 8 });
  // Older blooms: spent, drooping, no nectar left
  F({ id: 'old1', base: [-1.28, -0.30], head: [-0.10, 0.92, 0.10], face: [-70, -38], uv: 'large', seed: 51, leaves: 7, hairs: 500, hero: false, headOpts: { age: 0.95, droop: 0.34, rays: 21, rayLen: 0.040, hero: false } });
  F({ id: 'old2', base: [1.42, -0.42], head: [0.16, 1.22, 0.06], face: [40, -44], uv: 'small', seed: 67, leaves: 8, hairs: 500, hero: false, headOpts: { age: 0.8, droop: 0.30, rays: 23, rayLen: 0.042, hero: false } });
  F({ id: 'old3', base: [2.05, 0.35], head: [0.06, 0.86, 0.10], face: [12, 4], uv: 'small', seed: 83, leaves: 7, hairs: 0, hero: false, headOpts: { age: 0.30, hero: false } });
  F({ id: 'old4', base: [-2.25, 0.30], head: [0.05, 1.18, 0.12], face: [-20, 10], uv: 'large', seed: 97, leaves: 8, hairs: 0, hero: false, headOpts: { age: 0.25, hero: false } });
  await step(0.86, 'Wetting everything'); const toy = (W.toy = makeToy(T, renderer)); scene.add(toy); placeToy(W, -0.04, 0.34, 1.25);
  // Similar shapes the dog can be fooled by
  W.decoys = []; for (const [x, z, c, r, sd] of [[-2.3, 3.5, [0.36, 0.25, 0.11], 0.7, 5], [2.1, 2.3, [0.30, 0.05, 0.035], 2.1, 6]]) { const d = makeToy(T, renderer, { colour: c, uv: 0.07, seed: sd, seams: false }); d.position.set(x, height(x, z) + 0.026, z); d.rotation.set(0, r, 0.05); d.userData.radius = 0.034; scene.add(d); W.decoys.push(d); }
  const V4 = (...a) => new THREE.Vector4(...a), dm = solidDropMaterial(), onPetal = solidDropMaterial(V4(0.85, 0.50, 0.015, 0.10)), onLeaf = solidDropMaterial(V4(0.09, 0.15, 0.045, 0.04)), onToy = solidDropMaterial(V4(0.05, 0.11, 0.24, 0.09)); const inner = (geo, a, b, c) => { const U = geo.attributes.uv; return (k) => U.getX(k) > a && U.getX(k) < 1 - a && U.getY(k) > b && U.getY(k) < c; }; W.drops = new THREE.Group(); scene.add(W.drops); W.drops.add(grassDrops(W.grass.userData.drops)); W.lensParents = [W.drops];
  for (const f of W.flowers) { const hero = f.spec.hero ?? true; W.lensParents.push(beadsOn(f.head, f.head.userData.ray.geometry, onPetal, hero ? 60 : 24, f.spec.seed, 0.0005, 0.0018, true, inner(f.head.userData.ray.geometry, 0.2, 0.2, 0.9))); for (const L of f.leaves) W.lensParents.push(beadsOn(L.lf, L.lf.geometry, onLeaf, hero ? 34 : 10, L.seed * 100 | 0, 0.0007, 0.0028, true, inner(L.lf.geometry, 0.12, 0.08, 0.93))); }
  { // the drop hanging on the bee's route, under a leaf of the left flower
    const L = W.left.leaves.reduce((a, b) => (Math.abs(b.p.y - 0.55) < Math.abs(a.p.y - 0.55) ? b : a)); const h = (W.hang = hangingDrop(dm, 0.0036)); const P = L.lf.geometry.attributes.position; h.position.fromBufferAttribute(P, P.count - 10); L.lf.add(h); W.hangLeaf = L; W.lensParents.push(h); }
  const beads = beadsOn(toy, toy.children[0].geometry, onToy, 70, 9, 0.0005, 0.0016, false); W.lensParents.push(beads);
  W.bee = makeBee(); scene.add(W.bee); W.bee2 = makeBee(); W.bee2.visible = false; scene.add(W.bee2);
  await step(0.95, 'Filling the drops'); const cube = new THREE.WebGLCubeRenderTarget(q.low ? 128 : 256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); const cc = new THREE.CubeCamera(0.03, 400, cube); cc.position.set(-0.02, height(0, 0.3) + 0.55, 0.42); scene.add(cc); W.cubeCam = cc; W.cube = cube;
  updatePatch(W, 0, 0); return W;
}
export function placeToy(W, x, z, yaw) { W.toy.position.set(x, height(x, z) + 0.0285, z); W.toy.rotation.set(0.10, yaw, 0.03); W.toy.updateMatrixWorld(true); }
export function captureCube(W, renderer) { for (const o of W.lensParents) o.visible = false; const bv = W.bee.visible; W.bee.visible = false; W.props.userData.water.visible = false; dropUniforms.tEnv.value = null; W.cubeCam.update(renderer, W.scene); dropUniforms.tEnv.value = W.cube.texture; for (const o of W.lensParents) o.visible = true; W.bee.visible = bv; W.props.userData.water.visible = true; }
export function updatePatch(W, t, dt) { windUniforms.uTime.value = t; for (const f of W.flowers) f.update(t, dt); W.props.userData.rotor.rotation.z = -t * 0.55; }
/** Fit the three shadow boxes around the viewer, snapped to texels so shadows do not crawl. */
const _r = new THREE.Vector3(), _u = new THREE.Vector3(), _c = new THREE.Vector3();
export function fitShadows(W, camera, fwd, force = true) {
  W.shadowTick = (W.shadowTick ?? 0) + 1;
  _r.crossVectors(new THREE.Vector3(0, 1, 0), SUN_DIR).normalize(); _u.crossVectors(SUN_DIR, _r).normalize();
  W.suns.forEach((L, i) => { const { ext, res } = L.userData; const go = force || i === 0 || (i === 1 && W.shadowTick % 2 === 0) || (i === 2 && W.shadowTick % 12 === 1); L.shadow.autoUpdate = false; if (!go) return; L.shadow.needsUpdate = true; _c.copy(camera.position).addScaledVector(fwd, ext * (i === 2 ? 0.62 : 0.72)); const tx = (2 * ext) / res, a = _c.dot(_r), b = _c.dot(_u), d = _c.dot(SUN_DIR); _c.set(0, 0, 0).addScaledVector(_r, Math.round(a / tx) * tx).addScaledVector(_u, Math.round(b / tx) * tx).addScaledVector(SUN_DIR, d); L.target.position.copy(_c); L.position.copy(_c).addScaledVector(SUN_DIR, 30); L.target.updateMatrixWorld(); });
}
