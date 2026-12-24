import { DEFAULT_BINDS } from './settings.js';
// Keyboard, mouse and gamepad, folded into the same named actions.
const PAD = { use: 2, up: 0, down: 1, switch: 3, split: 4, sniff: 5, compare: 6, fast: 7, hint: 8, pause: 9, photo: 12 };
export class Input {
  constructor(el, settings) {
    this.el = el; this.s = settings; this.keys = new Set(); this.hit = new Set(); this.look = [0, 0]; this.active = false; this.device = 'keyboard'; this.padPrev = []; this.pointer = [0, 0]; this.dragging = false; this.capture = null; this.padMenu = null; this.locked = false;
    addEventListener('keydown', (e) => { if (this.capture) { e.preventDefault(); const f = this.capture; this.capture = null; f(e.code); return; } this.device = 'keyboard'; if (this.active && (e.code === 'Tab' || e.code === 'Space' || e.code.startsWith('Arrow'))) e.preventDefault(); if (e.repeat) return; this.keys.add(e.code); for (const a in this.s.binds) if (this.s.binds[a] === e.code) this.hit.add(a); });
    addEventListener('keyup', (e) => this.keys.delete(e.code)); addEventListener('blur', () => { this.keys.clear(); this.mouseCompare = false; this.dragging = false; });
    el.addEventListener('mousedown', (e) => { if (!this.active) return; this.device = 'keyboard'; if (e.button === 2) { this.mouseCompare = true; this.hit.add('compare'); } if (e.button === 0) { this.dragging = true; this.lock(); } });
    addEventListener('mouseup', (e) => { if (e.button === 2) this.mouseCompare = false; if (e.button === 0) this.dragging = false; });
    addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('mousemove', (e) => { this.pointer = [e.clientX / innerWidth, e.clientY / innerHeight]; if (this.active && (this.locked || this.dragging)) { const m = Math.max(-150, Math.min(150, e.movementX)), n = Math.max(-150, Math.min(150, e.movementY)); this.look[0] += m * 0.0021 * this.s.sensitivity; this.look[1] += n * 0.0021 * this.s.sensitivity; } });
    document.addEventListener('pointerlockchange', () => { const was = this.locked; this.locked = document.pointerLockElement === el; if (was && !this.locked && this.active && !this.releasing) this.onUnlock?.(); this.releasing = false; });
    addEventListener('gamepadconnected', () => (this.device = 'gamepad'));
  }
  // Some embedded pages refuse pointer lock. Dragging with the left button still looks around.
  lock() { if (this.locked || !this.el.requestPointerLock) return; try { const p = this.el.requestPointerLock(); p?.catch?.(() => {}); } catch { /* drag to look instead */ } }
  unlock() { if (this.locked) { this.releasing = true; document.exitPointerLock(); } }
  poll(dt) {
    this.pad = null; for (const p of navigator.getGamepads?.() ?? []) if (p?.connected) { this.pad = p; break; } this.axes = [0, 0, 0, 0]; if (!this.pad) return;
    const dz = (x) => (Math.abs(x) < 0.16 ? 0 : (x - Math.sign(x) * 0.16) / 0.84); this.axes = [0, 1, 2, 3].map((i) => dz(this.pad.axes[i] ?? 0)); const down = this.pad.buttons.map((b) => b.pressed || b.value > 0.4);
    if (down.some(Boolean) || this.axes.some(Boolean)) this.device = 'gamepad';
    for (const a in PAD) if (down[PAD[a]] && !this.padPrev[PAD[a]]) this.hit.add(a); if (!this.active && this.padMenu) for (const [i, n] of [[12, 'up'], [13, 'down'], [14, 'left'], [15, 'right'], [0, 'ok'], [1, 'back']]) if (down[i] && !this.padPrev[i]) this.padMenu(n);
    this.padPrev = down; const c = (x) => Math.sign(x) * x * x; this.look[0] += c(this.axes[2]) * 2.6 * dt * this.s.sensitivity; this.look[1] += c(this.axes[3]) * 1.9 * dt * this.s.sensitivity;
  }
  held(a) { return this.keys.has(this.s.binds[a]) || (a === 'compare' && this.mouseCompare) || !!(this.pad && PAD[a] !== undefined && this.padPrev[PAD[a]]) || !!this.forced?.has(a); }
  pressed(a) { return this.hit.has(a); }
  move() { let x = (this.held('right') ? 1 : 0) - (this.held('left') ? 1 : 0) + this.axes[0], y = (this.held('forward') ? 1 : 0) - (this.held('back') ? 1 : 0) - this.axes[1]; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } return [x, y]; }
  takeLook() { const l = this.look; this.look = [0, 0]; return l; }
  end() { this.hit.clear(); }
  label(a, name) { return this.device === 'gamepad' ? ({ use: 'X', up: 'A', down: 'B', switch: 'Y', split: 'LB', sniff: 'RB', compare: 'LT', fast: 'RT', hint: 'View', pause: 'Menu', photo: 'D-pad up' })[a] : name(this.s.binds[a] ?? DEFAULT_BINDS[a]); }
}
