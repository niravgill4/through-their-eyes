import * as THREE from 'three';
// One wind field, evaluated identically on the CPU (flower heads, landing surfaces) and the GPU (grass, leaves).
export const windUniforms = {
  uTime: { value: 0 }, uWind: { value: new THREE.Vector3(0.9, 0.35, 0.55) }, // dir x, dir z, strength
  uPush: { value: [new THREE.Vector4(0, -99, 0, 0.3), new THREE.Vector4(0, -99, 0, 0.3)] },
};
export const windGLSL = /* glsl */`
uniform float uTime; uniform vec3 uWind; uniform vec4 uPush[2];
vec2 windAt(vec2 p){
  float t=uTime, a=dot(p,uWind.xy);
  float gust=0.55+0.45*sin(a*0.55-t*0.9+sin(p.y*0.4+t*0.23)*1.3);
  float flut=sin(a*3.1-t*2.7+p.x*1.7)*0.35+sin(p.y*5.3+t*3.9+p.x*2.1)*0.15;
  return (uWind.xy*(gust+flut)+vec2(-uWind.y,uWind.x)*flut*0.6)*uWind.z;
}`;
export function windAt(px, pz, t, out = [0, 0]) {
  const W = windUniforms.uWind.value, a = px * W.x + pz * W.y;
  const gust = 0.55 + 0.45 * Math.sin(a * 0.55 - t * 0.9 + Math.sin(pz * 0.4 + t * 0.23) * 1.3);
  const flut = Math.sin(a * 3.1 - t * 2.7 + px * 1.7) * 0.35 + Math.sin(pz * 5.3 + t * 3.9 + px * 2.1) * 0.15;
  out[0] = (W.x * (gust + flut) - W.y * flut * 0.6) * W.z;
  out[1] = (W.y * (gust + flut) + W.x * flut * 0.6) * W.z;
  return out;
}
