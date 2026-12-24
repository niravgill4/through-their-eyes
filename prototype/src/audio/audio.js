import { windAt } from '../world/wind.js';
// All sound is synthesised at run time. It is stylised player feedback, not field recording.
export class Sound {
  constructor(settings) { this.s = settings; this.ctx = null; this.caption = () => {}; this.dropT = 1; this.last = {}; }
  start() {
    if (this.ctx) { this.ctx.resume?.(); return; } const C = globalThis.AudioContext ?? globalThis.webkitAudioContext; if (!C) return; const c = (this.ctx = new C()); this.master = c.createGain(); const lim = c.createDynamicsCompressor(); this.master.connect(lim).connect(c.destination); this.amb = c.createGain(); this.ani = c.createGain(); this.amb.connect(this.master); this.ani.connect(this.master);
    const len = c.sampleRate * 3, buf = (this.noise = c.createBuffer(1, len, c.sampleRate)), d = buf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const loop = (type, f, q, g, out) => { const s = c.createBufferSource(); s.buffer = buf; s.loop = true; s.loopStart = Math.random(); const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; const k = c.createGain(); k.gain.value = g; s.connect(b).connect(k).connect(out); s.start(); return { b, k }; };
    this.wind = loop('lowpass', 260, 0.4, 0.10, this.amb); this.grass = loop('bandpass', 3400, 0.6, 0.0, this.amb); this.brush = loop('bandpass', 2300, 0.7, 0, this.ani); this.air = loop('bandpass', 700, 0.5, 0, this.ani);
    this.cicada = loop('bandpass', 5200, 14, 0.0, this.amb);
    const hum = (out) => { const g = c.createGain(); g.gain.value = 0; const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1300; const o = [[1, 0.55], [2, 0.32], [3, 0.12], [4.01, 0.05]].map(([m, a]) => { const q = c.createOscillator(); q.type = m < 3 ? 'triangle' : 'sine'; q.frequency.value = 228 * m; const k = c.createGain(); k.gain.value = a; q.connect(k).connect(f); q.start(); return [q, m]; }); f.connect(g).connect(out); return { g, o, f }; };
    this.own = hum(this.ani); this.pan = c.createPanner(); this.pan.panningModel = 'HRTF'; this.pan.refDistance = 0.25; this.pan.rolloffFactor = 1.6; this.pan.connect(this.ani); this.other = hum(this.pan); this.volumes();
  }
  volumes() { if (!this.ctx) return; const t = this.ctx.currentTime; this.master.gain.setTargetAtTime(this.s.volMaster ** 2, t, 0.05); this.amb.gain.setTargetAtTime(this.s.volAmbience ** 2 * 1.4, t, 0.05); this.ani.gain.setTargetAtTime(this.s.volAnimal ** 2 * 1.4, t, 0.05); }
  burst({ f = 1200, q = 1, g = 0.2, a = 0.004, d = 0.08, type = 'bandpass', out, pos, f2 }) { const c = this.ctx; if (!c || c.state !== 'running') return; const s = c.createBufferSource(); s.buffer = this.noise; const b = c.createBiquadFilter(); b.type = type; b.frequency.setValueAtTime(f, c.currentTime); if (f2) b.frequency.exponentialRampToValueAtTime(f2, c.currentTime + a + d); b.Q.value = q; const k = c.createGain(), t = c.currentTime; k.gain.setValueAtTime(0, t); k.gain.linearRampToValueAtTime(g, t + a); k.gain.exponentialRampToValueAtTime(1e-4, t + a + d); s.connect(b).connect(k); this._out(k, pos, out); s.start(t, Math.random() * 2, a + d + 0.05); }
  tone({ f = 440, g = 0.1, a = 0.02, d = 0.5, type = 'sine', out, pos, f2, at = 0 }) { const c = this.ctx; if (!c || c.state !== 'running') return; const o = c.createOscillator(); o.type = type; const t = c.currentTime + at; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + a + d); const k = c.createGain(); k.gain.setValueAtTime(0, t); k.gain.linearRampToValueAtTime(g, t + a); k.gain.exponentialRampToValueAtTime(1e-4, t + a + d); o.connect(k); this._out(k, pos, out); o.start(t); o.stop(t + a + d + 0.05); }
  _out(n, pos, out) { if (pos) { const p = this.ctx.createPanner(); p.refDistance = 0.4; p.rolloffFactor = 1.2; p.positionX.value = pos.x; p.positionY.value = pos.y; p.positionZ.value = pos.z; n.connect(p).connect(out ?? this.amb); } else n.connect(out ?? this.ani); }
  update(dt, S) {
    const c = this.ctx; if (!c) return; const t = c.currentTime, set = (p, v, k = 0.12) => p.setTargetAtTime(v, t, k), L = c.listener, p = S.cam.position, e = S.cam.matrixWorld.elements; if (L.positionX) { L.positionX.value = p.x; L.positionY.value = p.y; L.positionZ.value = p.z; L.forwardX.value = -e[8]; L.forwardY.value = -e[9]; L.forwardZ.value = -e[10]; L.upX.value = e[4]; L.upY.value = e[5]; L.upZ.value = e[6]; }
    const w = windAt(p.x, p.z, S.t), g = Math.hypot(w[0], w[1]); const shelter = S.shelter ?? 0, quiet = S.frozen ? 0.25 : 1; set(this.wind.k.gain, (0.05 + 0.16 * g) * (1 - 0.6 * shelter) * quiet); set(this.wind.b.frequency, 180 + 330 * g * (1 - 0.5 * shelter)); set(this.grass.k.gain, (0.004 + 0.020 * g) * quiet * (1 + shelter)); set(this.cicada.k.gain, 0.030 * quiet * (0.5 + 0.5 * Math.sin(S.t * 0.21)) * (0.8 + 0.2 * Math.sin(S.t * 38)), 0.02); set(this.brush.k.gain, S.frozen ? 0 : S.brush ?? 0, 0.06);
    const bee = S.animal === 'bee' && !S.frozen, fl = bee && S.flying; set(this.own.g.gain, fl ? 0.030 + 0.022 * Math.min(1, S.speed) : 0, 0.05); const pitch = 1 + 0.10 * Math.min(1.5, S.speed) + 0.015 * Math.sin(S.t * 7); for (const [o, m] of this.own.o) set(o.frequency, 222 * m * pitch, 0.05); set(this.air.k.gain, fl ? 0.03 * Math.min(1.5, S.speed) : S.animal === 'dog' && !S.frozen ? 0.012 * Math.max(0, S.speed - 2.5) : 0);
    if (S.npc) { this.pan.positionX.value = S.npc.x; this.pan.positionY.value = S.npc.y; this.pan.positionZ.value = S.npc.z; } set(this.other.g.gain, S.npcFlying && !S.frozen ? 0.16 : 0, 0.05);
    if (!S.frozen && (this.dropT -= dt) < 0) { this.dropT = 1.2 + Math.random() * 5; const q = { x: p.x + (Math.random() - 0.5) * (bee ? 0.5 : 3), y: p.y + (bee ? 0.15 : -0.2), z: p.z + (Math.random() - 0.5) * (bee ? 0.5 : 3) }; this.tone({ f: (bee ? 520 : 1300) + Math.random() * 500, f2: bee ? 260 : 700, g: bee ? 0.16 : 0.05, a: 0.002, d: bee ? 0.13 : 0.05, pos: q, out: this.amb }); if (bee) this.burst({ f: 900, g: 0.10, d: 0.05, pos: q, out: this.amb }); }
  }
  play(e, a, b, d) {
    if (e === 'step') { const wet = b, gr = d; this.burst({ f: wet > 0.5 ? 480 : 260, f2: 120, g: 0.10 + 0.03 * a, d: 0.07, type: 'lowpass' }); this.burst({ f: 2600, g: 0.02 + 0.07 * gr, d: 0.09 }); }
    else if (e === 'sniff') { this.burst({ f: 1500, f2: 2300, q: 1.2, g: 0.09, a: 0.05, d: 0.10 }); }
    else if (e === 'pick') { this.burst({ f: 700, g: 0.16, d: 0.12 }); this.burst({ f: 2000, g: 0.05, d: 0.2 }); }
    else if (e === 'drop') this.burst({ f: 220, f2: 90, g: 0.35, d: 0.14, type: 'lowpass' });
    else if (e === 'land') { this.burst({ f: 420, f2: 160, g: 0.20, d: 0.07, type: 'lowpass' }); this.burst({ f: 3800, g: 0.03, d: 0.05 }); }
    else if (e === 'tap') this.burst({ f: 900, g: 0.12, d: 0.04 });
    else if (e === 'missed') { this.burst({ f: 500, f2: 200, g: 0.28, d: 0.10, type: 'lowpass' }); this.burst({ f: 1800, g: 0.06, d: 0.18 }); }
    else if (e === 'tarsus') this.burst({ f: 4200 + Math.random() * 1500, g: 0.018, d: 0.018 });
    else if (e === 'sip') this.tone({ f: 330 + Math.random() * 60, f2: 520, g: 0.018, a: 0.03, d: 0.06 });
    else if (e === 'sweet') [261.6, 329.6, 392, 523.3].forEach((f, i) => this.tone({ f, g: 0.045, a: 0.25, d: 2.6, at: i * 0.16 }));
    else if (e === 'dry') { this.burst({ f: 2600, g: 0.06, d: 0.10 }); this.tone({ f: 196, f2: 174, g: 0.05, a: 0.04, d: 0.5 }); }
    else if (e === 'freeze') this.tone({ f: 620, f2: 410, g: 0.02, a: 0.01, d: 0.22 }); else if (e === 'thaw') this.tone({ f: 410, f2: 620, g: 0.02, a: 0.01, d: 0.18 });
    const cap = { sniff: 'sniffing', land: 'feet catch on the surface', missed: 'too fast, glancing off', pick: 'canvas creaks', drop: 'soft thud', dry: 'dry scrape' }[e]; if (cap && this.s.captions && performance.now() - (this.last[e] ?? -1e9) > 4000) { this.last[e] = performance.now(); this.caption(cap); }
  }
}
