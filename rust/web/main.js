import { makeGL } from './gl.js';
import { Sound } from './sound.js';

const $ = (id) => document.getElementById(id), query = new URLSearchParams(location.search), TEST = query.has('test');
const HOLD = { KeyW: 0, ArrowUp: 0, KeyS: 1, ArrowDown: 1, KeyA: 2, ArrowLeft: 2, KeyD: 3, ArrowRight: 3, ShiftLeft: 4, ShiftRight: 4, Space: 5, KeyQ: 6, KeyF: 7, KeyC: 8 };
const PRESS = { Tab: 0, KeyE: 1, KeyH: 2 }, COMPARE = 8;
const DEFAULTS = { research: false, sensitivity: 1, invert: false, landing: true, reduced: matchMedia('(prefers-reduced-motion:reduce)').matches, toggle: false, auto: true, volume: 0.7, text: 1, muzzle: true };
const set = { ...DEFAULTS }; try { Object.assign(set, JSON.parse(localStorage.getItem('tte-rust') ?? '{}')); } catch { /* play with defaults */ }
const canvas = $('view'), sound = new Sound();
let W, G, mode = 'load', locked = false, dragging = false, wantUnlock = false, last = 0, compare = false, device = 'keys', showRate = false;

// ---------- words over the picture ----------
let capTimer = 0;
const say = (t, s = 2.5 + t.length * 0.055) => { $('cap').textContent = t; $('cap').classList.add('on'); clearTimeout(capTimer); capTimer = setTimeout(() => $('cap').classList.remove('on'), s * 1000); };
const read = () => { for (let n; (n = W.poll()); ) { const t = new TextDecoder().decode(new Uint8Array(W.memory.buffer, W.text(), n)), body = t.slice(1); if (t[0] === 'c') { say(body); if (/^Sweet|^The same markings|^Canvas, rope, home\. Yours|^Home, and/.test(body)) sound.note(); } else if (t[0] === 'b') { $('black').classList.add('on'); setTimeout(() => $('black').classList.remove('on'), 650); } else if (t[0] === 'n') $('nose').textContent = body; else if (t[0] === 's') sound.puff(320, 0.10 + 0.05 * Math.min(4, +body), 0.12); else if (t[0] === 'l') sound.puff(900, 0.10, 0.07); else if (t[0] === 't') sound.puff(500, 0.25, 0.10); } };

// ---------- menus ----------
const panes = ['title', 'pause', 'settings', 'controls', 'facts']; let back = 'title';
function pane(name) { for (const p of panes) $(p).hidden = p !== name; if (name) { if (name === 'title' || name === 'pause') back = name; $(name).querySelector('button').focus({ preventScroll: true }); } $('hud').hidden = !!name; }
function lock() { if (locked || !canvas.requestPointerLock) return; try { canvas.requestPointerLock()?.catch?.(() => {}); } catch { /* dragging still looks around */ } }
function play() { mode = 'play'; pane(null); W.play(1); sound.start(); lock(); canvas.focus(); }
function pause() { if (mode !== 'play') return; mode = 'pause'; setCompare(false); W.play(0); pane('pause'); if (locked) { wantUnlock = true; document.exitPointerLock(); } }
let chapter = 0;
const begin = (n) => { chapter = n; W.restart(n); $('nose').textContent = ''; play(); };
const actions = { flowers: () => begin(0), retrieve: () => begin(1), again: () => begin(chapter), chapters: () => pane('title'), resume: play, back: () => pane(back), settings: () => pane('settings'), controls: () => pane('controls'), facts: () => pane('facts') };
document.addEventListener('click', (e) => { const a = e.target.closest('[data-do]')?.dataset.do; if (a) actions[a](); });
function apply() {
  W.option(0, +set.research); W.option(1, +set.reduced); W.option(2, +set.landing); W.option(3, +(set.auto && !TEST)); W.option(4, +set.muzzle); sound.setVolume(set.volume); document.documentElement.style.setProperty('--ts', set.text);
  try { localStorage.setItem('tte-rust', JSON.stringify(set)); } catch { /* not kept */ }
}
function bindSettings() { for (const el of document.querySelectorAll('[data-set]')) { const k = el.dataset.set, box = el.type === 'checkbox'; if (box) el.checked = set[k]; else el.value = typeof set[k] === 'boolean' ? +set[k] : set[k]; el.addEventListener('input', () => { set[k] = box ? el.checked : k === 'research' ? el.value === '1' : +el.value; apply(); }); } }

