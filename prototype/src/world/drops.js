import * as THREE from 'three';
import { SUN_DIR } from '../render/sky.js';
import { sharedUniforms } from '../render/bands.js';
import { windGLSL } from './wind.js';
import { BLADE } from './grass.js';
import { rng } from './terrain-shape.js';
// Water drops as thick lenses. They look up a four-band capture of the real scene, so what you see inside is the patch, inverted.
export const dropUniforms = { tEnv: { value: null } };
const FS = /* glsl */`
varying vec3 vN,vP; uniform samplerCube tEnv; uniform vec4 uUnder; uniform vec4 uHaze,uHazeK; varying vec3 vUp;
vec4 env(vec3 d){ return textureCube(tEnv,vec3(-d.x,d.y,d.z)); }
void main(){ vec3 N=normalize(vN), V=normalize(vP-cameraPosition); float c=max(dot(-V,N),0.);
  vec3 r1=refract(V,N,1./1.333); vec3 N2=normalize(N+r1*2.*max(dot(-r1,N),0.)); vec3 r2=refract(r1,-N2,1.333); if(dot(r2,r2)<.01) r2=reflect(r1,-N2);
  float F=.02+.98*pow(1.-c,5.); vec4 inside=env(r2)*vec4(.97,.985,.99,.95); vec3 R=reflect(V,N); vec4 refl=env(R);

  vec3 S=vec3(${SUN_DIR.x.toFixed(4)},${SUN_DIR.y.toFixed(4)},${SUN_DIR.z.toFixed(4)});
  if(uUnder.a>=0.){ float side=dot(N,S); float ca=pow(clamp(.5-.5*side+.15,0.,1.),2.); float down=smoothstep(.25,-.45,dot(r2,vUp)); vec4 under=uUnder*(.30+2.6*ca*ca+.35*c); inside=mix(inside*.9,under,max(down,.55)); inside*=mix(.50,1.,smoothstep(.10,.55,c)); }
  vec4 sun=vec4(1.,.93,.80,.70)*(pow(max(dot(R,S),0.),2600.)*70.+pow(max(dot(r2,S),0.),420.)*7.);
  vec4 o=mix(inside*mix(.55,1.,smoothstep(.0,.45,c)),refl,F)+sun; o=mix(uHaze,o,exp(-uHazeK*length(vP-cameraPosition))); gl_FragColor=min(o,vec4(40.)); }`;
const lens = (a = 16, b = 11) => new THREE.SphereGeometry(1, a, b);
const u = (under) => ({ ...sharedUniforms, tEnv: dropUniforms.tEnv, uUnder: { value: under ?? new THREE.Vector4(0, 0, 0, -1) } });
// under: four-band reflectance of the surface a bead rests on, or nothing for a free drop
export function solidDropMaterial(under) {
  return new THREE.ShaderMaterial({ uniforms: u(under), toneMapped: false, vertexShader: /* glsl */`varying vec3 vN,vP,vUp; void main(){ vec4 p=vec4(position,1.); vec3 n=normal; vUp=vec3(0.,1.,0.);
    #ifdef USE_INSTANCING
    p=instanceMatrix*p; mat3 im=mat3(instanceMatrix); n/=vec3(dot(im[0],im[0]),dot(im[1],im[1]),dot(im[2],im[2])); n=im*n; vUp=normalize(mat3(modelMatrix)*im[1]);
    #endif
    p=modelMatrix*p; vN=normalize(mat3(modelMatrix)*n); vP=p.xyz; gl_Position=projectionMatrix*viewMatrix*p; }`, fragmentShader: FS });
}
export function grassDrops(list) {
  const src = lens(10, 7), g = new THREE.InstancedBufferGeometry(); g.index = src.index; for (const k of ['position', 'normal', 'uv']) g.setAttribute(k, src.attributes[k]);
  const P = [], Q = [], R = [], S = []; for (const [p, q, r, s] of list) { P.push(...p); Q.push(...q); R.push(...r); S.push(s); }
  g.setAttribute('aP', new THREE.InstancedBufferAttribute(new Float32Array(P), 4)); g.setAttribute('aQ', new THREE.InstancedBufferAttribute(new Float32Array(Q), 4)); g.setAttribute('aR', new THREE.InstancedBufferAttribute(new Float32Array(R), 4)); g.setAttribute('aS', new THREE.InstancedBufferAttribute(new Float32Array(S), 1)); g.instanceCount = S.length;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: u(), toneMapped: false, vertexShader: `attribute float aS; varying vec3 vN,vP,vUp; ${windGLSL} ${BLADE}
    void main(){ vec3 p,tg; vec2 sd; blade(aR.y,p,tg,sd); vec3 q=position; q.y=q.y>0.?q.y*(1.+.45*q.y):q.y; p+=q*aS-vec3(0.,aS*.75,0.); vN=normal; vP=p; vUp=vec3(0.,1.,0.); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`, fragmentShader: FS })); m.frustumCulled = false; return m;
}
// Beads resting on a ray-floret ring or a leaf. Added to the plant's own groups so they move with it.
export function beadsOn(parent, geo, mat, n, seed, s0 = 0.0006, s1 = 0.0020, zUp = true, ok = null) {
  const R = rng(seed), P = geo.attributes.position, N = geo.attributes.normal, d = new THREE.Object3D(), im = new THREE.InstancedMesh(lens(), mat, n), nn = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < n; i++) { let k, t = 0; do k = Math.floor(R() * P.count); while (t++ < 30 && ok && !ok(k)); nn.fromBufferAttribute(N, k); if (zUp && nn.z < 0) nn.negate(); const s = s0 + (s1 - s0) * R() ** 3; d.position.fromBufferAttribute(P, k).addScaledVector(nn, s * 0.22); d.quaternion.setFromUnitVectors(up, nn); d.scale.set(s, s * 0.80, s); d.updateMatrix(); im.setMatrixAt(i, d.matrix); }
  im.frustumCulled = false; parent.add(im); return im;
}
export function hangingDrop(mat, s) { const g = new THREE.SphereGeometry(1, 32, 24), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const y = P.getY(i); if (y > 0) { const k = 1 - 0.42 * y * y; P.setX(i, P.getX(i) * k); P.setZ(i, P.getZ(i) * k); P.setY(i, y * 1.35); } } g.computeVertexNormals(); const m = new THREE.Mesh(g, mat); m.scale.setScalar(s); return m; }
