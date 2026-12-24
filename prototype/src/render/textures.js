import * as THREE from 'three';
import { PROFILES } from '../../../perception/js/profiles.generated.mjs';
const HB = PROFILES.honeybee.parameters;
// Procedural surfaces, baked once on the GPU. All original work: no external images.
export const NOISE = /* glsl */`
vec2 h22(vec2 p){ vec3 a=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); a+=dot(a,a.yzx+33.33); return fract((a.xx+a.yz)*a.zy); }
float h21(vec2 p){ vec3 a=fract(vec3(p.xyx)*.1031); a+=dot(a,a.yzx+33.33); return fract((a.x+a.y)*a.z); }
vec2 mp(vec2 p,float per){ return per>0.?mod(p,per):p; }
float vn(vec2 p,float per){ vec2 i=floor(p),f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.);
 return mix(mix(h21(mp(i,per)),h21(mp(i+vec2(1,0),per)),f.x),mix(h21(mp(i+vec2(0,1),per)),h21(mp(i+vec2(1,1),per)),f.x),f.y); }
float fb(vec2 p,float per,int o){ float s=0.,a=.5; for(int i=0;i<8;i++){ if(i>=o)break; s+=a*vn(p,per); p=p*2.+vec2(per>0.?0.:13.7); per*=2.; a*=.5; } return s; }
// x: nearest distance, y: second distance, zw: cell id
vec4 vor(vec2 p,float per){ vec2 i=floor(p),f=fract(p); vec4 r=vec4(9.,9.,0.,0.);
 for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y),c=mp(i+g,per); vec2 o=h22(c); float d=length(g+o-f);
  if(d<r.x){ r.y=r.x; r.x=d; r.zw=c; } else if(d<r.y) r.y=d; } return r; }
`;
const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
const qs = new THREE.Scene(); qs.add(quad);
const qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
export function drawQuad(renderer, material, target) {
  quad.material = material; const old = renderer.getRenderTarget();
  renderer.setRenderTarget(target); renderer.render(qs, qc); renderer.setRenderTarget(old);
}
const VS = 'out vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }';
export function fsMaterial(fs, uniforms = {}) {
  return new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VS, fragmentShader: fs, uniforms, depthTest: false, depthWrite: false, toneMapped: false });
}
function rt(w, h, { type = THREE.UnsignedByteType, mips = true, wrap = THREE.RepeatWrapping, format = THREE.RGBAFormat } = {}) {
  const t = new THREE.WebGLRenderTarget(w, h, { type, format, depthBuffer: false, generateMipmaps: mips, minFilter: mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: wrap, wrapT: wrap, anisotropy: mips ? 8 : 1 });
  return t;
}
export function bakeImage(renderer, body, w, h, o = {}) {
  const t = rt(w, h, o);
  const m = fsMaterial(`in vec2 v; layout(location=0) out vec4 o; ${NOISE}\n${body}`, o.uniforms);
  drawQuad(renderer, m, t); m.dispose(); return t.texture;
}
// surf(uv) gives albedo, height in units of tile width, and roughness. Returns {map (a=rough), nrm (a=height 0..1)}
function bakeSurface(renderer, surf, w, h, o = {}) {
  const map = bakeImage(renderer, `${surf}\nvoid main(){ vec3 a; float h,r; surf(v,a,h,r); o=vec4(sqrt(clamp(a,0.,1.)),r); }`, w, h, o);
  const nrm = bakeImage(renderer, `${surf}\nvoid main(){ vec3 a; float h,r,hx,hy; vec2 e=vec2(1./${w}.,1./${h}.); surf(v,a,h,r); surf(v+vec2(e.x,0.),a,hx,r); surf(v+vec2(0.,e.y),a,hy,r);
    vec3 n=normalize(vec3(-(hx-h)/e.x,-(hy-h)/e.y*${(o.aspect ?? 1).toFixed(3)},1.)); o=vec4(n*.5+.5,clamp(h*${(o.hscale ?? 20).toFixed(2)}+.5,0.,1.)); }`, w, h, o);
  return { map, nrm };
}
export function makeTextures(renderer, size = 1024) {
  const S = size, T = {};
  // Damp mineral grit. One tile spans 0.28 m on the ground, so grains read as 0.6 to 3 mm.
  T.sand = bakeSurface(renderer, /* glsl */`
  void surf(vec2 u,out vec3 a,out float h,out float r){
    vec4 g=vor(u*190.,190.), g2=vor(u*90.+.5,90.), p=vor(u*26.,26.);
    float id=h21(g.zw+3.), id2=h21(g2.zw+7.), id3=h21(p.zw+1.);
    float n=fb(u*8.,8.,5);
    vec3 pale=vec3(.50,.36,.23), warm=vec3(.40,.24,.13), dark=vec3(.075,.06,.055), quartz=vec3(.66,.58,.48);
    a=mix(pale,warm,smoothstep(.3,.75,n)); a=mix(a,dark,step(.86,id)); a=mix(a,quartz,step(.72,id)*step(id,.80)); a*=.72+.5*h21(g.zw+11.);
    h=(1.-smoothstep(0.,.62,g.x))*.0011+n*.010;
    float k=step(.80,id2)*(1.-smoothstep(.30,.52,g2.x)); a=mix(a,mix(vec3(.30,.19,.13),vec3(.52,.44,.36),h21(g2.zw)),k); h+=k*.0035*sqrt(max(0.,1.-g2.x*g2.x*3.5));
    float q=step(.87,id3)*(1.-smoothstep(.26,.36,p.x+.10*vn(u*104.,104.))); a=mix(a,mix(vec3(.24,.15,.11),vec3(.46,.38,.31),h21(p.zw))*(.8+.4*n),q); h+=q*.013*sqrt(max(0.,1.-p.x*p.x*7.));
    a*=.62+.55*smoothstep(0.,.5,1.-g.x); r=.86-.2*step(.72,id)*step(id,.80);
  }`, S, S);
  // Ground at metre scale. Tile spans 5 m.
  T.earth = bakeSurface(renderer, /* glsl */`
  void surf(vec2 u,out vec3 a,out float h,out float r){
    float n=fb(u*6.,6.,6), m=fb(u*22.+3.,22.,5), c=vor(u*30.,30.).x;
    a=mix(vec3(.72),vec3(1.22),n)*mix(vec3(1.05,.98,.9),vec3(.92,.98,1.02),m);
    h=n*.028+m*.008+(1.-c)*.0012; r=.9; a*=.5;
  }`, S, S);
  // Plain-weave canvas. One tile is 12 x 12 threads.
  T.canvas = bakeSurface(renderer, /* glsl */`
  void surf(vec2 u,out vec3 a,out float h,out float r){
    vec2 q=u*12.; vec2 i=floor(q); vec2 f=fract(q)-.5; float chk=mod(i.x+i.y,2.);
    float wob=.07*(vn(u*24.,24.)-.5);
    float warp=sqrt(max(0.,1.-pow((f.x+wob)*2.05,2.)))*(.55+.45*cos(3.14159*(f.y))*(chk*2.-1.)*1.);
    float weft=sqrt(max(0.,1.-pow((f.y-wob)*2.05,2.)))*(.55-.45*cos(3.14159*(f.x))*(chk*2.-1.)*1.);
    float top=max(warp,weft); bool W=warp>weft;
    float tw=W?sin((q.y*1.2+q.x*2.2)*12.566):sin((q.x*1.2+q.y*2.2)*12.566);
    float fib=vn(W?vec2(u.x*220.,u.y*40.):vec2(u.x*40.,u.y*220.),W?0.:0.);
    float id=W?h21(vec2(i.x,3.)):h21(vec2(i.y,9.));
    a=vec3(.62+.38*top)*(.78+.3*id)*(.80+.35*fib)*(.94+.06*tw); h=(top*.55+tw*.035+fib*.05)/12.; r=.92;
  }`, 512, 512, { hscale: 8 });
  // Weathered timber. v runs along the grain.
  T.wood = bakeSurface(renderer, /* glsl */`
  void surf(vec2 u,out vec3 a,out float h,out float r){
    float w=fb(vec2(u.x*4.,u.y*3.),0.,3)*.25; float g=vn(vec2((u.x+w*.12)*60.,u.y*2.5),0.), g2=vn(vec2((u.x+w*.12)*190.,u.y*7.),0.);
    float cr=smoothstep(.80,.92,vn(vec2((u.x+w*.1)*26.,u.y*2.1+7.),0.));
    a=mix(vec3(.20,.165,.135),vec3(.44,.39,.335),g*.6+g2*.4); a*=mix(1.,.16,cr); a*=.75+.5*fb(u*vec2(3.,5.),0.,4);
    h=(g*.006+g2*.003-cr*.022); r=.88;
  }`, 512, S, { wrap: THREE.MirroredRepeatWrapping });
  T.bark = bakeSurface(renderer, /* glsl */`
  void surf(vec2 u,out vec3 a,out float h,out float r){
    vec2 q=u*vec2(9.,6.); q.x+=.6*fb(u*vec2(6.,9.),0.,4); vec4 c=vor(q*vec2(1.,.45),0.); float e=smoothstep(.02,.30,c.y-c.x); float n=fb(u*vec2(40.,14.),0.,4);
    a=mix(vec3(.035,.026,.02),mix(vec3(.13,.10,.078),vec3(.24,.195,.155),n),e); h=e*.03+n*.012; r=.93; }`, 512, 512, { wrap: THREE.MirroredRepeatWrapping });
  T.rock = bakeSurface(renderer, /* glsl */`
  void surf(vec2 u,out vec3 a,out float h,out float r){
    float n=fb(u*5.,5.,6), m=fb(u*38.,38.,4); vec4 c=vor(u*70.,70.); float id=h21(c.zw);
    float cr=smoothstep(.0,.06,abs(fb(u*4.+9.,4.,5)-.47));
    a=mix(vec3(.30,.235,.19),vec3(.47,.40,.335),n); a=mix(a,vec3(.10,.085,.08),step(.86,id)*.7); a=mix(a,vec3(.60,.55,.49),step(.80,id)*step(id,.86)*.8);
    a*=.7+.6*m; a*=.55+.45*cr; h=n*.045+m*.010+cr*.008; r=.8; }`, S, S);
  // Sunflower leaf: u across, v from petiole to tip.
  T.leaf = bakeSurface(renderer, /* glsl */`
  float vein(vec2 u){ float x=abs(u.x-.5); float v=1.-smoothstep(.004,.013,x*(1.2-.5*u.y+.2));
    float s=(u.y-x*1.05)*8.5+.18*vn(vec2(u.x*5.,u.y*6.),0.); float k=abs(fract(s)-.5); float l=smoothstep(.5-.035-.03*(1.-x*2.),.5,k); v=max(v,l*(1.-x*1.1)*.9*step(.0,u.y-x*.7));
    vec4 c=vor(u*vec2(26.,30.)+.5*vn(u*20.,0.),0.); v=max(v,(1.-smoothstep(.02,.10,c.y-c.x))*.42); return v; }
  void surf(vec2 u,out vec3 a,out float h,out float r){
    float v=vein(u), n=fb(u*14.,0.,5); vec4 b=vor(u*110.,0.);
    a=mix(vec3(.050,.098,.026),vec3(.098,.158,.044),n); a=mix(a,vec3(.22,.28,.12),v*.55);
    float sp=smoothstep(.63,.70,fb(u*9.+4.,0.,4)); a=mix(a,vec3(.26,.20,.06),sp*.55);
    h=-v*.0075+n*.012+(1.-b.x)*.0016; r=.62; }`, 768, 1024, { wrap: THREE.ClampToEdgeWrapping });
  // Ray floret: u across, v from base to tip.
  T.petal = bakeSurface(renderer, /* glsl */`
  void surf(vec2 u,out vec3 a,out float h,out float r){
    float w=.02*fb(u*vec2(4.,3.),0.,3); float k=vn(vec2((u.x+w)*17.,u.y*1.1),0.), f=vn(vec2((u.x+w)*70.,u.y*3.),0.), c=vn(u*vec2(150.,420.),0.);
    float ridge=pow(abs(sin((u.x+w)*3.14159*6.)),6.);
    vec3 lo=vec3(.80,.36,.006), hi=vec3(.93,.60,.018); a=mix(lo,hi,.35+.5*k+.2*f-.1); a=mix(a,vec3(.72,.27,.004),(1.-smoothstep(0.,.30,u.y))*.55);
    a*=1.-.16*ridge; a*=.93+.10*c; float br=smoothstep(.72,.80,fb(u*vec2(7.,16.)+2.,0.,4)); a=mix(a,vec3(.42,.21,.03),br*.45);
    h=k*.020+f*.005-ridge*.010+c*.0008; r=.55; }`, 512, S, { wrap: THREE.ClampToEdgeWrapping, aspect: 0.3 });
  T.uv = {};
  for (const [k, s] of Object.entries(UV_PATTERNS)) T.uv[k] = bakeUVPattern(renderer, s);
  return T;
}
// Separate ultraviolet reflectance textures for the rays. "absorbing" is the share of the petal's length,
// from the base, that absorbs UV. Proportions are measured genotype means (Todesco et al. 2022); the reflectance
// values are estimates. Both come from the shared honeybee profile.
export const UV_PATTERNS = {
  small: { absorbing: HB.luvpSmall.value.mean, base: HB.liguleUvBase.value, tip: HB.liguleUvTip.value },
  large: { absorbing: HB.luvpLarge.value.mean, base: HB.liguleUvBase.value, tip: HB.liguleUvTip.value },
  none: { flat: HB.uvFallback.value }, // fallback when no UV data exists: uniform, so it can never invent a marking
};
export function bakeUVPattern(renderer, s) {
  if (s.flat !== undefined) return bakeImage(renderer, `void main(){ o=vec4(${s.flat.toFixed(4)}); }`, 4, 4, { wrap: THREE.ClampToEdgeWrapping });
  return bakeImage(renderer, /* glsl */`void main(){
    float st=vn(vec2(v.x*34.,v.y*1.6),0.)*.6+vn(vec2(v.x*110.,v.y*4.),0.)*.4; float x=abs(v.x-.5)*2.;
    float edge=${s.absorbing.toFixed(4)}+(st-.5)*.13-.05*x*x+.02; float t=smoothstep(-.035,.055,v.y-edge);
    float r=mix(${s.base.toFixed(4)},${s.tip.toFixed(4)}*(.86+.22*st),t); o=vec4(r); }`, 256, 1024, { wrap: THREE.ClampToEdgeWrapping });
}
