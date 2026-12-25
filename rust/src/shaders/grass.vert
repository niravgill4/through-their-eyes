layout(location=0) in vec4 aP; layout(location=1) in vec4 aQ; layout(location=2) in vec4 aR;
uniform mat4 uVP; uniform vec4 uPush; uniform vec3 uCam; uniform vec4 uLod; // segments, share drawn, instances in the cell, size of a pixel at 1 m
out vec3 vP,vR,vN; out vec4 vK; out float vS;
void blade(float t, vec2 w, float still, out vec3 p, out vec3 tg){
  float H=aQ.x; vec2 dir=vec2(cos(aP.w),sin(aP.w)), bend=dir*aQ.z*H+w*H; float squash=0.;
  if(still<.5){ vec2 d=aP.xz-uPush.xz; float l=length(d), k=1.-smoothstep(uPush.w*.25,uPush.w*1.35,l); k*=step(abs(uPush.y-aP.y),1.2); bend+=d/max(l,.02)*k*H*1.05; squash=k*.45; }
  float b=length(bend); if(b>H*1.15){ bend*=H*1.15/b; b=H*1.15; }
  float t2=t*t, up=H*(1.-squash*.6)*sqrt(max(.06,1.-min(.94,b*b/(H*H)*.62)));
  p=vec3(aP.x+bend.x*t2,aP.y+up*t*(1.-.22*b/H*t2),aP.z+bend.y*t2);
  tg=normalize(vec3(2.*bend.x*t,up*(1.-.66*b/H*t2)+1e-4,2.*bend.y*t));
}
void main(){
  int row=gl_VertexID/2; float x=float(gl_VertexID&1)-.5, t=min(float(row)/uLod.x,1.); if(row==int(uLod.x)) x=0.;
  vec2 w=(windAt(aP.xz+aR.x*.35)*(.30+.5*aQ.x)+vec2(sin(uTime*(3.+aR.x*4.)+aR.x*40.),cos(uTime*(2.6+aR.x*3.)+aR.x*17.))*.011)*aR.z;
  vec3 p,tg,r,g; blade(t,w,0.,p,tg); blade(t,vec2(0.),1.,r,g);
#ifdef SHADOW
  p=r; tg=g;
#endif
  bool stalk=aR.y>.5&&aR.y<1.5, low=aR.y>1.5; float wide=aQ.y;
  if(stalk) wide=t>.62?.0055*(1.-t)*2.4+.0012:.0015; else if(low) wide*=sin(3.1416*(.12+.88*t)); else wide*=(1.-pow(t,2.2))*(.65+.7*smoothstep(0.,.15,t));
#ifndef SHADOW
  wide=max(wide,min(uLod.w*distance(p,uCam)*.75,wide*4.));                          // thin blades stay about a pixel wide
  float edge=float(gl_InstanceID)/uLod.z/uLod.y; wide*=1.-smoothstep(.8,1.,edge); // blades about to be dropped shrink first
#endif
  vec3 S=vec3(-sin(aP.w),0.,cos(aP.w)), N=normalize(cross(S,tg)); float tw=(aR.x-.5)*2.2*t; vec3 S2=S*cos(tw)+N*sin(tw); N=normalize(cross(S2,tg));
  vec3 off=S2*(x*wide)+N*(abs(x)*wide*.38); vP=p+off; vR=r+off; vN=normalize(N-S2*x*1.1); vK=vec4(aQ.w,t,aR.x,x); vS=aR.y;
  gl_Position=uVP*vec4(vP,1.);
}
