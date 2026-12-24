import * as THREE from 'three';
import { height, clamp, lerp } from '../world/terrain-shape.js';
import { windAt } from '../world/wind.js';
import { landingSpeed } from '../../../perception/js/perception.mjs';
import { PROFILES } from '../../../perception/js/profiles.generated.mjs';
import { TOY } from '../world/toy.js';
const P = PROFILES.honeybee.parameters;
export const BEE = { r: 0.0065, eye: 0.0056, cruise: 0.62, fast: 2.3, climb: 0.55, expansion: P.landingExpansionRate.value, touchdown: P.landingTouchdownSpeed.value, maxAssist: P.landingMaxSpeed.value, ceiling: 3.2, bound: 9 };
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), m1 = new THREE.Matrix4();
// A host is anything a bee can stand on. State s is a point in the host's own coordinates, so the bee moves with it.
export class HeadHost {
  constructor(f) { this.f = f; this.kind = 'flower'; this.name = f.spec.id; }
  get matrix() { return this.f.head.matrixWorld; }
  z(rho) { const rd = this.f.rd; if (rho < rd) return 0.0034 * (1 - (rho / rd) ** 2) + 0.0052; const L = this.f.head.userData.opts.rayLen, s = (rho - rd) / 0.97; return 0.0032 + 0.27 * s - (0.36 * s * s) / L; }
  point(s, out, n) { const rho = Math.hypot(s[0], s[1]); out.set(s[0], s[1], this.z(rho)).applyMatrix4(this.matrix); n?.copy(this.f.normal); return out; }
  walk(s, d) { const lx = v3.copy(d).transformDirection(m1.copy(this.matrix).invert()); const l = Math.hypot(lx.x, lx.y) || 1, sp = d.length(); s[0] += (lx.x / l) * sp; s[1] += (lx.y / l) * sp; const R = this.f.radius * 0.80, r = Math.hypot(s[0], s[1]); if (r > R) { s[0] *= R / r; s[1] *= R / r; } }
  // signed gap to the front face, plus where that is
  gap(p) { v1.copy(p).applyMatrix4(m1.copy(this.matrix).invert()); const rho = Math.hypot(v1.x, v1.y); return { rho, d: v1.z - this.z(Math.min(rho, this.f.radius)), s: [v1.x, v1.y], in: rho < this.f.radius * 0.93 }; }
  onDisc(s) { return Math.hypot(s[0], s[1]) < this.f.rd * 1.12; }
}
export class ToyHost {
  constructor(toy) { this.toy = toy; this.kind = 'toy'; this.name = 'toy'; }
  point(s, out, n) { const p = this.toy.userData.surfaceAt(s[0], s[1], Math.abs(s[1]) < 0.16 ? 0.0036 : 0.0005), q = this.toy.userData.surfaceAt(s[0], s[1], 0.02); out.set(...p); n?.set(...q).sub(out).transformDirection(this.toy.matrixWorld); return out.applyMatrix4(this.toy.matrixWorld); }
  walk(s, d) { v3.copy(d).applyQuaternion(this.toy.quaternion.clone().invert()); s[0] = clamp(s[0] + v3.x / TOY.len, 0.08, 0.92); const c = Math.cos(s[1]), k = Math.sin(s[1]); s[1] = clamp(s[1] + (v3.z * c - v3.y * k) / TOY.r, -1.1, 1.1); }
  gap(p) { v1.copy(p).applyMatrix4(m1.copy(this.toy.matrixWorld).invert()); const t = v1.x / TOY.len + 0.5, a = Math.atan2(v1.z, v1.y), d = Math.hypot(v1.y, v1.z) - TOY.r; return { d, s: [clamp(t, 0.05, 0.95), a], in: t > 0.03 && t < 0.97 && Math.abs(a) < 1.1, rho: 0 }; }
}
export class LeafHost {
  constructor(L) { this.L = L; this.kind = 'leaf'; this.name = 'leaf'; const p = L.lf.geometry.attributes.position; this.grid = p; }
  loc(s) { const u = clamp(s[0], 0, 1) * 18, v = clamp(s[1], 0, 1) * 22, i = Math.min(17, u | 0), j = Math.min(21, v | 0), f = u - i, g = v - j, P = this.grid; const at = (a, b, c) => P.getComponent(b * 19 + a, c); return [0, 1, 2].map((c) => lerp(lerp(at(i, j, c), at(i + 1, j, c), f), lerp(at(i, j + 1, c), at(i + 1, j + 1, c), f), g)); }
  point(s, out, n) { out.set(...this.loc(s)); n?.set(0, 0, 1).transformDirection(this.L.lf.matrixWorld); if (n && n.y < 0) n.negate(); out.applyMatrix4(this.L.lf.matrixWorld); if (n) out.addScaledVector(n, 0.0006); return out; }
  walk(s, d) { v3.copy(d).transformDirection(m1.copy(this.L.lf.matrixWorld).invert()); const k = d.length() / this.L.S; s[0] = clamp(s[0] + v3.x * k * 1.5, 0.12, 0.88); s[1] = clamp(s[1] + v3.y * k, 0.10, 0.90); }
  gap(p) { v1.copy(p).applyMatrix4(m1.copy(this.L.lf.matrixWorld).invert()); const S = this.L.S, t = v1.y / S; if (t < 0.05 || t > 0.93) return { d: 9, in: false }; const w = 0.40 * Math.pow(Math.sin(Math.PI * Math.pow(t * 0.965 + 0.035, 0.58)), 0.85) * S, u = v1.x / w; if (Math.abs(u) > 0.95) return { d: 9, in: false }; const s = [0.5 + u / 2, t], q = this.loc(s); v2.set(0, 0, 1).transformDirection(this.L.lf.matrixWorld); const up = v2.y >= 0 ? 1 : -1; return { d: (v1.z - q[2]) * up, s, in: true, up }; }
}
export class Bee {
  constructor(W) { this.W = W; this.hosts = [...W.flowers.map((f) => (f.host = new HeadHost(f))), (W.toyHost = new ToyHost(W.toy))]; this.leafHosts = W.flowers.flatMap((f) => f.leaves.map((L) => new LeafHost(L))); this.p = new THREE.Vector3(); this.v = new THREE.Vector3(); this.events = []; this.n = new THREE.Vector3(0, 1, 0); this.cool = 0; this.reset(); }
  reset() { this.sit(this.W.toyHost, [0.30, 0.0], { yaw: this.W.toy.rotation.y - Math.PI / 2, pitch: 0.06 }); this.v.set(0, 0, 0); this.roll = 0; }
  sit(host, s, look) { this.on = { host, s: [...s] }; this.gaze = look || host.kind !== 'flower' ? 0 : 1; if (look) { this.yaw = look.yaw; this.pitch = look.pitch; } this.land = 1; this.v.set(0, 0, 0); this.place(); }
  // After touchdown the head lifts from the surface to look across it. Any look input takes over at once.
  settleGaze(dt, moved) { if (!this.gaze) return; if (moved) { this.gaze = 0; return; } this.gaze = Math.max(0, this.gaze - dt / 1.5); const n = this.n, up = v1.set(0, 1, 0).addScaledVector(n, -n.y).normalize().multiplyScalar(0.86).addScaledVector(n, -0.40).normalize(); const yaw = Math.atan2(n.x, n.z), pitch = Math.min(1.02, Math.asin(up.y)); const k = 1 - Math.exp(-3.2 * dt); let d = yaw - this.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); this.yaw += d * k; this.pitch += (pitch - this.pitch) * k; }
  place() { this.on.host.point(this.on.s, this.p, this.n); this.p.addScaledVector(this.n, BEE.eye); }
  launch() { if (!this.on) return; const n = this.n.clone(); this.v.copy(n).multiplyScalar(0.38); this.v.y += 0.16; this.p.addScaledVector(n, 0.006); if (this.on.host.f) this.on.host.f.kickV.addScaledVector(n, -0.05); this.on = null; this.cool = 0.55; this.events.push(['launch']); }
  safeSpots() { return [this.W.toyHost, ...this.hosts.filter((h) => h.kind === 'flower')]; }
  update(dt, cmd, opt, t) {
    this.cool = Math.max(0, this.cool - dt); this.yaw -= cmd.look[0]; this.pitch = clamp(this.pitch - cmd.look[1] * (opt.invertFlight ? -1 : 1), -1.45, 1.35);
    const [mx, my] = cmd.move, cy = Math.cos(this.yaw), sy = Math.sin(this.yaw), cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    if (this.on) {
      this.settleGaze(dt, Math.abs(cmd.look[0]) + Math.abs(cmd.look[1]) > 0.004);
      const f = v1.set(-sy * cp, sp, -cy * cp), r = v2.set(cy, 0, -sy); const up = v3.copy(this.n); const face = f.clone().addScaledVector(up, -f.dot(up)); if (face.lengthSq() < 0.05) { face.set(0, 1, 0).addScaledVector(up, -up.y); } face.normalize(); const side = face.clone().cross(up).normalize(); if (side.dot(r) < 0) side.negate();
      const d = face.multiplyScalar(my).add(side.multiplyScalar(mx)); const amt = Math.min(1, d.length()); if (amt > 0.05) { d.normalize().multiplyScalar(0.021 * (cmd.fast ? 1.9 : 1) * amt * dt); this.on.host.walk(this.on.s, d); this.walked = (this.walked ?? 0) + d.length(); if (this.walked > 0.0035) { this.walked = 0; this.events.push(['tarsus']); } } this.walking = amt;
      this.place(); this.roll *= Math.exp(-6 * dt); if (cmd.up || cmd.useHit) this.launch(); return;
    }
    // Flight: thrust toward a wanted velocity, with drag and a light push from the wind
    const top = cmd.fast ? BEE.fast : BEE.cruise; const want = new THREE.Vector3(-sy * cp * my + cy * mx * 0.8, sp * my, -cy * cp * my - sy * mx * 0.8).multiplyScalar(top); want.y += ((cmd.up ? 1 : 0) - (cmd.down ? 1 : 0)) * BEE.climb;
    this.assist = 0; let near = null; for (const h of this.hosts) { const g = h.gap(this.p); if (g.in && g.d > -0.003 && g.d < 0.16 && (!near || g.d < near.g.d)) near = { h, g }; }
    if (near && opt.landingAssist && !this.cool) {
      const n = near.h.kind === 'flower' ? near.h.f.normal : v2.set(0, 1, 0); const vn = -want.dot(n);
      if (vn > 0.02) { const lim = landingSpeed(Math.max(near.g.d, 0), BEE.expansion, BEE.touchdown, BEE.maxAssist); if (vn > lim) { want.addScaledVector(n, vn - lim); this.assist = 1; } if (near.h.kind === 'flower' && near.g.d < 0.09) { const lat = v3.set(-near.g.s[0], -near.g.s[1], 0).transformDirection(near.h.matrix); want.addScaledVector(lat, Math.min(0.10, near.g.rho * 1.6)); } }
    }
    const acc = 1 - Math.exp(-(want.lengthSq() > 0.001 ? 5.2 : 3.6) * dt); this.v.lerp(want, acc); if (this.assist) this.v.lerp(want, 1 - Math.exp(-14 * dt)); const w = windAt(this.p.x, this.p.z, t); const gust = opt.reducedMotion ? 0.02 : 0.05; this.v.x += w[0] * gust * dt * 2; this.v.z += w[1] * gust * dt * 2;
    const steps = Math.max(1, Math.ceil((this.v.length() * dt) / 0.004)), h = dt / steps; for (let i = 0; i < steps && !this.on; i++) { this.p.addScaledVector(this.v, h); this.collide(opt); }
    const lat = this.v.x * cy - this.v.z * sy; const bank = opt.reducedMotion ? 0 : clamp(-lat * 0.16 + cmd.look[0] * -1.2, -0.21, 0.21) * (1 - 0.6 * opt.stabilise); this.roll += (bank - this.roll) * (1 - Math.exp(-5 * dt)); this.walking = 0;
  }
  bounce(n, depth, soft = 0.25) { this.p.addScaledVector(n, depth); const vn = this.v.dot(n); if (vn < 0) { this.v.addScaledVector(n, -vn * (1 + soft)); if (vn < -0.25 && !this.cool) { this.events.push(['tap', -vn]); this.cool = 0.12; } } }
  collide(opt) {
    const p = this.p, g = height(p.x, p.z) + BEE.r + 0.003; if (p.y < g) this.bounce(v1.set(0, 1, 0), g - p.y, 0); const top = BEE.ceiling; if (p.y > top) { p.y = top; this.v.y = Math.min(0, this.v.y); } const b = Math.hypot(p.x, p.z); if (b > BEE.bound) { this.bounce(new THREE.Vector3(-p.x / b, 0, -p.z / b), b - BEE.bound, 0); this.events.push(['edge']); }
    for (const c of this.W.colliders) if (p.y < c.y1 && p.y > c.y0) { const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz), R = c.r + BEE.r; if (d < R) this.bounce(new THREE.Vector3(dx / d, 0, dz / d), R - d); }
    for (const f of this.W.flowers) { if (Math.hypot(p.x - f.base.x, p.z - f.base.z) > 0.6) continue; const s = f.stemHit(p, BEE.r); if (s) { f.kickV.addScaledVector(s.n, -0.02 * Math.max(0, -this.v.dot(s.n))); this.bounce(s.n, s.depth); } }
    for (const h of this.hosts) { const q = h.gap(p); if (!q.in || q.d > BEE.r || q.d < -0.022) continue; const n = h.kind === 'flower' ? h.f.normal : h.point(q.s, v2, v3) && v3.clone();
      if (h.kind === 'flower' && q.d < -0.010) { this.bounce(n.clone().negate(), 0.022 + q.d); continue; }
      const vn = -this.v.dot(n), lim = opt.landingAssist ? 0.75 : 0.22; if (vn >= -0.03 && vn < lim && !this.cool) { this.sit(h, q.s); if (h.f) h.f.kickV.addScaledVector(n, -0.10 - vn * 0.25); this.events.push(['land', h]); return; } if (vn >= lim) { this.events.push(['missed', h]); this.cool = 0.5; } this.bounce(n, BEE.r - q.d, 0.55); }
    for (const h of this.leafHosts) { const wp = h.L.lf.matrixWorld.elements; if (Math.abs(p.x - wp[12]) + Math.abs(p.y - wp[13]) + Math.abs(p.z - wp[14]) > 0.35) continue; const q = h.gap(p); if (!q.in || Math.abs(q.d) > BEE.r) continue; h.point(q.s, v2, v3); const n = v3.clone(), top2 = q.d >= 0; const vn = this.v.dot(n); if (top2 && vn < 0.02 && vn > -0.5 && !this.cool && this.wantDown) { this.sit(h, q.s); this.events.push(['land', h]); return; } this.bounce(top2 ? n : n.negate(), BEE.r - Math.abs(q.d)); }
  }
  camera(cam) { cam.position.copy(this.p); cam.rotation.order = 'YXZ'; cam.rotation.set(this.pitch, this.yaw, this.roll); }
}
