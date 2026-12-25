// The last step: the frozen or live scene, seen by a person (VIEW 0), the dog (1) or the bee (2).
in vec2 v; layout(location=0) out vec4 o;
uniform sampler2D tS,tFine,tCoarse; uniform vec4 uRow0,uRow1,uRow2; uniform vec2 uD0,uD1,uSF; uniform vec2 uCubic; uniform float uRaw;
vec4 cubic(sampler2D t, vec2 u){ vec2 z=vec2(textureSize(t,0)), p=u*z-.5, f=fract(p); p-=f; vec2 f2=f*f,f3=f2*f, a=(1.-3.*f+3.*f2-f3)/6.,b=(4.-6.*f2+3.*f3)/6.,c=(1.+3.*f+3.*f2-3.*f3)/6.,d=f3/6., g0=a+b,g1=c+d, h0=(p-.5+b/g0)/z, h1=(p+1.5+d/g1)/z;
  return (texture(t,h0)*g0.x+texture(t,vec2(h1.x,h0.y))*g1.x)*g0.y+(texture(t,vec2(h0.x,h1.y))*g0.x+texture(t,h1)*g1.x)*g1.y; }
vec3 tone(vec3 c){ c=max(c*.80,0.); vec3 a=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14); float p=max(c.r,max(c.g,c.b)), tp=(p*(2.51*p+.03))/(p*(2.43*p+.59)+.14); return clamp(mix(c*(tp/max(p,1e-5)),a,.62),0.,1.); }
vec3 enc(vec3 c){ return mix(c*12.92,1.055*pow(max(c,vec3(1e-6)),vec3(1./2.4))-.055,step(.0031308,c)); }
#if VIEW == 1
// Texels 3 and 4 share one read. Its place is set for a blur 1.4 pixels wide, close enough for the little they weigh.
#define FAR_TAP 3.15
// Weights beside a middle weight of 1, for a blur of variance s2: texels 1 and 2 together, where to read them, texels 3 and 4 together.
vec3 dogTaps(float s2){
  // Narrower than a sampled Gaussian can be: three texels that keep the right contrast in bars 3 pixels wide a cycle, near the finest a
  // screen shows. Matching the variance instead leaves those bars up to 0.1 too strong.
  if(s2<.5){ float k=(1.-exp(-2.1932*s2))/3.; return vec3(k/(1.-2.*k),1.,0.); }
  float a=exp(-.5/s2), b=exp(-2./s2); return vec3(a+b,1.+b/(a+b),exp(-4.5/s2)+exp(-8./s2));
}
#endif
void main(){
#if VIEW == 0
  vec4 s=texture(tS,v); vec3 c=s.rgb;
#elif VIEW == 1
  // The dog's blur is a fraction of a pixel in the middle and up to about two pixels at the edges of a large picture, where the
  // projection stretches. Each read off the middle covers two texels, so 9 reads span 5 by 5 texels and 25 span 9 by 9.
  vec2 sz=vec2(textureSize(tS,0)), q=(v-.5)*sz/uSF.y, e=1./sz, s2=uSF.x*uSF.x*(1.+q*q)*(1.+dot(q,q)); vec3 kx=dogTaps(s2.x), ky=dogTaps(s2.y);
  float far=max(s2.x,s2.y)>.8?2.:1.; vec4 s=vec4(0.); float sum=0.;
  for(float y=-far;y<=far;y++)for(float x=-far;x<=far;x++){ vec2 i=abs(vec2(x,y)), w=vec2(i.x<.5?1.:i.x<1.5?kx.x:kx.z,i.y<.5?1.:i.y<1.5?ky.x:ky.z), o=vec2(i.x<1.5?kx.y:FAR_TAP,i.y<1.5?ky.y:FAR_TAP); s+=textureLod(tS,v+sign(vec2(x,y))*o*e,0.)*(w.x*w.y); sum+=w.x*w.y; }
  s/=sum;
  vec3 c=tteDog(s,uRow0,uRow1,uD0,uD1);
#else
  vec4 s=uCubic.x>.5?cubic(tFine,v):texture(tFine,v), w=uCubic.y>.5?cubic(tCoarse,v):texture(tCoarse,v);
  vec3 c=tteBeeFalseColour(tteBeeCombine(tteBeeCatch(s,uRow0,uRow1,uRow2),tteBeeCatch(w,uRow0,uRow1,uRow2)));
  if(uRaw>1.5) s=w;
#endif
  if(uRaw>.5){ o=vec4(s.rgb,1.); return; }
  float n=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5; o=vec4(enc(tone(c))+n/255.,1.);
}
