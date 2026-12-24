import * as THREE from 'three';
import { banded, mesh } from '../render/bands.js';
import { height, washProfile, fbm, rng, smooth, clamp } from './terrain-shape.js';
// Blade curve, shared by leaves, seed heads, droplets. aP: root xyz + yaw. aQ: height, width, lean, dryness. aR: seed, droplet t, kind, stiffness
export const BLADE = /* glsl */`
attribute vec4 aP,aQ,aR;
void blade(float t, out vec3 p, out vec3 tg, out vec2 side){
  float H=aQ.x; vec2 dir=vec2(cos(aP.w),sin(aP.w)); side=vec2(-dir.y,dir.x);
  vec2 w=windAt(aP.xz+aR.x*.35)*(.30+.5*H)*aR.w; w+=vec2(sin(uTime*(3.+aR.x*4.)+aR.x*40.),cos(uTime*(2.6+aR.x*3.)+aR.x*17.))*.02*uWind.z;
  vec2 bend=dir*aQ.z*H+w*H; float squash=0.;
  for(int i=0;i<2;i++){ vec2 d=aP.xz-uPush[i].xz; float r=uPush[i].w; float l=length(d); float k=1.-smoothstep(r*.25,r*1.35,l); k*=step(abs(uPush[i].y-aP.y),1.2); bend+=d/max(l,.02)*k*H*1.05; squash=max(squash,k*.45); }
  float b=length(bend); if(b>H*1.15){ bend*=H*1.15/b; b=H*1.15; }
  float t2=t*t; float up=H*(1.-squash*.6)*sqrt(max(.06,1.-min(.94,pow(b/H,2.)*.62)));
  p=vec3(aP.x+bend.x*t2,aP.y+up*t*(1.-.22*b/H*t2),aP.z+bend.y*t2);
  tg=normalize(vec3(2.*bend.x*t,up*(1.-.66*b/H*t2),2.*bend.y*t)+vec3(0.,1e-4,0.));
}`;
export function grassDensity(x, z) {
  const w = washProfile(x, z); let d = 1 - smooth(0.12, 0.55, w);
  d *= 0.45 + 1.1 * smooth(0.33, 0.58, fbm(x * 1.15 + 3, z * 1.15, 3));
  d *= smooth(0.10, 0.42, Math.hypot(x + 0.02, (z - 0.34) * 1.1)); // clearing where the toy lies
  const path = 1 - smooth(0.12, 0.5, Math.abs(x - 0.25 * Math.sin(z * 0.7)) ) * 1; if (z > 0.3) d *= 1 - 0.5 * path * smooth(0.4, 2.5, z);
  d *= 1 - 0.8 * smooth(7.2, 8.6, z) * (1 - smooth(11, 13, z)); // trampled at the gate
  return clamp(d);
}
export function makeGrass(T, q) {
  const group = new THREE.Group(), R = rng(5), cells = new Map(), drops = [];
  const put = (x, z, far) => {
    const k = far ? 'f' + Math.floor(x / 14) + ',' + Math.floor(z / 14) : Math.floor(x / 2.2) + ',' + Math.floor(z / 2.2); if (!cells.has(k)) cells.set(k, { P: [], Q: [], R: [], far, S: [[], [], []] }); return cells.get(k);
  };
  let placed = 0, tries = 0;
  while (placed < q.grass && tries++ < q.grass * 12) {
    // clump centre, denser near the route between gate and flowers
    const far = R() < 0.36; let x, z;
    if (far) { const a = R() * 6.283, r = 6 + 34 * R() ** 1.25; x = Math.cos(a) * r; z = Math.sin(a) * r; } else { const r = 8.5 * R() ** 0.85, a = R() * 6.283; x = Math.cos(a) * r * 0.8; z = 2.6 + Math.sin(a) * r * 0.85; }
    let d = grassDensity(x, z); if (far) d = Math.max(d, 0.16 * (1 - Math.min(1, washProfile(x, z) * 3))); if (R() > d) continue;
    const near = Math.hypot(x, z) < 0.8; const n = far ? 14 : near ? 8 + R() * 12 : 14 + R() * 22; const tall = (0.20 + 0.36 * R() ** 1.4) * (0.55 + 0.55 * d) * (near ? 0.62 : 1) * (z < 0.1 ? 0.7 : 1); const dry = clamp(0.30 + 0.85 * fbm(x * 0.7 + 20, z * 0.7, 3) + (R() - 0.5) * 0.7 - 0.05); const spread = far ? 0.16 : 0.055;
    for (let i = 0; i < n; i++) {
      const a = R() * 6.283, rr = spread * Math.sqrt(R()), bx = x + Math.cos(a) * rr, bz = z + Math.sin(a) * rr, c = put(bx, bz, far); const y = height(bx, bz) - 0.004;
      const culm = R() < 0.13 && !far; const h = tall * (0.55 + 0.6 * R()) * (culm ? 1.45 : 1); const seed = R(); const dr = clamp(dry + (R() - 0.5) * 0.55); const arr = culm ? c.S : [c.P, c.Q, c.R];
      const P = [bx, y, bz, a + (R() - 0.5) * 1.4], Q = [h, (far ? 0.0075 : 0.0024 + 0.0028 * R()), culm ? 0.12 + 0.25 * R() : 0.22 + 0.75 * R() * R() + rr * 3, culm ? 0.9 : dr], S = [seed, 0, culm ? 1 : 0, culm ? 0.75 : 1];
      arr[0].push(...P); arr[1].push(...Q); arr[2].push(...S); placed++;
      if (!far && !culm && Math.hypot(bx, bz - 0.8) < 3.2 && R() < (Math.hypot(bx, bz) < 1.3 ? 0.42 : 0.16)) { const m = 1 + (R() < 0.35); for (let u = 0; u < m; u++) drops.push([P, Q, [seed, u ? 0.35 + 0.5 * R() : 0.985, 0, 1], (u ? 0.0007 : 0.0011) + 0.0010 * R() * R()]); }
    }
  }
  const strip = new THREE.PlaneGeometry(1, 1, 2, q.bladeSegs); strip.translate(0, 0.5, 0); const stripFar = new THREE.PlaneGeometry(1, 1, 1, 3); stripFar.translate(0, 0.5, 0);
  const bladeMat = banded(new THREE.MeshStandardMaterial({ roughness: 0.55, side: THREE.DoubleSide }), {
    key: 'blade', uv: 0.05, vpars: BLADE,
    local: /* glsl */`{ float t=position.y; vec3 p,tg; vec2 sd; blade(t,p,tg,sd); float w=aQ.y*(1.-pow(t,2.2))*(.65+.7*smoothstep(0.,.15,t)); float tw=(aR.x-.5)*2.2*t; vec3 S=vec3(sd.x,0.,sd.y); vec3 N=normalize(cross(S,tg)); vec3 S2=S*cos(tw)+N*sin(tw); vec3 N2=normalize(cross(S2,tg));
      bPos=p+S2*position.x*w+N2*abs(position.x)*w*.38; objectNormal=normalize(N2-S2*position.x*1.1); vT=vec4(aQ.w,t,aR.x,position.x); }`,
    albedo: /* glsl */`{ float t=vT.y,s=vT.z; vec3 dry=mix(vec3(.60,.43,.19),vec3(.42,.28,.125),fract(s*7.3)); vec3 grn=mix(vec3(.10,.19,.028),vec3(.17,.255,.055),fract(s*3.1)); float k=smoothstep(.38,.62,vT.x+(t-.45)*.5);
      vec3 c=mix(grn,dry,k); float vein=.86+.14*cos(vT.w*44.); c*=vein*(.86+.28*fract(s*13.)); c=mix(c,c*vec3(.60,.43,.33),smoothstep(.62,.9,fract(s*5.7))*smoothstep(.55,1.,t)*.8);
      diffuseColor.rgb=c; bAO=mix(.22,1.,smoothstep(0.,.55,t)); bTrans=c*mix(vec3(.85,1.15,.5),vec3(.62,.56,.42),k); bandUV=mix(.035,.085,k); bTransUV=.012; bRough=.5; }`,
  });
  const seedB = seedGeometry(); const seedMat = banded(new THREE.MeshStandardMaterial({ roughness: 0.8, side: THREE.DoubleSide }), {
    key: 'culm', uv: 0.08, vpars: BLADE + 'attribute vec4 aA;',
    local: /* glsl */`{ vec3 p,tg; vec2 sd; blade(clamp(aA.x,0.,1.),p,tg,sd); vec3 S=vec3(sd.x,0.,sd.y); vec3 N=normalize(cross(S,tg)); bPos=p+(S*position.x+N*position.z+tg*position.y); objectNormal=normalize(S*normal.x+N*normal.z+tg*normal.y); vT=vec4(aA.y,aA.x,aR.x,0.); }`,
    albedo: 'diffuseColor.rgb=mix(vec3(.50,.36,.16),mix(vec3(.52,.36,.20),vec3(.34,.17,.13),fract(vT.z*9.)),vT.x)*(.8+.4*fract(vT.z*17.)); bTrans=diffuseColor.rgb*.5; bAO=mix(.35,1.,vT.y); bTransUV=.01;',
  });
  const inst = (src, A) => { const g = new THREE.InstancedBufferGeometry(); g.index = src.index; for (const k in src.attributes) g.setAttribute(k, src.attributes[k]); ['aP', 'aQ', 'aR'].forEach((n, i) => g.setAttribute(n, new THREE.InstancedBufferAttribute(new Float32Array(A[i]), 4))); g.instanceCount = A[0].length / 4;
    let c = new THREE.Vector3(); const n = g.instanceCount; for (let i = 0; i < n; i++) c.add(new THREE.Vector3(A[0][i * 4], A[0][i * 4 + 1], A[0][i * 4 + 2])); c.divideScalar(n); let r = 0; for (let i = 0; i < n; i++) r = Math.max(r, Math.hypot(A[0][i * 4] - c.x, A[0][i * 4 + 2] - c.z)); g.boundingSphere = new THREE.Sphere(c, r + 0.9); return g; };
  for (const c of cells.values()) {
    if (c.P.length) { const m = mesh(inst(c.far ? stripFar : strip, [c.P, c.Q, c.R]), bladeMat, { cast: !c.far }); m.userData.kind = 'grass'; group.add(m); }
    if (c.S[0].length) { const m = mesh(inst(seedB, c.S), seedMat, { cast: Math.hypot(c.S[0][0], c.S[0][2]) < 4 }); m.userData.kind = 'grass'; group.add(m); }
  }
  group.userData = { drops, blades: placed };
  return group;
}
function seedGeometry() {
  // A thin culm with alternating bristly spikelets. aA.x = position along the culm, aA.y = 1 on spikelets.
  const p = [], n = [], u = [], a = [], ix = []; const v = (x, y, z, nx, ny, nz, t, k) => { p.push(x, y, z); n.push(nx, ny, nz); u.push(0, 0); a.push(t, k, 0, 0); return p.length / 3 - 1; };
  for (let k = 0; k <= 8; k++) for (let s = 0; s < 3; s++) { const th = (s * 2 * Math.PI) / 3, r = 0.0007 * (1 - 0.5 * k / 8); v(Math.cos(th) * r, 0, Math.sin(th) * r, Math.cos(th), 0, Math.sin(th), k / 8, 0); }
  for (let k = 0; k < 8; k++) for (let s = 0; s < 3; s++) { const b = k * 3 + s, c = k * 3 + ((s + 1) % 3); ix.push(b, c, b + 3, c, c + 3, b + 3); }
  const R = rng(9);
  for (let i = 0; i < 26; i++) { const t = 0.62 + (0.38 * i) / 26, th = i * 2.4 + R() * 0.5, len = 0.0085 * (1.15 - 0.6 * i / 26), dx = Math.cos(th), dz = Math.sin(th), w = 0.0011; const q0 = v(dx * 0.0006, 0, dz * 0.0006, dx, 0.3, dz, t, 1), q1 = v(dx * 0.003 - dz * w, len * 0.5, dz * 0.003 + dx * w, dx - dz * 0.7, 0.3, dz + dx * 0.7, t, 1), q2 = v(dx * 0.003 + dz * w, len * 0.5, dz * 0.003 - dx * w, dx + dz * 0.7, 0.3, dz - dx * 0.7, t, 1), q3 = v(dx * 0.0052, len * 1.25, dz * 0.0052, dx, 0.5, dz, t, 1); ix.push(q0, q1, q2, q1, q3, q2);
    const q4 = v(dx * 0.0050, len * 1.2, dz * 0.0050, dx, 0, dz, t, 1), q5 = v(dx * 0.0054, len * 1.2, dz * 0.0054, dx, 0, dz, t, 1), q6 = v(dx * 0.0085, len * 2.3, dz * 0.0085, dx, 0, dz, t, 1); ix.push(q4, q5, q6); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setAttribute('aA', new THREE.Float32BufferAttribute(a, 4)); g.setIndex(ix); return g;
}
