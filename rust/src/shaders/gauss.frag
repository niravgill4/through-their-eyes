// One axis of a Gaussian whose width follows the perspective stretch, so the blur is constant in visual angle.
in vec2 v; layout(location=0) out vec4 o; uniform sampler2D tS; uniform vec2 uDir; uniform vec2 uSF; // sigma and focal length in pixels
void main(){
  vec2 sz=vec2(textureSize(tS,0)), q=(v-.5)*sz/uSF.y, d=uDir/sz; float x=dot(q,uDir), s=min(uSF.x*sqrt((1.+x*x)*(1.+dot(q,q))),4.);
  vec4 a=texture(tS,v);
  if(s<.6){ float k=.5*s*s; o=a*(1.-2.*k)+(texture(tS,v+d)+texture(tS,v-d))*k; return; }
  float w=1.; for(int i=1;i<=12;i++){ float f=float(i); if(f>s*3.+.5)break; float k=exp(-.5*f*f/(s*s)); a+=(texture(tS,v+d*f)+texture(tS,v-d*f))*k; w+=2.*k; }
  o=a/w;
}
