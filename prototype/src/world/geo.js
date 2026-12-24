import * as THREE from 'three';
// Small geometry toolkit. Builders collect arrays, then merge into one BufferGeometry.
export class Build {
  constructor() { this.p = []; this.n = []; this.uv = []; this.c = []; this.a = []; this.i = []; }
  get count() { return this.p.length / 3; }
  vert(p, n, u, v, c = [1, 1, 1], a = [0, 0, 0, 0]) { this.p.push(p[0], p[1], p[2]); this.n.push(n[0], n[1], n[2]); this.uv.push(u, v); this.c.push(...c); this.a.push(...a); return this.count - 1; }
  // f(s,t) -> {p, n?, c?, a?}; grid over [0,1]^2
  grid(nu, nv, f, { flip = false, wrapU = false } = {}) {
    const base = this.count, P = [], out = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const r = f(i / nu, j / nv); P.push(r.p); out.push(r); }
    const at = (i, j) => P[j * (nu + 1) + i];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const r = out[j * (nu + 1) + i]; let n = r.n;
      if (!n) {
        const i0 = i > 0 ? i - 1 : wrapU ? nu - 1 : 0, i1 = i < nu ? i + 1 : wrapU ? 1 : nu;
        const a = at(i0, j), b = at(i1, j), c = at(i, Math.max(j - 1, 0)), d = at(i, Math.min(j + 1, nv));
        const x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2], X = d[0] - c[0], Y = d[1] - c[1], Z = d[2] - c[2];
        n = [y * Z - z * Y, z * X - x * Z, x * Y - y * X]; const l = Math.hypot(...n), s = flip ? -1 : 1; n = l > 1e-16 ? n.map((q) => (q / l) * s) : [0, 0, 1]; // pinched tips have no slope of their own
      }
      this.vert(r.p, n, r.u ?? i / nu, r.v ?? j / nv, r.c, r.a);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = base + j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
      if (flip) this.i.push(a, c, b, b, c, d); else this.i.push(a, b, c, b, d, c);
    }
    return this;
  }
  // Tube along points. radius(t), colour/attr(t, angle)
  tube(pts, radius, sides = 8, { c, a, uScale = 1, vScale = 1, cap = false } = {}) {
    const n = pts.length; let up = null; const frames = [];
    for (let k = 0; k < n; k++) {
      const p = pts[k], q = pts[Math.min(k + 1, n - 1)], o = pts[Math.max(k - 1, 0)];
      const T = new THREE.Vector3(q[0] - o[0], q[1] - o[1], q[2] - o[2]).normalize();
      if (!up) up = Math.abs(T.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
      const B = new THREE.Vector3().crossVectors(T, up).normalize(); const N = new THREE.Vector3().crossVectors(B, T).normalize(); up = N.clone();
      frames.push([p, N, B, T]);
    }
    let len = 0; const L = pts.map((p, k) => { if (k) len += Math.hypot(p[0] - pts[k - 1][0], p[1] - pts[k - 1][1], p[2] - pts[k - 1][2]); return len; });
    const base = this.count;
    for (let k = 0; k < n; k++) for (let s = 0; s <= sides; s++) {
      const t = k / (n - 1), th = (s / sides) * Math.PI * 2, [p, N, B] = frames[k]; const r = cap && (k === 0 || k === n - 1) ? 0 : radius(t, th);
      const d = [N.x * Math.cos(th) + B.x * Math.sin(th), N.y * Math.cos(th) + B.y * Math.sin(th), N.z * Math.cos(th) + B.z * Math.sin(th)];
      this.vert([p[0] + d[0] * r, p[1] + d[1] * r, p[2] + d[2] * r], d, (s / sides) * uScale, L[k] * vScale, c ? c(t, th) : undefined, a ? a(t, th) : undefined);
    }
    for (let k = 0; k < n - 1; k++) for (let s = 0; s < sides; s++) { const a0 = base + k * (sides + 1) + s, b0 = a0 + 1, c0 = a0 + sides + 1, d0 = c0 + 1; this.i.push(a0, b0, c0, b0, d0, c0); }
    return this;
  }
  add(other, m) {
    const base = this.count, v = new THREE.Vector3(), nm = m ? new THREE.Matrix3().getNormalMatrix(m) : null;
    for (let k = 0; k < other.count; k++) {
      v.fromArray(other.p, k * 3); if (m) v.applyMatrix4(m); this.p.push(v.x, v.y, v.z);
      v.fromArray(other.n, k * 3); if (m) v.applyMatrix3(nm).normalize(); this.n.push(v.x, v.y, v.z);
    }
    for (const k of ['uv', 'c', 'a']) for (const x of other[k]) this[k].push(x);
    for (const x of other.i) this.i.push(x + base); return this;
  }
  geometry() {
    const g = new THREE.BufferGeometry(); const f = (n, s) => new THREE.Float32BufferAttribute(n, s);
    g.setAttribute('position', f(this.p, 3)); g.setAttribute('normal', f(this.n, 3)); g.setAttribute('uv', f(this.uv, 2)); g.setAttribute('color', f(this.c, 3)); g.setAttribute('aA', f(this.a, 4));
    g.setIndex(this.i); g.computeBoundingSphere(); return g;
  }
}
export function rockBuild(seed, noise3, detail = 4, sq = [1, 0.7, 0.85], rough = 0.28) {
  const g = new THREE.IcosahedronGeometry(1, detail), b = new Build(), P = g.attributes.position, map = new Map(), idx = [];
  for (let k = 0; k < P.count; k++) {
    const x = P.getX(k), y = P.getY(k), z = P.getZ(k), key = `${x.toFixed(4)},${y.toFixed(4)},${z.toFixed(4)}`;
    if (!map.has(key)) {
      let r = 1 + rough * (noise3(x * 1.4 + seed, y * 1.4, z * 1.4) - 0.5) * 2 + rough * 0.35 * (noise3(x * 4 + seed, y * 4, z * 4) - 0.5) * 2;
      // chip a few flat faces
      for (let f = 0; f < 6; f++) { const a = seed * 1.7 + f * 2.399, cz = ((f * 0.37 + seed * 0.13) % 1) * 2 - 1, s = Math.sqrt(1 - cz * cz); const d = x * s * Math.cos(a) + y * cz + z * s * Math.sin(a); if (d * r > 0.8) r = 0.8 / d; }
      map.set(key, b.vert([x * r * sq[0], y * r * sq[1], z * r * sq[2]], [x, y, z], x, z));
    }
    idx.push(map.get(key));
  }
  b.i = idx; const geo = b.geometry(); geo.computeVertexNormals(); b.n = Array.from(geo.attributes.normal.array); return b;
}
