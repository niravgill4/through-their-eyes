import * as THREE from 'three';
import { windUniforms, windGLSL } from '../world/wind.js';
// Every surface writes four radiance bands: R, G, B in rgb and ultraviolet in alpha.
// UV reflectance is authored per material. It is never derived from the visible colour.
export const lightUniforms = {
  uSunUV: { value: 2.5 },      // UV-band sun irradiance, white-normalised units
  uSkyUV: { value: 1.35 },     // UV of skylight relative to its green band
  uHaze: { value: new THREE.Vector4(0.50, 0.60, 0.70, 0.86) },
  uHazeK: { value: new THREE.Vector4(0.0011, 0.0014, 0.0019, 0.0030) },
  uEye: { value: new THREE.Vector3() },
};
const shared = { ...windUniforms, ...lightUniforms };
const VPARS = /* glsl */`
varying vec3 vWP; varying vec3 vLP; varying vec2 vUvB; varying vec4 vT; varying vec3 vWN;
${windGLSL}
`;
const FPARS = /* glsl */`
varying vec3 vWP; varying vec3 vLP; varying vec2 vUvB; varying vec4 vT; varying vec3 vWN;
uniform float uTime, uSunUV, uSkyUV; uniform vec4 uHaze, uHazeK; uniform vec3 uEye;
float hash1(vec3 p){p=fract(p*0.3183099+.1);p*=17.0;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float hB(vec2 p){ vec3 a=fract(vec3(p.xyx)*.1031); a+=dot(a,a.yzx+33.33); return fract((a.x+a.y)*a.z); }
float vnB(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hB(i),hB(i+vec2(1,0)),f.x),mix(hB(i+vec2(0,1)),hB(i+vec2(1,1)),f.x),f.y); }
vec3 nmapV(vec3 N, vec3 P, vec2 uv, vec3 n){
  vec3 q0=dFdx(P),q1=dFdy(P); vec2 s0=dFdx(uv),s1=dFdy(uv);
  vec3 q1p=cross(q1,N),q0p=cross(N,q0); vec3 T=q1p*s0.x+q0p*s1.x, B=q1p*s0.y+q0p*s1.y;
  float det=max(dot(T,T),dot(B,B)); float k=det==0.?0.:inversesqrt(det);
  return normalize(T*(n.x*k)+B*(n.y*k)+N*n.z);
}
`;
const chunk = THREE.ShaderChunk.lights_fragment_begin;
const a = chunk.indexOf('#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )');
const b = chunk.indexOf('#if ( NUM_RECT_AREA_LIGHTS > 0 )');
const SUN = /* glsl */`
float sunVis = 1.0; float bBack = 0.0;
#if NUM_DIR_LIGHTS > 0
{
  DirectionalLight sunL = directionalLights[ 0 ];
  getDirectionalLightInfo( sunL, directLight );
  #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
  if ( receiveShadow ) {
    bool hit = false;
    #pragma unroll_loop_start
    for ( int i = 0; i < NUM_DIR_LIGHT_SHADOWS; i ++ ) {
      if ( ! hit ) {
        vec3 e = abs( vDirectionalShadowCoord[ i ].xyz - 0.5 );
        if ( max( e.x, max( e.y, e.z ) ) < 0.492 ) {
          hit = true;
          sunVis = getShadow( directionalShadowMap[ i ], directionalLightShadows[ i ].shadowMapSize, 1.0, directionalLightShadows[ i ].shadowBias, directionalLightShadows[ i ].shadowRadius, vDirectionalShadowCoord[ i ] );
        }
      }
    }
    #pragma unroll_loop_end
  }
  #endif
  { vec2 cp = vWP.xz * 0.021 + 1.7; float cn = vnB( cp ) * 0.62 + vnB( cp * 2.3 + 4.0 ) * 0.38; sunVis *= mix( 1.0, 0.22 + 0.78 * smoothstep( 0.40, 0.56, cn ), smoothstep( 14.0, 30.0, length( vWP.xz ) ) ); }
  sunVis *= mix( 1.0, bAO, 0.35 );
  directLight.color *= sunVis;
  RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
  bBack = saturate( dot( -normal, directLight.direction ) * 0.85 + 0.15 );
  reflectedLight.directDiffuse += bTrans * RECIPROCAL_PI * bBack * directLight.color;
}
#endif
`;
const LIGHTS = chunk.slice(0, a) + SUN + chunk.slice(b);
const END = /* glsl */`
{
  float sunNL = saturate( dot( normal, directionalLights[ 0 ].direction ) );
  float amb = reflectedLight.indirectDiffuse.g / max( material.diffuseColor.g, 1e-3 );
  float uvR = ( bandUV * sunNL + bTransUV * bBack ) * RECIPROCAL_PI * sunVis * uSunUV + ( bandUV + bTransUV * 0.5 ) * amb * uSkyUV;
  uvR += reflectedLight.directSpecular.g * uSunUV / max( directionalLights[ 0 ].color.g, 1e-3 ) + reflectedLight.indirectSpecular.g * uSkyUV;
  vec4 four = vec4( gl_FragColor.rgb, uvR ); if ( ! ( dot( four, four ) < 1e8 ) ) four = vec4( 0.0 );
  float dist = length( vViewPosition );
  gl_FragColor = max( mix( uHaze, four, exp( -uHazeK * dist ) ), vec4( 0.0 ) );
}
`;
let id = 0;
/** opts: uv (default UV reflectance), pars, vpars, local, world, albedo, normal, uniforms */
export function banded(mat, opts = {}) {
  const key = 'b' + (opts.key ?? id++);
  const u = opts.uniforms ?? {};
  const vert = (s) => s
    .replace('#include <common>', '#include <common>\n' + VPARS + (opts.vpars ?? ''))
    .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n vUvB=uv; vT=vec4(0.); vec3 bPos=position;\n' + (opts.local ?? '') + '\nvLP=bPos;')
    .replace('#include <begin_vertex>', 'vec3 transformed = bPos;')
    .replace('#include <project_vertex>', /* glsl */`
      vec4 wp = vec4( transformed, 1.0 );
      #ifdef USE_INSTANCING
      wp = instanceMatrix * wp;
      #endif
      wp = modelMatrix * wp;
      ${opts.world ?? ''}
      vWP = wp.xyz;
      vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;`)
    .replace('#include <worldpos_vertex>', 'vec4 worldPosition = wp;');
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, shared, u);
    sh.vertexShader = vert(sh.vertexShader).replace('#include <normal_vertex>', '#include <normal_vertex>\n vWN=inverseTransformDirection(transformedNormal,viewMatrix);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + FPARS + (opts.pars ?? ''))
      .replace('#include <color_fragment>', `#include <color_fragment>\n float bandUV=${(opts.uv ?? 0.05).toFixed(4)}; vec3 bTrans=vec3(0.); float bTransUV=0.; float bAO=1.; float bRough=roughness;\n` + (opts.albedo ?? '') +
        // Sliver triangles can extrapolate varyings far outside their range; no surface reflects more than it receives.
        '\n diffuseColor.rgb=clamp(diffuseColor.rgb,0.,1.); bandUV=clamp(bandUV,0.,1.); bTrans=clamp(bTrans,0.,1.); bTransUV=clamp(bTransUV,0.,1.); bAO=clamp(bAO,0.,1.); bRough=clamp(bRough,.04,1.);')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = bRough;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + (opts.normal ?? ''))
      .replace('#include <lights_fragment_begin>', LIGHTS)
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse*=bAO; reflectedLight.indirectSpecular*=bAO*bAO; reflectedLight.indirectDiffuse+=bTrans*0.5*reflectedLight.indirectDiffuse.g/max(material.diffuseColor.g,1e-3);')
      .replace('#include <opaque_fragment>', 'gl_FragColor = vec4( outgoingLight, 1.0 );')
      .replace('#include <tonemapping_fragment>', '').replace('#include <colorspace_fragment>', '').replace('#include <fog_fragment>', '')
      .replace('#include <premultiplied_alpha_fragment>', '').replace('#include <dithering_fragment>', END);
  };
  mat.customProgramCacheKey = () => key;
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  depth.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, shared, u);
    sh.vertexShader = vert(sh.vertexShader).replace('#include <begin_vertex>', '')
      .replace('#include <morphinstance_vertex>', `#include <morphinstance_vertex>\n vec3 objectNormal=normal; vUvB=uv; vT=vec4(0.); vec3 bPos=position;\n${opts.local ?? ''}\nvLP=bPos;vWN=objectNormal;`);
  };
  depth.customProgramCacheKey = () => 'd' + key;
  mat.userData.depth = depth;
  return mat;
}
export function mesh(geo, mat, { cast = true, receive = true, instances } = {}) {
  const m = instances !== undefined ? new THREE.InstancedMesh(geo, mat, instances) : new THREE.Mesh(geo, mat);
  m.castShadow = cast; m.receiveShadow = receive; m.customDepthMaterial = mat.userData.depth;
  return m;
}
export { shared as sharedUniforms };
