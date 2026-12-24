import * as THREE from 'three';
import { banded, mesh } from '../render/bands.js';
import { height, normalAt, washProfile, washCentre, fbm, noise, smooth, clamp, rng, WATER_Y } from './terrain-shape.js';
import { Build, rockBuild } from './geo.js';
const noise3 = (x, y, z) => (noise(x + z * 0.71, y + 31) + noise(y + x * 0.33 + 7, z + 11) + noise(z + 5, x - y * 0.5)) / 3;
const EXT = 170;
const warp = (u) => Math.sign(u) * (1.9 * Math.abs(u) + 10 * Math.abs(u) ** 3 + (EXT - 11.9) * Math.abs(u) ** 6);

export function makeGround(T, q) {
  const N = q.terrain, geo = new THREE.BufferGeometry(), P = new Float32Array((N + 1) ** 2 * 3), M = new Float32Array((N + 1) ** 2 * 3), A = new Float32Array((N + 1) ** 2 * 4), idx = [];
  for (let j = 0, k = 0; j <= N; j++) for (let i = 0; i <= N; i++, k++) {
    const x = warp((i / N) * 2 - 1), z = warp((j / N) * 2 - 1), y = height(x, z), n = normalAt(x, z, Math.max(0.012, Math.hypot(x, z) * 0.01));
    P.set([x, y, z], k * 3); M.set(n, k * 3);
    const w = washProfile(x, z), wet = clamp(smooth(-0.50, -0.655, y) * 1.1 + w * 0.32 * fbm(x * 1.3, z * 1.3, 3));
    A.set([w, wet, clamp(fbm(x * 0.8 + 9, z * 0.8, 3) * 1.4 - 0.25) * (1 - w), smooth(0.05, 0.5, w) * smooth(0.95, 0.5, w)], k * 4);
  }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, c = a + N + 1; idx.push(a, c, a + 1, a + 1, c, c + 1); }
  geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(M, 3)); geo.setAttribute('aG', new THREE.BufferAttribute(A, 4)); geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((N + 1) ** 2 * 2), 2)); geo.setIndex(idx);
  const mat = banded(new THREE.MeshStandardMaterial({ roughness: 0.9 }), {
    key: 'ground', uv: 0.08, vpars: 'attribute vec4 aG;', local: 'vT=aG;',
    uniforms: { tSand: { value: T.sand.map }, tSandN: { value: T.sand.nrm }, tEarth: { value: T.earth.map }, tEarthN: { value: T.earth.nrm } },
    pars: 'uniform sampler2D tSand,tSandN,tEarth,tEarthN; vec3 gN;',
    albedo: /* glsl */`{
      vec2 w=vWP.xz; float d=length(vViewPosition);
      vec2 u1=w/.28, u2=mat2(.8,.6,-.6,.8)*w/5., u3=mat2(.28,.96,-.96,.28)*w/.071, u4=mat2(.6,.8,-.8,.6)*w/1.13;
      vec4 s1=texture2D(tSand,u1), e=texture2D(tEarth,u2); vec3 n1=texture2D(tSandN,u1).xyz*2.-1.; vec3 ne=texture2D(tEarthN,u2).xyz*2.-1.;
      vec4 s4=texture2D(tSand,u4); vec3 n4=texture2D(tSandN,u4).xyz*2.-1.;
      float near=1.-smoothstep(.05,.45,d); vec3 col=mix(s1.rgb*s1.rgb,s4.rgb*s4.rgb,.35);
      gN=vec3(n1.xy*.75+ne.xy*1.0+n4.xy*.35,1.);
      if(near>0.){ vec4 s3=texture2D(tSand,u3); vec3 n3=texture2D(tSandN,u3).xyz*2.-1.; col=mix(col,col*(s3.rgb*s3.rgb)*2.9,near*.75); gN.xy+=n3.xy*near*.6; }
      float ev=dot(e.rgb*e.rgb,vec3(.333))*2.; col*=.55+.62*ev;
      float bed=vT.x, wet=clamp(vT.y+.16+.42*smoothstep(.46,.66,vnB(w*.85+5.)*.6+vnB(w*2.7)*.4),0.,1.);
      // soil on the flat: darker, organic, matted with old straw
      vec3 soil=col*vec3(.74,.66,.56); float fib=texture2D(tEarth,mat2(.3,.95,-.95,.3)*w/.9*vec2(1.,.16)).r; soil=mix(soil,vec3(.33,.245,.125)*(.5+fib),clamp(vT.z,0.,.75)*(.5+.5*fib));
      col=mix(soil,col*vec3(1.06,1.,.93),smoothstep(.15,.6,bed));
      col*=1.-.30*vT.w; float mac=vnB(w*.23+3.)*.6+vnB(w*.71)*.4; col*=mix(vec3(.80,.78,.78),vec3(1.14,1.08,1.),mac);
      float far=smoothstep(9.,26.,length(w)); float gr=smoothstep(.42,.62,vnB(w*.11+9.)*.55+vnB(w*.9)*.45)*(1.-bed); col=mix(col,mix(vec3(.23,.19,.085),vec3(.10,.125,.04),vnB(w*.31+2.)),gr*far*.8);
      float dampPatch=clamp(wet+.35*(ev-.5),0.,1.); col*=mix(1.,.44,dampPatch); 
      diffuseColor.rgb=col; bRough=mix(.93,.34,smoothstep(.45,1.,dampPatch)); gN.xy*=mix(1.,.55,smoothstep(.6,1.,dampPatch));
      // Mineral soils reflect little ultraviolet. ESTIMATE, scaled by the authored damp and mineral masks, not by hue.
      bandUV=.115*mix(1.,.5,dampPatch)*(.75+.5*s1.a); bAO=.82+.18*texture2D(tSandN,u1).a;
    }`,
    normal: 'normal=normalize((viewMatrix*vec4(normalize(vWN)+vec3(gN.x,0.,gN.y)*.85,0.)).xyz);',
  });
  const g = mesh(geo, mat); g.frustumCulled = false; const group = new THREE.Group(); group.add(g);

  // Loose stones and grit as real geometry, dense where the bee and dog look closest.
  const rmat = rockMaterial(T); group.userData.rock = rmat;
  const R = rng(77), dm = new THREE.Object3D(), col = new THREE.Color();
  for (let v = 0; v < 4; v++) {
    const geoR = rockBuild(v * 3.1 + 1, noise3, 1, [1, 0.62 + 0.08 * v, 0.8], 0.24).geometry(); const n = Math.round(q.stones / 4); const im = mesh(geoR, rmat, { instances: n, cast: false });
    for (let i = 0; i < n; i++) {
      const u = R(); const near = u < 0.55; const a = R() * 6.283, rr = near ? 0.03 + 1.5 * R() ** 0.9 : 0; let x = near ? Math.cos(a) * rr : (R() - 0.5) * 16, z = near ? 0.2 + Math.sin(a) * rr : washCentre(x) + (R() - 0.5) * 5;
      if (!near && u > 0.86) { x = 1 + (R() - 0.5) * 16; z = 11.5 + (R() - 0.5) * 9; } else if (!near && u > 0.80) { x = (R() - 0.5) * 22; z = -9 + (R() - 0.5) * 7; }
      const s = near ? 0.0009 + 0.0032 * R() ** 4 + (R() < 0.03 ? 0.006 * R() : 0) : 0.004 + 0.028 * R() ** 5; dm.position.set(x, height(x, z) + s * 0.12, z); dm.rotation.set(R() * 0.7, R() * 6.28, R() * 0.7); dm.scale.setScalar(s); dm.updateMatrix(); im.setMatrixAt(i, dm.matrix);
      const t = R(); col.setRGB(0.75 + 0.5 * t, 0.72 + 0.45 * t, 0.7 + 0.42 * t); if (R() < 0.15) col.multiplyScalar(0.6); im.setColorAt(i, col);
    }
    group.add(im);
  }
  return group;
}
export function rockMaterial(T, tint = [1, 1, 1]) {
  return banded(new THREE.MeshStandardMaterial({ roughness: 0.85, color: new THREE.Color(...tint) }), {
    key: 'rock', uv: 0.20, uniforms: { tRock: { value: T.rock.map }, tRockN: { value: T.rock.nrm } }, vpars: 'varying float vSc;', local: '',
    world: '#ifdef USE_INSTANCING\n vSc=length(instanceMatrix[0].xyz);\n#else\n vSc=length(modelMatrix[0].xyz);\n#endif',
    pars: 'uniform sampler2D tRock,tRockN; varying float vSc; vec3 rN;',
    albedo: /* glsl */`{ vec3 w=pow(abs(normalize(vLP)),vec3(5.)); w/=w.x+w.y+w.z; vec3 p=vLP*max(.22,min(vSc*1.6,1.2)); vec4 a=texture2D(tRock,p.zy+.3)*w.x+texture2D(tRock,p.xz)*w.y+texture2D(tRock,p.xy+.6)*w.z;
      vec3 n=(texture2D(tRockN,p.zy+.3).xyz*2.-1.)*w.x+(texture2D(tRockN,p.xz).xyz*2.-1.)*w.y+(texture2D(tRockN,p.xy+.6).xyz*2.-1.)*w.z; rN=n;
      diffuseColor.rgb*=a.rgb*a.rgb; float damp=1.-smoothstep(-.62,-.50,vWP.y); diffuseColor.rgb*=1.-.5*damp; bRough=mix(.86,.35,damp); bAO=.55+.45*smoothstep(-.9,.3,vLP.y); }`,
    normal: 'normal=normalize(normal+(viewMatrix*vec4(rN.x,0.,rN.y,0.)).xyz*.7);',
  });
}
export { noise3, WATER_Y };
