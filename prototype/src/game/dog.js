import * as THREE from 'three';
import { height, washProfile, clamp, lerp } from '../world/terrain-shape.js';
import { grassDensity } from '../world/grass.js';
// One dog: a 21 kg herding type, 50 cm at the eye. Walk 1.2, trot 2.8, sprint 6.2 m/s.
export const DOG = { eye: 0.50, sniffEye: 0.115, walk: 1.2, trot: 2.8, sprint: 6.2, radius: 0.22, bound: 24 };
export class Dog {
  constructor(W) { this.W = W; this.reset(); }
  reset() { this.x = 0.35; this.z = 7.6; this.yaw = 0.03; this.pitch = -0.05; this.vx = this.vz = 0; this.phase = 0; this.sniff = 0; this.stamina = 1; this.carry = false; this.events = []; this.y = height(this.x, this.z); this.lean = 0; }
  save() { return { x: this.x, z: this.z, yaw: this.yaw, carry: this.carry }; }
  load(s) { this.reset(); Object.assign(this, s); this.y = height(this.x, this.z); }
  update(dt, cmd, opt) {
    this.yaw -= cmd.look[0]; this.pitch = clamp(this.pitch - cmd.look[1], -1.25, 0.95);
    this.sniff += ((cmd.sniff ? 1 : 0) - this.sniff) * (1 - Math.exp(-7 * dt));
    const [mx, my] = cmd.move, f = [-Math.sin(this.yaw), -Math.cos(this.yaw)], r = [-f[1], f[0]]; let sp = Math.hypot(this.vx, this.vz);
    const amt = Math.min(1, Math.hypot(mx, my)); const fast = cmd.fast && my > 0.2 && this.stamina > 0.05 && this.sniff < 0.3; this.stamina = clamp(this.stamina + (fast ? -dt / 7 : dt / 5));
    let top = fast ? DOG.sprint : amt < 0.6 ? DOG.walk : DOG.trot; top *= 1 - 0.68 * this.sniff; if (my < 0) top = Math.min(top, 0.9); top *= 1 - 0.18 * grassDensity(this.x, this.z);
    const tx = (f[0] * my + r[0] * mx * 0.7) * top, tz = (f[1] * my + r[1] * mx * 0.7) * top; const k = 1 - Math.exp(-(amt > 0 ? 4.5 : 7) * dt); this.vx += (tx - this.vx) * k; this.vz += (tz - this.vz) * k;
    // A running dog cannot pivot: turn the momentum at a limited rate.
    let nx = this.x + this.vx * dt, nz = this.z + this.vz * dt;
    const cols = this.W.colliders; for (let it = 0; it < 2; it++) { for (const c of cols) { if (c.rock && c.y1 - this.y < 0.2) continue; const dx = nx - c.x, dz = nz - c.z, R = c.r + DOG.radius, d2 = dx * dx + dz * dz; if (d2 < R * R) { const d = Math.sqrt(d2) || 1e-4; nx = c.x + (dx / d) * R; nz = c.z + (dz / d) * R; const vn = (this.vx * dx + this.vz * dz) / d; if (vn < 0) { this.vx -= (vn * dx) / d; this.vz -= (vn * dz) / d; if (vn < -1.5) this.events.push(['bump']); } } } }
    const br = Math.hypot(nx, nz); if (br > DOG.bound) { nx *= DOG.bound / br; nz *= DOG.bound / br; this.events.push(['edge']); }
    this.x = nx; this.z = nz; const gy = height(nx, nz); this.y += (gy - this.y) * (1 - Math.exp(-14 * dt)); sp = Math.hypot(this.vx, this.vz);
    const stride = sp < 1.6 ? 0.62 : sp < 3.6 ? 0.95 : 1.7; const old = this.phase; this.phase += (sp * dt) / stride; if (sp > 0.25) for (const o of [0, 0.5]) if (Math.floor(this.phase + o) !== Math.floor(old + o)) this.events.push(['step', sp, washProfile(nx, nz), grassDensity(nx, nz)]);
    const bob = opt.reducedMotion ? 0 : (1 - 0.75 * opt.stabilise) * clamp(sp / 1.2); this.bobY = bob * (sp < 3.6 ? 0.010 : 0.030) * Math.sin(this.phase * Math.PI * 4); this.roll = opt.reducedMotion ? 0 : (1 - opt.stabilise) * 0.012 * Math.sin(this.phase * Math.PI * 2) * clamp(sp); this.speed = sp;
  }
  camera(cam) {
    const e = lerp(DOG.eye, DOG.sniffEye, this.sniff), fw = 0.30 * this.sniff; const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw); let x = this.x + fx * fw, z = this.z + fz * fw; cam.position.set(x, Math.max(this.y + e + this.bobY, height(x, z) + 0.085), z); cam.rotation.order = 'YXZ'; cam.rotation.set(this.pitch, this.yaw, this.roll);
  }
  muzzlePoint(out = new THREE.Vector3()) { const e = lerp(DOG.eye - 0.1, 0.03, this.sniff); return out.set(this.x - Math.sin(this.yaw) * (0.16 + 0.3 * this.sniff), this.y + e, this.z - Math.cos(this.yaw) * (0.16 + 0.3 * this.sniff)); }
}
