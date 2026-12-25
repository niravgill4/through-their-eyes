in vec2 v; layout(location=0) out vec4 o;
uniform sampler2D tDome,tBand; uniform vec3 uRight,uUp,uFwd;
void main(){
  vec3 n=normalize(uFwd+uRight*(v.x*2.-1.)+uUp*(v.y*2.-1.));
  float az=atan(n.x,-n.z)/6.2831853+.5, el=asin(clamp(n.y,-1.,1.)), bv=(degrees(el)+2.)/20.;
  vec4 c=textureLod(tDome,vec2(az,el/3.14159265+.5),0.);
  if(bv<.98) c=mix(textureLod(tBand,vec2(az,clamp(bv,.002,.998)),0.),c,smoothstep(.80,.98,bv));
  float m=dot(n,SUN); c+=vec4(1.,.93,.8,.7)*(smoothstep(.99985,.99996,m)*60.+pow(max(m,0.),900.)*2.2);
  o=min(c,vec4(60.));
}
