in vec3 vP,vR,vN,vC; in vec2 vT; in vec4 vK; flat in vec2 vF;
uniform sampler2DArray tMap,tNrm;
float h21(vec2 p){ return h2(p); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
// Ultraviolet along a ray floret: absorbing from the base to `share` of its length, reflecting beyond (Todesco et al. 2022).
float petalUV(vec2 v, float share){
  float st=vn(vec2(v.x*34.,v.y*1.6))*.6+vn(vec2(v.x*110.,v.y*4.))*.4, x=abs(v.x-.5)*2.;
  float edge=share+(st-.5)*.13-.05*x*x+.02;
  return mix(UV_BASE,UV_TIP*(.86+.22*st),smoothstep(-.035,.055,v.y-edge));
}
void main(){
  vec3 V=uEye-vP; vec4 a=texture(tMap,vec3(vT,vF.x)); vec3 n=texture(tNrm,vec3(vT,vF.x)).xyz*2.-1.;
  vec3 N=normalize(vN); if(dot(N,V)<0.) N=-N; N=bump(N,-V,vT,n*vec3(1.3,1.3,1.));
  float uv=vK.y; bool petal=vF.x>4.5&&vF.x<5.5;
  if(petal) uv=vF.y<0.?UV_FALLBACK:petalUV(vT,vF.y);
  vec3 c=min(a.rgb*a.rgb*vC,1.); vec3 t=c*(petal?vec3(.60,.46,.25):vec3(1.,1.2,.45))*vK.z;
  o=shade(vP,vR,N,vec4(c,uv),vec4(t,uv*(petal?.08:.1)*vK.z),vK.x,a.a);
}
