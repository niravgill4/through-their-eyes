// The last step: the frozen or live scene, seen by a person (VIEW 0), the dog (1) or the bee (2).
in vec2 v; layout(location=0) out vec4 o;
uniform sampler2D tS,tFine,tCoarse; uniform vec4 uRow0,uRow1,uRow2; uniform vec2 uD0,uD1,uSF; uniform vec2 uCubic; uniform float uRaw;
vec4 cubic(sampler2D t, vec2 u){ vec2 z=vec2(textureSize(t,0)), p=u*z-.5, f=fract(p); p-=f; vec2 f2=f*f,f3=f2*f, a=(1.-3.*f+3.*f2-f3)/6.,b=(4.-6.*f2+3.*f3)/6.,c=(1.+3.*f+3.*f2-3.*f3)/6.,d=f3/6., g0=a+b,g1=c+d, h0=(p-.5+b/g0)/z, h1=(p+1.5+d/g1)/z;
  return (texture(t,h0)*g0.x+texture(t,vec2(h1.x,h0.y))*g1.x)*g0.y+(texture(t,vec2(h0.x,h1.y))*g0.x+texture(t,h1)*g1.x)*g1.y; }
vec3 tone(vec3 c){ c=max(c*.80,0.); vec3 a=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14); float p=max(c.r,max(c.g,c.b)), tp=(p*(2.51*p+.03))/(p*(2.43*p+.59)+.14); return clamp(mix(c*(tp/max(p,1e-5)),a,.62),0.,1.); }
vec3 enc(vec3 c){ return mix(c*12.92,1.055*pow(max(c,vec3(1e-6)),vec3(1./2.4))-.055,step(.0031308,c)); }
void main(){
#if VIEW == 0
  vec4 s=texture(tS,v); vec3 c=s.rgb;
#elif VIEW == 1
  // The dog's blur is under a pixel wide: three taps an axis with the right variance.
  vec2 sz=vec2(textureSize(tS,0)), q=(v-.5)*sz/uSF.y, e=1./sz, k=.5*uSF.x*uSF.x*(1.+q*q)*(1.+dot(q,q)); vec3 kx=vec3(k.x,1.-2.*k.x,k.x), ky=vec3(k.y,1.-2.*k.y,k.y); vec4 s=vec4(0.);
  for(int y=0;y<3;y++)for(int x=0;x<3;x++) s+=texture(tS,v+vec2(x-1,y-1)*e)*(kx[x]*ky[y]);
  vec3 c=tteDog(s,uRow0,uRow1,uD0,uD1);
#else
  vec4 s=uCubic.x>.5?cubic(tFine,v):texture(tFine,v), w=uCubic.y>.5?cubic(tCoarse,v):texture(tCoarse,v);
  vec3 c=tteBeeFalseColour(tteBeeCombine(tteBeeCatch(s,uRow0,uRow1,uRow2),tteBeeCatch(w,uRow0,uRow1,uRow2)));
  if(uRaw>1.5) s=w;
#endif
  if(uRaw>.5){ o=vec4(s.rgb,1.); return; }
  float n=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5; o=vec4(enc(tone(c))+n/255.,1.);
}