// ---------- input ----------
function setCompare(on) { if (compare === on) return; compare = on; W.hold(COMPARE, +on); $('tag').classList.toggle('on', on); }
function press(i) { if (compare) return; if (i !== 0) { W.press(i); return; } if (W.info(13)) { say('This walk is the dog\'s alone.'); return; } if (!W.info(2)) { say('The dog has something to find first.'); return; } $('black').classList.add('on'); setTimeout(() => { W.press(0); $('nose').textContent = ''; say(W.info(1) ? 'You are the bee. Hold W to fly where you look. Hold C to see what a person would.' : 'You are the dog.'); $('black').classList.remove('on'); }, set.reduced ? 0 : 190); }
addEventListener('keydown', (e) => {
  if (e.code === 'F3') { e.preventDefault(); showRate = !showRate; $('rate').hidden = !showRate; return; }
  if (mode !== 'play') { if (e.code === 'Escape' && mode === 'pause') $('pause').hidden ? pane(back) : play(); else if (e.code === 'Escape' && mode === 'title') pane('title'); return; }
  device = 'keys'; if (e.code === 'Tab' || e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault(); if (e.repeat) return;
  if (e.code === 'Escape') return pause();
  if (HOLD[e.code] === COMPARE) setCompare(set.toggle ? !compare : true); else if (e.code in HOLD) W.hold(HOLD[e.code], 1); else if (e.code in PRESS) press(PRESS[e.code]);
});
addEventListener('keyup', (e) => { if (!W || mode !== 'play' || !(e.code in HOLD)) return; if (HOLD[e.code] === COMPARE) { if (!set.toggle) setCompare(false); } else W.hold(HOLD[e.code], 0); });
addEventListener('blur', () => { if (mode === 'play' && !TEST) pause(); });
canvas.addEventListener('mousedown', (e) => { if (mode !== 'play') return; if (e.button === 2) setCompare(set.toggle ? !compare : true); if (e.button === 0) { dragging = true; lock(); } });
addEventListener('mouseup', (e) => { if (e.button === 2 && !set.toggle && mode === 'play') setCompare(false); if (e.button === 0) dragging = false; });
addEventListener('contextmenu', (e) => e.preventDefault());
const turn = (x, y) => { if (!compare) W.look(x * set.sensitivity, y * set.sensitivity * (set.invert ? -1 : 1)); }, cap = (v) => Math.max(-150, Math.min(150, v));
addEventListener('mousemove', (e) => { if (mode === 'play' && (locked || dragging)) turn(cap(e.movementX) * 0.0021, cap(e.movementY) * 0.0021); });
document.addEventListener('pointerlockchange', () => { const was = locked; locked = document.pointerLockElement === canvas; if (was && !locked && !wantUnlock) pause(); wantUnlock = false; });
// Gamepad: left stick moves, right stick looks. A up, B down, X pick up, Y change animal, LT compare, RT fast, RB sniff, View hint, Menu pause.
let padWas = [];
function pad(dt) {
  const p = [...(navigator.getGamepads?.() ?? [])].find((x) => x?.connected); if (!p) return;
  const now = p.buttons.map((b) => b.pressed || b.value > 0.4), hit = (i) => now[i] && !padWas[i], dz = (v) => (Math.abs(v) < 0.16 ? 0 : (v - Math.sign(v) * 0.16) / 0.84), [x, y, u, v] = [0, 1, 2, 3].map((i) => dz(p.axes[i] ?? 0));
  if (mode !== 'play') { const list = [...document.querySelectorAll('.pane:not([hidden]) :is(button,input,select)')], at = list.indexOf(document.activeElement), step = (hit(13) ? 1 : 0) - (hit(12) ? 1 : 0); if (step) list[(at + step + list.length) % list.length].focus(); if (hit(0)) document.activeElement?.click?.(); if (hit(1)) mode === 'pause' && $('settings').hidden && $('controls').hidden && $('facts').hidden ? play() : pane(back); }
  else {
    if (now.some(Boolean) || x || y || u || v) device = 'pad';
    if (device === 'pad') { W.stick(x, -y); turn(u * Math.abs(u) * 2.6 * dt, v * Math.abs(v) * 1.9 * dt); for (const [b, h] of [[7, 4], [0, 5], [1, 6], [5, 7]]) if (now[b] !== !!padWas[b]) W.hold(h, +now[b]); if (now[6] !== !!padWas[6]) { if (set.toggle) { if (now[6]) setCompare(!compare); } else setCompare(now[6]); } if (hit(3)) press(0); if (hit(2)) press(1); if (hit(8)) press(2); if (hit(9)) pause(); }
  }
  padWas = now;
}

// ---------- the loop ----------
let recent = [], gpuMs = 0;
function size() { const d = Math.min(devicePixelRatio || 1, 2), w = Math.max(320, Math.round(innerWidth * d)), h = Math.max(180, Math.round(innerHeight * d)); canvas.width = w; canvas.height = h; W.resize(w, h); }
function step(dt) {
  const gpu = G.timer.read(); if (gpu >= 0) gpuMs = gpuMs * 0.9 + gpu * 0.1; pad(dt);
  G.timer.start(); W.frame(dt, gpu); G.timer.stop(); read();
  const bee = W.info(1) === 1, drink = W.info(3); sound.tick(W.info(10), mode === 'play' && bee && !W.info(12), W.info(4), compare || mode !== 'play');
  $('drink').style.width = drink * 6 + 'rem'; $('drink').hidden = !(drink > 0 && drink < 1);
}
function loop(now) {
  requestAnimationFrame(loop); const ms = now - last; last = now; step(Math.min(ms / 1000, 0.25));
  if (showRate) { recent.push(ms); if (recent.length >= 60) { const s = [...recent].sort((a, b) => a - b), mean = recent.reduce((a, b) => a + b) / recent.length; $('rate').textContent = `${(1000 / mean).toFixed(0)} fps, slowest of 60: ${s.at(-1).toFixed(1)} ms, GPU ${gpuMs ? gpuMs.toFixed(1) + ' ms' : 'not reported'}, ${W.info(7)}x${W.info(8)} ${W.info(9)}x, ${(W.info(5) / 1000).toFixed(0)}k triangles, ${W.info(6)} draws`; recent = []; } }
}
async function start() {
  G = makeGL(canvas, () => W.memory); if (!G) throw new Error('This game needs WebGL 2 with floating point drawing. Try a current Chrome, Edge or Firefox with hardware acceleration turned on.');
  const packed = $('wasm').textContent.trim(), bytes = packed ? Uint8Array.from(atob(packed), (c) => c.charCodeAt(0)) : await (await fetch('tte.wasm')).arrayBuffer();
  W = (await WebAssembly.instantiate(bytes, { gl: G.imports })).instance.exports; const seed = TEST ? 7 : (Math.random() * 4e9) >>> 0;
  for (let i = 0, p = 0; p < 1; i++) { await new Promise((r) => (TEST ? setTimeout(r) : requestAnimationFrame(r))); p = W.load(i, seed); $('bar').style.width = p * 100 + '%'; }
  size(); addEventListener('resize', size); apply(); bindSettings();
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); mode = 'lost'; pane(null); say('The graphics driver restarted. Reload the page to play again.', 1e6); });
  step(0); if (G.errors.length) throw new Error('The graphics driver refused a shader.\n' + G.errors[0].slice(0, 400));
  $('load').hidden = true; mode = 'title'; pane('title');
  if (TEST) globalThis.tte = { W, G, step, set, apply, actions, setCompare, press, canvas, get mode() { return mode; } }; else requestAnimationFrame((n) => { last = n; loop(n); });
}
start().catch((e) => { $('load').hidden = false; $('load').textContent = e.message; globalThis.tteError = e.message; });
