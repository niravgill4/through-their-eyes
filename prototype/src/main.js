import * as THREE from 'three';
import { buildPatch, captureCube, updatePatch, fitShadows, placeToy } from './world/patch.js';
import { height, clamp, lerp, smooth } from './world/terrain-shape.js';
import { grassDensity } from './world/grass.js';
import { makeBeeOwnBody, makeDogMuzzle } from './world/bee-model.js';
import { windUniforms } from './world/wind.js';
import { Post } from './render/post.js';
import { Input } from './game/input.js';
import { Dog, DOG } from './game/dog.js';
import { Bee, BEE } from './game/bee.js';
import { Story, deal } from './game/story.js';
import { Sound } from './audio/audio.js';
import { UI } from './ui/ui.js';
import { loadSettings, saveSettings, loadGame, saveGame, clearGame, keyName } from './game/settings.js';

const FOV = { dog: 62, bee: 74 }, NEAR = { dog: 0.03, bee: 0.0011 };
const TEST = new URLSearchParams(location.search).has('test');
class Game {
  constructor() {
    this.settings = loadSettings(); this.saved = loadGame(); this.canvas = document.getElementById('view'); this.canQuit = !!globalThis.desktop; this.framed = window.top !== window; // a shared web page may not start downloads
    this.input = new Input(this.canvas, this.settings); this.input.onUnlock = () => { if (this.mode === 'play' && !this.frozen) this.pause(); }; this.sound = new Sound(this.settings); this.ui = new UI(document.getElementById('ui'), this); this.sound.caption = (t) => this.ui.sound(t);
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, powerPreference: 'high-performance', antialias: false, preserveDrawingBuffer: TEST })); r.setPixelRatio(1); r.shadowMap.enabled = true; r.info.autoReset = false; r.autoClear = true; this.errors = []; if (TEST) r.debug.onShaderError = (gl, p, v, f) => this.errors.push(gl.getShaderInfoLog(v) + gl.getShaderInfoLog(f)); else r.debug.checkShaderErrors = false;
    this.canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.mode = 'lost'; this.ui.say('The graphics driver restarted. Close and reopen the game to go on. Your progress is saved.', 1e9); });
    this.cam = new THREE.PerspectiveCamera(62, 16 / 9, 0.03, 3000); this.post = new Post(r); this.t = 0; this.mode = 'load'; this.animal = 'dog'; this.frozen = false; this.splitX = 0; this.auto = 1; this.frame = 0; this.ms = []; this.input.padMenu = (n) => this.ui.pad(n);
  }
  pickQuality() { if (this.settings.quality !== 'auto') return this.settings.quality; if (this.autoQ) return this.autoQ; const gl = this.renderer.getContext(), e = gl.getExtension('WEBGL_debug_renderer_info'), n = e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : ''; this.gpu = n; return (this.autoQ = /SwiftShader|llvmpipe|Basic Render/i.test(n) ? 'low' : /RTX|RX [679]\d{3}|Apple M\d (Pro|Max|Ultra)/i.test(n) ? 'high' : /GTX|Radeon (Pro|RX)|Arc|Apple/i.test(n) ? 'medium' : 'low'); }
  async build() {
    const q = this.pickQuality(); this.renderer.shadowMap.type = q === 'low' ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap; this.W = await buildPatch(this.renderer, q, (n, s) => this.ui.progress(n, s)); this.W.scene.add(this.cam); this.muzzle = makeDogMuzzle(); this.body = makeBeeOwnBody(); this.cam.add(this.muzzle, this.body); this.dog = new Dog(this.W); this.bee = new Bee(this.W); this.story = new Story(); this.applyDeal(); captureCube(this.W, this.renderer);
    this.resize(); addEventListener('resize', () => this.resize()); for (const k of ['preset', 'motionBlur', 'textSize', 'volMaster']) this.applySetting(k, false);
    this.titlePose(); this.warm(); this.ui.loaded(); this.toTitle(false); this.last = performance.now(); if (!TEST) requestAnimationFrame((n) => this.loop(n));
  }
  warm() { for (const a of ['dog', 'bee']) { this.cam.near = NEAR[a]; this.cam.updateProjectionMatrix(); this.draw(true); } }
  applyDeal() { const u = this.story.dealt.uv; this.W.teach.setUV(u.teach, this.W.T); this.W.left.setUV(u.left, this.W.T); this.W.right.setUV(u.right, this.W.T); }
  resize() { const dpr = Math.min(globalThis.devicePixelRatio || 1, 2), w = Math.max(320, Math.round(innerWidth * dpr)), h = Math.max(180, Math.round(innerHeight * dpr)); this.renderer.setSize(w, h, false); const k = this.settings.renderScale * this.auto; this.post.setSize(Math.max(2, Math.round(w * k)), Math.max(2, Math.round(h * k)), w, h, this.W.q.samples); this.cam.aspect = w / h; this.fov(); }
  fov() { this.cam.fov = clamp((this.fovNow ?? FOV[this.animal]) + this.settings.fovOffset, 40, 100); this.cam.near = this.nearNow ?? NEAR[this.animal]; this.cam.updateProjectionMatrix(); }
  applySetting(k, save = true) {
    const s = this.settings; if (k === 'preset') this.post.setPreset(s.preset); if (k === 'motionBlur') this.post.opts.motionBlur = s.reducedMotion ? 0 : s.motionBlur; if (k === 'reducedMotion') this.post.opts.motionBlur = s.reducedMotion ? 0 : s.motionBlur; if (k === 'textSize') document.documentElement.style.setProperty('--ts', s.textSize); if (k.startsWith('vol')) this.sound.volumes(); if (k === 'fovOffset') this.fov(); if (k === 'renderScale' || k === 'autoScale') { this.auto = 1; this.resize(); }
    if (k === 'fullscreen') { if (s.fullscreen) document.documentElement.requestFullscreen?.().catch(() => { s.fullscreen = false; }); else if (document.fullscreenElement) document.exitFullscreen(); }
    if (save) saveSettings(s); if (k === 'quality' && save) { this.save(); location.reload(); }
  }
  // ---- flow
  titlePose() { this.mode = 'title'; this.muzzle.visible = this.body.visible = false; this.animal = 'dog'; this.cam.position.set(0.62, height(0.62, 1.35) + 0.36, 1.35); this.cam.lookAt(-0.62, 0.70, -0.9); this.cam.updateMatrixWorld(); }
  toTitle(stop = true) { if (stop) this.save(); this.input.active = false; this.input.unlock(); this.saved = loadGame(); this.unfreeze(); this.titlePose(); this.nearNow = this.fovNow = undefined; this.fov(); this.started = false; this.trans = null; this.ui.close(); this.ui.tags(); this.ui.go(this.ui.title); }
  begin(how) {
    this.sound.start(); this.ui.close(); this.trans = null; this.nearNow = this.fovNow = undefined; if (how === 'new' || how === 'free') { clearGame(); this.reset(); if (how === 'free') { this.story.free = true; this.story.stage = 'learn'; } } else if (this.saved) this.restore(this.saved); this.started = true; this.mode = 'play'; this.input.active = true; this.input.lock(); this.fov(); this.canvas.focus?.();
    if (how === 'free') this.ui.say(`Wander as either animal. ${this.key('switch')} changes who you are.`); else if (how === 'new') this.ui.say('Somewhere past the grass is a blue canvas toy. It is yours.'); this.save();
  }
  reset() { this.unfreeze(); this.trans = null; this.nearNow = this.fovNow = undefined; this.story.begin(); this.story.random = Math.random; this.applyDeal(); this.dog.reset(); placeToy(this.W, -0.04, 0.34, 1.25); this.W.toyHost.toy = this.W.toy; this.bee.reset(); this.animal = 'dog'; this.npc = { mode: 'seam', t: 0 }; this.friend = null; this.W.bee2.visible = false; this.heard = {}; this.unlock = null; }
  restart() { const free = this.story.free; this.reset(); if (free) { this.story.free = true; this.story.stage = 'learn'; } this.mode = 'play'; this.input.active = true; this.input.lock(); this.fov(); this.save(); }
  restore(s) { this.reset(); this.story.begin(s.story); this.applyDeal(); this.dog.load(s.dog); if (!this.dog.carry && s.toy) placeToy(this.W, ...s.toy); this.animal = s.animal; this.bee.reset(); if (this.story.stage !== 'find') this.npc.mode = 'gone'; this.fov(); }
  save() { if (!this.started || !this.story) return; const T = this.W.toy; saveGame({ story: this.story.save(), dog: this.dog.save(), animal: this.animal, toy: [T.position.x, T.position.z, T.rotation.y] }); }
  pause() { if (this.mode !== 'play') return; this.save(); this.unfreeze(); this.mode = 'pause'; this.input.active = false; this.input.unlock(); this.ui.go(this.ui.pause); }
  resume() { if (!this.started) return; this.ui.close(); this.mode = 'play'; this.input.active = true; this.input.hit.clear(); this.input.takeLook(); this.input.lock(); this.last = performance.now(); }
  quit() { this.save(); globalThis.desktop?.quit(); }
  key(a) { return this.input.label(a, keyName); }
  // ---- compare
  freeze() { if (this.frozen || this.trans) return; this.frozen = true; this.sound.play('freeze'); this.breakdown = 'all'; }
  unfreeze() { if (!this.frozen) return; this.frozen = false; this.splitX = 0; this.photo = false; Object.assign(this.post.opts, { animal: 1, split: 0, colour: true, detail: true }); this.ui.splitAt(0); this.ui.tags(); this.ui.hidden(false); this.input.takeLook(); this.sound.play('thaw'); }
  compareView() {
    const o = this.post.opts, name = this.animal === 'dog' ? 'Dog' : 'Honeybee', ref = 'Human reference at this eye height'; o.colour = this.breakdown !== 'detail'; o.detail = this.breakdown !== 'colour'; const only = this.breakdown === 'all' ? '' : this.breakdown === 'colour' ? ', color only' : ', detail only';
    if (this.photo && !this.splitX) { o.animal = this.photoHuman ? 0 : 1; o.split = 0; this.ui.tags(); this.ui.splitAt(0); return; }
    if (this.splitX || this.breakdown !== 'all') { if (!this.splitX) this.splitX = 0.5; o.animal = 1; o.split = this.splitX; this.ui.splitAt(this.splitX); this.ui.tags(ref, name + only); } else { o.animal = 0; o.split = 0; this.ui.splitAt(0); this.ui.tags(ref); }
  }
  // ---- switching animals
  switchAnimal() {
    if (this.trans) return; if (!this.story.canSwitch) { this.ui.say('There is no one here to follow yet.'); return; } const to = this.animal === 'dog' ? 'bee' : 'dog';
    if (to === 'bee') { this.dog.vx = this.dog.vz = 0; this.story.becameBee(); if (this.npc.mode !== 'gone') this.npc.mode = 'gone'; const toyDown = !this.dog.carry; const clear = toyDown && Math.hypot(this.W.toy.position.x, this.W.toy.position.z) < 5; if (!this.beeSat) { if (clear) this.bee.reset(); else { const L = this.W.teach.host; this.bee.sit(L, [0, 0.03], this.faceFrom(L.f)); this.ui.say('The toy is out of reach, so the bee is waiting on the low flower.'); } } } else if (this.bee.on) this.beeSat = true; else this.beeSat = true;
    if (this.settings.reducedMotion) { this.ui.black.classList.add('on'); this.animal = to; this.nearNow = this.fovNow = undefined; this.fov(); setTimeout(() => this.ui.black.classList.remove('on'), 60); this.afterSwitch(); return; }
    this.trans = { t: 0, from: this.cam.position.clone(), q0: this.cam.quaternion.clone(), f0: this.cam.fov, to, d: 2.0 }; this.input.takeLook();
  }
  faceFrom(f) { return { yaw: Math.atan2(f.normal.x, f.normal.z), pitch: -0.1 }; }
  afterSwitch() { this.npcSync(); this.save(); if (this.animal === 'bee' && !this.heard.bee) { this.heard.bee = true; this.ui.say(this.bee.on ? `${this.key('up')} to take off. Fly where you look.` : 'Fly where you look.'); } }
  stepTransition(dt) {
    const T = this.trans; T.t += dt / T.d; const k = smooth(0, 1, clamp(T.t)); const end = (this._ec ??= new THREE.PerspectiveCamera()); (T.to === 'bee' ? this.bee : this.dog).camera(end); const p = T.from.clone().lerp(end.position, k); p.y += Math.sin(Math.PI * k) * 0.16; p.y = Math.max(p.y, height(p.x, p.z) + 0.02); this.cam.position.copy(p);
    // Keep the two tall flowers in view while everything else changes size.
    const mark = this.W.left.centre.clone().lerp(this.W.right.centre, 0.5); mark.y -= 0.25; const m = new THREE.Matrix4().lookAt(p, mark, new THREE.Vector3(0, 1, 0)), qm = new THREE.Quaternion().setFromRotationMatrix(m); const a = smooth(0, 0.35, T.t), b = smooth(0.6, 1, T.t); this.cam.quaternion.copy(T.q0).slerp(qm, a).slerp(end.quaternion, b); const f1 = clamp(FOV[T.to] + this.settings.fovOffset, 40, 100); this.cam.fov = lerp(T.f0, f1, k); this.cam.near = 0.0011 + 0.012 * Math.sin(Math.PI * clamp(k)) ; this.cam.updateProjectionMatrix();
    this.post.opts.animal = Math.abs(1 - 2 * clamp(T.t)); if (T.t > 0.5 && this.animal !== T.to) this.animal = T.to; if (T.t >= 1) { this.trans = null; this.post.opts.animal = 1; this.fov(); this.afterSwitch(); }
  }
  npcSync() { if (this.animal === 'dog' && this.npc.mode === 'gone' && this.beeSat) this.npc.mode = 'parked'; }
  // ---- per-frame simulation
  step(dt) {
    this.t += dt; const { W, story, input: I, settings: s } = this; updatePatch(W, this.t, dt); if (story.tick(dt) && s.hints) this.ui.say(story.hint(this.animal, (a) => this.key(a), s.nonColour), 8000);
    if (s.sniffToggle && I.pressed('sniff')) this.sniffOn = !this.sniffOn; const sniff = s.sniffToggle ? this.sniffOn : I.held('sniff'); const cmd = { move: I.move(), look: I.takeLook(), fast: I.held('fast'), up: I.held('up'), down: I.held('down'), useHit: I.pressed('use'), sniff };
    if (this.trans) { this.stepTransition(dt); this.effects(dt); return; }
    if (I.pressed('switch')) { this.switchAnimal(); if (this.trans) return; }
    if (this.animal === 'dog') this.dogStep(dt, cmd); else this.beeStep(dt, cmd); this.effects(dt);
  }
  dogStep(dt, cmd) {
    const { dog, W, story, settings: s } = this; dog.update(dt, cmd, s); dog.camera(this.cam); this.cam.updateMatrixWorld(); const m = dog.muzzlePoint(), T = W.toy; const gap = (o) => Math.hypot(m.x - o.position.x, m.z - o.position.z);
    for (const e of dog.events.splice(0)) { if (e[0] === 'step') this.sound.play('step', ...e.slice(1)); else if (e[0] === 'edge') this.once('edge', 'Too far from home. The flowers are behind you.', 12000); }
    if (!dog.carry) story.dogNear(gap(T)); if (dog.carryDecoy == null && !dog.carry) { const near = [T, ...W.decoys].map((o) => [o, gap(o)]).sort((a, b) => a[1] - b[1])[0]; this.reach = near[1] < 0.62 ? near[0] : null; } else this.reach = null;
    if (this.reach && this.reachWas !== this.reach) this.once('reach', `${this.key('use')} to pick it up. Hold ${this.key('sniff')} to smell it first.`, 25000); this.reachWas = this.reach;
    if (cmd.useHit) { if (dog.carry || dog.carryDecoy != null) this.dropToy(); else if (this.reach) { const own = this.reach === T; if (own) dog.carry = true; else dog.carryDecoy = W.decoys.indexOf(this.reach); story.picked(own); this.sound.play('pick'); this.save(); } }
    const held = dog.carry ? T : dog.carryDecoy != null ? W.decoys[dog.carryDecoy] : null; if (held) { const f = new THREE.Vector3(0, -0.128 , -0.150).applyQuaternion(this.cam.quaternion).add(this.cam.position); f.y = Math.max(f.y, height(f.x, f.z) + 0.035); held.position.copy(f); held.rotation.set(0.05, dog.yaw + 0.06, 0.03 + 0.03 * Math.sin(dog.phase * 6.28) * (s.reducedMotion ? 0 : 1)); }
    if (dog.sniff > 0.6) { this.sniffT = (this.sniffT ?? 0) - dt; if (this.sniffT <= 0) { this.sniffT = 0.42; this.sound.play('sniff'); } const near = [[T, 'Canvas and rope and your own spit. This is the one.'], [W.decoys[0], 'Burlap and dust. Not yours.'], [W.decoys[1], 'Old rubber, somebody else’s. Not yours.']].filter(([o]) => o !== held).map(([o, x]) => [gap(o), x]).sort((a, b) => a[0] - b[0])[0]; if (near[0] < 0.75) this.once('smell' + near[1], near[1], 6000); else if (!dog.carry) { const dx = T.position.x - dog.x, dz = T.position.z - dog.z, d = Math.hypot(dx, dz), rel = Math.atan2(-dx, -dz) - dog.yaw, a = Math.atan2(Math.sin(rel), Math.cos(rel)); const dir = Math.abs(a) < 0.45 ? 'ahead' : Math.abs(a) > 2.4 ? 'behind you' : a > 0 ? 'to the left' : 'to the right'; this.once('trail', `${d > 5 ? 'Faint' : d > 2 ? 'Clearer' : 'Strong'} canvas smell, ${dir}.`, 5000); } }
    windUniforms.uPush.value[0].set(m.x, dog.y, m.z, 0.20); windUniforms.uPush.value[1].set(dog.x, dog.y, dog.z, 0.30);
  }
  dropToy() { const { dog, W, story } = this; const own = dog.carry, o = own ? W.toy : W.decoys[dog.carryDecoy]; dog.carry = false; dog.carryDecoy = null; const x = dog.x - Math.sin(dog.yaw) * 0.42, z = dog.z - Math.cos(dog.yaw) * 0.42; if (own) placeToy(W, x, z, dog.yaw + 0.3); else { o.position.set(x, height(x, z) + 0.028, z); o.rotation.set(0, dog.yaw + 0.3, 0.03); } this.sound.play('drop'); story.dropped(z, own); this.save(); }
  beeStep(dt, cmd) {
    const { bee, story, settings: s, W } = this; bee.wantDown = cmd.down; const was = bee.on; bee.update(dt, cmd, s, this.t); bee.camera(this.cam); this.cam.updateMatrixWorld(); this.beeSat = true;
    for (const e of bee.events.splice(0)) { if (e[0] === 'missed') { this.sound.play('missed'); this.missed = (this.missed ?? 0) + 1; if (s.hints && this.missed > 1) this.once('slow', 'Ease off as the flower fills your view.', 15000); } else if (e[0] === 'edge') this.once('edge', 'The scent of flowers is behind you.', 12000); else this.sound.play(e[0], e[1]); if (e[0] === 'launch') story.left(); }
    const on = bee.on?.host; this.drinking = 0; if (on?.kind === 'flower') { const k = story.onFlower(on.name, on.onDisc(bee.on.s), bee.walking < 0.05, dt); if (k > 0 && k < 1) { this.drinking = k; this.sipT = (this.sipT ?? 0) - dt; if (this.sipT < 0) { this.sipT = 0.16; this.sound.play('sip'); } } }
    if (s.nonColour) for (const f of [W.teach, W.left, W.right]) { const d = f.centre.distanceTo(bee.p), front = bee.p.clone().sub(f.centre).dot(f.normal) > 0; const c = this.post.compiled.bee.chromaticSigmaDeg; if (front && d < Math.min(0.55, 0.045 / Math.tan((c * 2.4 * Math.PI) / 180)) && !this.desc?.[f.spec.id]) { (this.desc ??= {})[f.spec.id] = 1; this.ui.say(f.uv === 'large' ? 'This flower is dark almost to its petal tips.' : 'This flower has wide bright tips around a small dark middle.'); } else if (d > 0.7 && this.desc) delete this.desc[f.spec.id]; }
    windUniforms.uPush.value[0].set(this.dog.x, this.dog.y, this.dog.z, 0.3); windUniforms.uPush.value[1].set(0, -99, 0, 0.3); if (!was && bee.on) this.save();
  }
  once(k, text, ms) { const n = this.t * 1000; this.heard ??= {}; if (n - (this.heard[k] ?? -1e9) < ms) return; this.heard[k] = n; this.ui.say(text); }
  effects(dt) {
    const { W, story } = this; for (const e of story.events.splice(0)) { if (e.text) this.ui.say(e.text); if (e.kind === 'lift') { this.npc = { mode: 'lift', t: 0 }; setTimeout(() => this.mode === 'play' && this.animal === 'dog' && this.ui.say(`${this.key('switch')} to go with the bee.`, 7000), 4200); } if (e.kind === 'sweet') { this.sound.play('sweet'); if (e.final) this.friend = { t: 0, f: W[e.id] }; if (e.id === 'teach') setTimeout(() => this.mode === 'play' && this.story.stage === 'choose' && this.ui.say('Two more lean over the wash above you.'), 6200); } if (e.kind === 'dry') { this.sound.play('dry'); if (this.settings.hints && story.stage === 'choose' && story.misses > 0) setTimeout(() => this.mode === 'play' && this.ui.say(story.hint('bee', (a) => this.key(a), this.settings.nonColour), 8000), 5400); } if (e.kind !== 'wait') this.save(); }
    // The other bee: resting on the seam, lifting off, or gone because you are it
    const b = W.bee, n = this.npc; n.t += dt; b.visible = (this.animal === 'dog' && (n.mode === 'seam' || n.mode === 'lift' || n.mode === 'parked')) || this.trans?.to === 'dog'; // must be a real boolean: three.js draws anything that is not exactly false
    let fly = false; if (b.visible) { const start = new THREE.Vector3(), nn = new THREE.Vector3(); W.toyHost.point([0.30, 0], start, nn); if (n.mode === 'seam') { b.position.copy(start).addScaledVector(nn, 0.0046); b.rotation.set(0, 1.9 + Math.sin(this.t * 0.7) * 0.3, 0); } else if (n.mode === 'parked') { b.position.copy(this.bee.p).addScaledVector(this.bee.n, -0.001); b.rotation.set(0, this.bee.yaw + Math.PI, 0); if (!this.bee.on) { fly = true; b.position.y += 0.006 * Math.sin(this.t * 2.1); } } else { fly = true; const k = Math.min(n.t / 5.5, 1), e = k * k * (3 - 2 * k), end = W.left.centre.clone().lerp(W.right.centre, 0.5).add(new THREE.Vector3(0.02 * Math.sin(this.t * 1.7), 0.06 + 0.02 * Math.sin(this.t * 2.3), 0.16)); start.addScaledVector(nn, 0.0046); const a = k * 7; b.position.copy(start).lerp(end, e); const rr = 0.13 * Math.sin(Math.PI * Math.min(1, k * 1.05)); b.position.x += Math.cos(a) * rr; b.position.z += Math.sin(a) * rr; b.rotation.set(0.1, -a + 0.4, 0); } b.userData.pose(this.t, fly); }
    if (this.friend) { const F = this.friend; F.t += dt; const g = W.bee2, k = Math.min(1, F.t / 5), h = F.f.host, st = [0.028, 0.012], p = h.point(st, new THREE.Vector3()).addScaledVector(F.f.normal, 0.0046); const far = p.clone().addScaledVector(F.f.normal, 0.7).add(new THREE.Vector3(-0.5, 0.3, 0.1)); const e = 1 - (1 - k) ** 2.2; g.visible = true; g.position.copy(far).lerp(p, e); g.up.copy(F.f.normal); const m = new THREE.Matrix4().makeBasis(new THREE.Vector3(1, 0, 0).addScaledVector(F.f.normal, -F.f.normal.x).normalize(), F.f.normal, new THREE.Vector3()); if (k < 1) g.lookAt(p); else { const x = new THREE.Vector3().setFromMatrixColumn(m, 0); m.makeBasis(x, F.f.normal, x.clone().cross(F.f.normal)); g.quaternion.setFromRotationMatrix(m); } g.userData.pose(this.t, k < 1); }
    this.muzzle.visible = this.animal === 'dog' && this.settings.muzzle && !this.trans; this.body.visible = this.animal === 'bee' && !this.trans; const L = this.body.userData; L.legs.visible = !!this.bee.on; L.legs.position.y = this.drinking ? -0.0003 * Math.sin(this.t * 9) : 0; L.ant.rotation.x = 0.06 * Math.sin(this.t * 3.1) + (this.drinking ? -0.25 : 0);
    for (const f of W.flowers) { const P = f.head.userData.pollen; if (P) P.visible = this.animal === 'bee' && f.centre.distanceTo(this.cam.position) < 0.075; if (f.hairs) f.hairs.visible = this.cam.position.distanceTo(f.centre) < 2.2 || Math.hypot(this.cam.position.x - f.base.x, this.cam.position.z - f.base.z) < 1.4; }
  }
  soundState() { const c = this.cam.position, dog = this.animal === 'dog'; const near = dog ? 0 : Math.max(0, 1 - (c.y - height(c.x, c.z)) / 0.4) * grassDensity(c.x, c.z); return { cam: this.cam, t: this.t, animal: this.animal, frozen: this.frozen || this.mode !== 'play', flying: !this.bee.on, speed: dog ? this.dog.speed ?? 0 : this.bee.v.length(), shelter: near, brush: dog ? grassDensity(this.dog.x, this.dog.z) * Math.min(1, (this.dog.speed ?? 0) / 3) * 0.13 : 0, npc: this.W.bee.position, npcFlying: this.W.bee.visible && (this.npc.mode === 'lift' || (this.npc.mode === 'parked' && !this.bee.on)) }; }
  // ---- drawing
  draw(force = false) {
    const r = this.renderer, c = this.cam; c.updateMatrixWorld(); const f = new THREE.Vector3(0, 0, -1).applyQuaternion(c.quaternion); fitShadows(this.W, c, f, force || this.frame < 3); this.post.opts.species = this.mode === 'title' || this.mode === 'load' ? 'human' : this.animal; r.info.reset(); r.setRenderTarget(this.post.scene); r.clear(); r.render(this.W.scene, c); this.info = { ...r.info.render }; r.setRenderTarget(null); this.post.render(c);
  }
  tick(dt) {
    const I = this.input; I.poll(dt);
    if (this.mode === 'play') {
      if (I.pressed('pause')) { this.pause(); I.end(); return; }
      if (I.pressed('hint') && !this.frozen) this.ui.say(this.story.hint(this.animal, (a) => this.key(a), this.settings.nonColour), 9000);
      if (I.pressed('photo') && !this.trans) { if (this.photo) this.unfreeze(); else { this.unfreeze(); this.freeze(); this.photo = true; this.photoHuman = false; this.ui.say(`Photo mode. ${this.framed ? '' : 'Enter saves a matched pair. '}${this.key('compare')} flips the view. ${this.key('photo')} leaves.`, 6000); } }
      else if (this.photo) { if (I.pressed('compare')) this.photoHuman = !this.photoHuman; if (I.pressed('split')) this.splitX = this.splitX ? 0 : 0.5; if (I.keys.has('Enter') && !this.saving && !this.framed) { this.saving = true; this.savePhotos().finally(() => setTimeout(() => (this.saving = false), 500)); } }
      else if (this.settings.compareToggle) { if (I.pressed('compare')) this.frozen ? this.unfreeze() : this.freeze(); if (I.pressed('split')) { if (!this.frozen) { this.freeze(); this.splitX = 0.5; } else this.splitX = this.splitX ? 0 : 0.5; } }
      else { if (I.pressed('split')) { if (this.frozen && this.splitHold) { this.splitHold = false; this.unfreeze(); } else { if (!this.frozen) this.freeze(); this.splitHold = true; this.splitX = 0.5; } } if (I.held('compare') && !this.frozen) this.freeze(); if (this.frozen && !this.splitHold && !I.held('compare')) this.unfreeze(); if (!this.frozen) this.splitHold = false; }
      if (this.frozen) { const l = I.takeLook(); if (this.splitX) this.splitX = clamp(this.splitX + l[0] * 0.35, 0.03, 0.97); if (I.keys.has('Digit1')) this.breakdown = 'colour'; if (I.keys.has('Digit2')) this.breakdown = 'detail'; if (I.keys.has('Digit3')) this.breakdown = 'all'; this.compareView(); this.ui.cap.classList.toggle('photo', !!this.photo); }
      else this.step(dt);
    } else if (this.mode === 'title') { this.t += dt; updatePatch(this.W, this.t, dt); this.npc ??= { mode: 'seam', t: 0 }; this.muzzle.visible = this.body.visible = false; windUniforms.uPush.value[0].set(0, -99, 0, 0.3); windUniforms.uPush.value[1].set(0, -99, 0, 0.3); }
    I.end();
  }
  loop(now) {
    requestAnimationFrame((n) => this.loop(n)); if (this.mode === 'lost') return; const cap = this.settings.frameCap, gap = now - this.last; if (cap && gap < 1000 / cap - 1) return; const dt = Math.min(gap / 1000, 0.05); this.last = now; this.tick(dt); this.sound.update(dt, this.soundState());
    const still = this.frozen && this.wasFrozen; if (still) this.post.render(this.cam, null, false); else if (this.mode !== 'pause' || this.drawn !== 'pause') this.draw(); this.wasFrozen = this.frozen; this.drawn = this.mode; this.frame++;
    if (this.mode === 'play' && !this.frozen) { this.ms.push(gap); if (this.ms.length >= 90) { const s = [...this.ms].sort((a, b) => a - b), med = s[45]; this.stats = { median: med, p99: s[88] }; this.ms = []; const goal = cap ? 1000 / cap : 16.7; if (this.settings.autoScale) { let a = this.auto; if (med > goal * 1.18) a = Math.max(0.5, a * Math.max(0.8, Math.sqrt((goal * 1.05) / med))); else if (med < goal * 1.04 && a < 1 && (this.good = (this.good ?? 0) + 1) > 4) { a = Math.min(1, a * 1.06); this.good = 0; } if (Math.abs(a - this.auto) > 0.02) { this.auto = a; this.resize(); } } } }
    if (this.showFps && this.stats) this.ui.fps.textContent = `${(1000 / this.stats.median).toFixed(0)} fps, 99% ${this.stats.p99.toFixed(1)} ms, ${this.post.w}×${this.post.h}, ${(this.info.triangles / 1e6).toFixed(1)}M triangles, ${this.info.calls} calls, ${this.W ? this.pickQuality() : ''}`;
  }
  async savePhotos() { const o = this.post.opts, keep = { ...o }, stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19); for (const [n, a] of [['human-reference', 0], [this.animal, 1]]) { Object.assign(o, { animal: a, split: 0 }); this.post.render(this.cam, null, false); const b = await new Promise((r) => this.canvas.toBlob(r, 'image/png')); const u = URL.createObjectURL(b), l = document.createElement('a'); l.href = u; l.download = `through-their-eyes-${stamp}-${n}.png`; l.click(); setTimeout(() => URL.revokeObjectURL(u), 5000); } Object.assign(o, keep); this.ui.say('Saved two matched pictures.'); }
}
const game = new Game(); if (TEST) { globalThis.game = game; globalThis.THREE = THREE; globalThis.lib = { deal, DOG, BEE, height }; }
addEventListener('keydown', (e) => { if (e.code === 'F3') { e.preventDefault(); game.showFps = !game.showFps; game.ui.fps.textContent = ''; } }); addEventListener('beforeunload', () => game.save()); document.addEventListener('visibilitychange', () => { if (document.hidden) game.pause(); });
document.addEventListener('fullscreenchange', () => { game.settings.fullscreen = !!document.fullscreenElement; saveSettings(game.settings); });
game.build().catch((e) => { console.error(e); game.ui.progress(1, 'This computer could not start the 3D view. It needs WebGL 2.'); });
