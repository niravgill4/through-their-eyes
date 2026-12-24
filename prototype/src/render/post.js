import * as THREE from 'three';
import tte from '../../../perception/shaders/tte_perception.glslh?raw';
import { compileProfile, focalPixels } from '../../../perception/js/perception.mjs';
import { PROFILES } from '../../../perception/js/profiles.generated.mjs';
import { fsMaterial, drawQuad } from './textures.js';
import { blurPlan } from './blur-plan.js';
const HEAD = 'precision highp float; in vec2 v; layout(location=0) out vec4 o;\n';
const PROFILE_ID = { dog: 'dog', bee: 'honeybee' };
/** Scene bands -> occlusion -> angular detail -> receptors -> display -> exposure. The UI is HTML and never passes through here. */
export class Post {
  constructor(renderer) {
    this.r = renderer; this.level = [];
    const T = (n) => ({ value: n ?? null });
    this.ao = fsMaterial(HEAD + /* glsl */`uniform sampler2D tD; uniform mat4 uInv,uProj; uniform vec2 uPx; uniform float uNear,uFar,uR;
      vec3 P(vec2 u){ float d=texture(tD,u).r; vec4 p=uInv*vec4(vec3(u,d)*2.-1.,1.); return p.xyz/p.w; }
      void main(){ float d0=texture(tD,v).r; if(d0>=.99999999){ o=vec4(1.); return; } vec3 p=P(v); vec3 a=P(v+vec2(uPx.x,0.))-p,b=p-P(v-vec2(uPx.x,0.)),c=P(v+vec2(0.,uPx.y))-p,e=p-P(v-vec2(0.,uPx.y));
        vec3 dx=abs(a.z)<abs(b.z)?a:b, dy=abs(c.z)<abs(e.z)?c:e; vec3 n=normalize(cross(dx,dy)); float R=min(uR*-p.z,.45); float ang=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2832; float oc=0.; float pr=R*uProj[1][1]/-p.z*.5;
        for(int i=0;i<12;i++){ float f=(float(i)+.5)/12.; float t=ang+float(i)*2.39996; vec2 s=v+vec2(cos(t)*uProj[0][0]/uProj[1][1],sin(t))*pr*f; vec3 q=P(s)-p; float l=length(q); oc+=max(0.,dot(q,n)/max(l,1e-6)-.12)*(1.-smoothstep(R*.6,R*1.4,l)); }
        o=vec4(vec3(clamp(1.-oc/12.*1.9,0.,1.)),-p.z); }`, { tD: T(), uInv: T(new THREE.Matrix4()), uProj: T(new THREE.Matrix4()), uPx: T(new THREE.Vector2()), uNear: T(0), uFar: T(0), uR: T(0.11) });
    this.apply = fsMaterial(HEAD + /* glsl */`uniform sampler2D tS,tA; uniform vec2 uAP; uniform float uK; void main(){ vec4 s=texture(tS,v); float a=0.,w=0.; vec4 c=texture(tA,v); for(int y=-1;y<=2;y++)for(int x=-1;x<=2;x++){ vec4 q=texture(tA,v+(vec2(x,y)-.5)*uAP); float k=exp(-abs(q.a-c.a)/(abs(c.a)*.04+1e-6)); a+=q.r*k; w+=k; } float ao=mix(1.,a/max(w,1e-4),uK); vec4 m=max(s,vec4(0.)); float l=max(m.r,max(m.g,m.b)); o=min(m,vec4(60.))*mix(ao,1.,smoothstep(1.5,5.,l)); }`, { tS: T(), tA: T(), uAP: T(new THREE.Vector2()), uK: T(0.85) });
    this.down = fsMaterial(HEAD + 'uniform sampler2D tS; void main(){ ivec2 p=ivec2(gl_FragCoord.xy)*2, m=textureSize(tS,0)-1; o=(texelFetch(tS,min(p,m),0)+texelFetch(tS,min(p+ivec2(1,0),m),0)+texelFetch(tS,min(p+ivec2(0,1),m),0)+texelFetch(tS,min(p+ivec2(1,1),m),0))*.25; }', { tS: T() });
    // Separable Gaussian whose width follows the perspective stretch, so the blur is constant in visual angle.
    this.gauss = fsMaterial(HEAD + /* glsl */`uniform sampler2D tS; uniform vec2 uDir; uniform float uS,uF; void main(){ vec2 sz=vec2(textureSize(tS,0)); vec2 q=(v-.5)*sz/uF; float x=dot(q,uDir); float s=uS*(1.+x*x)*sqrt((1.+dot(q,q))/(1.+x*x)); s=min(s,4.2); vec4 a=texture(tS,v); if(s<.6){ float k=.5*s*s; vec2 d=uDir/sz; o=a*(1.-2.*k)+(texture(tS,v+d)+texture(tS,v-d))*k; return; } float w=1.; for(int i=1;i<=11;i++){ float f=float(i); if(f>s*3.+.5)break; float k=exp(-.5*f*f/(s*s)); vec2 d=uDir*f/sz; a+=(texture(tS,v+d)+texture(tS,v-d))*k; w+=2.*k; } o=a/w; }`, { tS: T(), uDir: T(new THREE.Vector2()), uS: T(1), uF: T(1) });
    this.final = fsMaterial(HEAD + tte + /* glsl */`
      uniform sampler2D tS,tFine,tCoarse,tGlow; uniform int uMode,uCols,uDetail; uniform vec4 uRow0,uRow1,uRow2; uniform vec2 uD0,uD1,uRes; uniform float uAnimal,uSplit,uExp,uGlow; uniform vec2 uFs,uCs;
      vec4 bic(sampler2D t,vec2 u){ vec2 z=vec2(textureSize(t,0)); vec2 p=u*z-.5,f=fract(p); p-=f; vec4 w0=vec4(1.-f.x,2.-f.x,3.-f.x,4.-f.x); vec2 f2=f*f,f3=f2*f; vec2 a=(1.-3.*f+3.*f2-f3)/6.,b=(4.-6.*f2+3.*f3)/6.,c=(1.+3.*f+3.*f2-3.*f3)/6.,d=f3/6.; vec2 g0=a+b,g1=c+d; vec2 h0=(p-.5+b/g0+.0)/z, h1=(p+1.5+d/g1)/z; h0=(p-1.+b/g0+.5)/z; h1=(p+1.+d/g1+.5)/z; return (texture(t,vec2(h0.x,h0.y))*g0.x+texture(t,vec2(h1.x,h0.y))*g1.x)*g0.y+(texture(t,vec2(h0.x,h1.y))*g0.x+texture(t,vec2(h1.x,h1.y))*g1.x)*g1.y; }
      vec3 tone(vec3 c){ c*=uExp; c=max(c,vec3(0.)); // filmic shoulder with a hue-preserving mix
        vec3 a=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14); float p=max(c.r,max(c.g,c.b)); float tp=(p*(2.51*p+.03))/(p*(2.43*p+.59)+.14); vec3 h=c*(tp/max(p,1e-5)); return clamp(mix(h,a,.62),0.,1.); }
      vec3 enc(vec3 c){ return mix(c*12.92,1.055*pow(max(c,vec3(1e-6)),vec3(1./2.4))-.055,step(.0031308,c)); }
      vec4 glow(vec4 c){ return mix(c,bic(tGlow,v),uGlow); }
      void main(){ vec4 s=glow(texture(tS,v)); vec3 human=enc(tone(s.rgb)); vec3 c=human; bool side=gl_FragCoord.x>uSplit*uRes.x;
        if(uAnimal>0.&&side&&uMode>0){ vec4 fine=s,coarse=s; if(uDetail==1){ if(uFs.y>0.) fine=glow(uFs.x>.5?bic(tFine,v):texture(tFine,v)); if(uCs.y>0.) coarse=glow(uCs.x>.5?bic(tCoarse,v):texture(tCoarse,v)); else coarse=fine; }
          vec3 q; if(uCols==0) q=fine.rgb; else if(uMode==1) q=tteDog(fine,uRow0,uRow1,uD0,uD1); else q=tteBeeFalseColour(tteBeeCombine(tteBeeCatch(fine,uRow0,uRow1,uRow2),tteBeeCatch(coarse,uRow0,uRow1,uRow2)));
          c=mix(human,enc(tone(q)),uAnimal); }
        float n=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5; o=vec4(c+n/255.,1.); }`, { tS: T(), tFine: T(), tCoarse: T(), tGlow: T(), uMode: T(0), uCols: T(1), uDetail: T(1), uRow0: T(new THREE.Vector4()), uRow1: T(new THREE.Vector4()), uRow2: T(new THREE.Vector4()), uD0: T(new THREE.Vector2()), uD1: T(new THREE.Vector2()), uRes: T(new THREE.Vector2()), uAnimal: T(1), uSplit: T(0), uExp: T(1), uGlow: T(0.035), uFs: T(new THREE.Vector2()), uCs: T(new THREE.Vector2()) });
    this.mblur = fsMaterial(HEAD + 'uniform sampler2D tS,tD; uniform mat4 uM; uniform float uK; void main(){ float d=texture(tD,v).r; vec4 p=uM*vec4(vec3(v,d)*2.-1.,1.); vec2 q=(p.xy/p.w)*.5+.5; vec2 e=clamp((v-q)*uK,vec2(-.03),vec2(.03)); vec4 a=vec4(0.); for(int i=0;i<9;i++) a+=texture(tS,v-e*(float(i)/8.-.5)); o=a/9.; }', { tS: T(), tD: T(), uM: T(new THREE.Matrix4()), uK: T(0.5) });
    this.prev = new THREE.Matrix4(); this.opts = { exposure: 0.80, animal: 1, split: 0, colour: true, detail: true, preset: 'cinematic', motionBlur: 0, ao: true, species: 'dog' };
    this.compiled = {}; this.setPreset('cinematic');
  }
  setPreset(name) { this.opts.preset = name; for (const k in PROFILE_ID) this.compiled[k] = compileProfile(PROFILES[PROFILE_ID[k]], name); }
  setSize(w, h, outW, outH, samples) {
    this.dispose(); const mk = (W, H, o = {}) => new THREE.WebGLRenderTarget(Math.max(1, W), Math.max(1, H), { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, ...o });
    this.w = w; this.h = h; this.outW = outW; this.outH = outH; this.scene = mk(w, h, { depthBuffer: true, samples }); this.scene.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    this.lit = mk(w, h); this.mb = mk(w, h); this.aoT = mk(w >> 1, h >> 1, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); this.level = [this.lit]; this.tmp = []; this.res = []; for (let i = 1; i <= 5; i++) this.level.push(mk(Math.ceil(w / 2 ** i), Math.ceil(h / 2 ** i)));
    for (let i = 0; i <= 5; i++) { const l = this.level[i]; this.tmp.push(mk(l.width, l.height)); this.res.push([mk(l.width, l.height), mk(l.width, l.height)]); }
    this.all = [this.scene, this.lit, this.mb, this.aoT, ...this.level.slice(1), ...this.tmp, ...this.res.flat()];
  }
  dispose() { for (const t of this.all ?? []) t.dispose(); }
  _gauss(sigmaPx, focal, slot) {
    const p = blurPlan(sigmaPx); if (!p.sigma) return null; const src = this.level[p.level], g = this.gauss.uniforms; g.uS.value = p.sigma; g.uF.value = focal / 2 ** p.level;
    g.tS.value = src.texture; g.uDir.value.set(1, 0); drawQuad(this.r, this.gauss, this.tmp[p.level]); g.tS.value = this.tmp[p.level].texture; g.uDir.value.set(0, 1); const out = this.res[p.level][slot]; drawQuad(this.r, this.gauss, out); return { t: out.texture, level: p.level };
  }
  /** refresh=false reuses the frozen scene buffer, so Compare cannot change the scene. */
  render(camera, target = null, refresh = true) {
    const o = this.opts, r = this.r; const f = this.final.uniforms;
    if (refresh) {
      if (o.ao) { const a = this.ao.uniforms; a.tD.value = this.scene.depthTexture; a.uInv.value.copy(camera.projectionMatrixInverse); a.uProj.value.copy(camera.projectionMatrix); a.uPx.value.set(1 / this.w, 1 / this.h); drawQuad(r, this.ao, this.aoT); }
      const p = this.apply.uniforms; p.tS.value = this.scene.texture; p.tA.value = this.aoT.texture; p.uAP.value.set(1 / this.aoT.width, 1 / this.aoT.height); p.uK.value = o.ao ? 0.85 : 0;
      const vp = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      if (o.motionBlur > 0) { drawQuad(r, this.apply, this.mb); const m = this.mblur.uniforms; m.tS.value = this.mb.texture; m.tD.value = this.scene.depthTexture; m.uK.value = o.motionBlur; m.uM.value.multiplyMatrices(this.prev, new THREE.Matrix4().copy(vp).invert()); drawQuad(r, this.mblur, this.lit); } else drawQuad(r, this.apply, this.lit);
      this.prev.copy(vp);
      for (let i = 1; i <= 5; i++) { this.down.uniforms.tS.value = this.level[i - 1].texture; drawQuad(r, this.down, this.level[i]); }
    }
    const c = this.compiled[o.species], focal = focalPixels(this.h, camera.fov); this.plan = {};
    f.tS.value = this.lit.texture; f.tGlow.value = this.level[4].texture; f.uFs.value.set(0, 0); f.uCs.value.set(0, 0);
    if (c && o.animal > 0 && o.detail) { const D = Math.PI / 180; const fine = this._gauss(c.sigmaDeg * D * focal, focal, 0); if (fine) { f.tFine.value = fine.t; f.uFs.value.set(fine.level, 1); } if (c.chromaticSigmaDeg) { const co = this._gauss(c.chromaticSigmaDeg * D * focal, focal, 1); if (co) { f.tCoarse.value = co.t; f.uCs.value.set(co.level, 1); } } this.plan = { sigmaPx: c.sigmaDeg * D * focal, coarsePx: (c.chromaticSigmaDeg ?? 0) * D * focal }; }
    f.uMode.value = o.species === 'dog' ? 1 : o.species === 'bee' ? 2 : 0; if (c) { const m = c.catchMatrix; f.uRow0.value.set(...m[0]); f.uRow1.value.set(...m[1]); if (m[2]) f.uRow2.value.set(...m[2]); if (c.displayMatrix) { f.uD0.value.set(...c.displayMatrix[0]); f.uD1.value.set(...c.displayMatrix[1]); } }
    f.uCols.value = o.colour ? 1 : 0; f.uDetail.value = o.detail ? 1 : 0; f.uAnimal.value = o.animal; f.uSplit.value = o.split; f.uExp.value = o.exposure; f.uRes.value.set(target ? target.width : this.outW, target ? target.height : this.outH);
    drawQuad(r, this.final, target);
  }
}
