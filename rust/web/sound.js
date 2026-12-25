// All sound is synthesised: wind, wings, paws and a soft note for nectar.
export class Sound {
  constructor() { this.volume = 0.7; }
  start() {
    if (this.c) { this.c.resume(); return; }
    try { this.c = new AudioContext(); } catch { return; }
    const c = this.c, out = (this.out = c.createGain()); out.gain.value = this.volume; out.connect(c.destination);
    const len = c.sampleRate * 3, b = (this.noise = c.createBuffer(1, len, c.sampleRate)), d = b.getChannelData(0); let l = 0; for (let i = 0; i < len; i++) { l = l * 0.96 + (Math.random() * 2 - 1) * 0.12; d[i] = l; }
    const src = c.createBufferSource(); src.buffer = b; src.loop = true; const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 520; this.wind = c.createGain(); this.wind.gain.value = 0.16; src.connect(f).connect(this.wind).connect(out); src.start();
    this.hum = c.createGain(); this.hum.gain.value = 0; const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900; this.osc = [1, 1.007].map((k) => { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 230 * k; o.connect(lp); o.start(); return o; }); lp.connect(this.hum).connect(out);
  }
  setVolume(v) { this.volume = v; if (this.out) this.out.gain.value = v; }
  tick(t, flying, speed, quiet) {
    if (!this.c) return; const n = this.c.currentTime;
    this.hum.gain.setTargetAtTime(flying && !quiet ? 0.035 + 0.02 * Math.min(1, speed) : 0, n, 0.06); for (const o of this.osc) o.frequency.setTargetAtTime(225 + 40 * Math.min(1.5, speed), n, 0.08);
    this.wind.gain.setTargetAtTime(quiet ? 0.03 : 0.13 + 0.06 * Math.sin(t * 0.7), n, 0.2);
  }
  puff(freq, gain, time) { if (!this.c) return; const c = this.c, s = c.createBufferSource(); s.buffer = this.noise; const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; const g = c.createGain(); g.gain.setValueAtTime(gain, c.currentTime); g.gain.exponentialRampToValueAtTime(0.0005, c.currentTime + time); s.connect(f).connect(g).connect(this.out); s.start(0, Math.random() * 2, time); }
  note() { if (!this.c) return; const c = this.c; [392, 587].forEach((h, i) => { const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + i * 0.14; o.frequency.value = h; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.10, t + 0.03); g.gain.exponentialRampToValueAtTime(0.0005, t + 1.1); o.connect(g).connect(this.out); o.start(t); o.stop(t + 1.2); }); }
}
