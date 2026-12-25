// Paints one layer of the surface texture array: colour and roughness, then normal and height.
// LAYER picks the surface. Order matches mesh.rs. Height is in tile widths.
#if LAYER == 0 // sand
#define ASPECT 1.0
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
  }
#elif LAYER == 1 // earth
#define ASPECT 1.0
void surf(vec2 u,out vec3 a,out float h,out float r){
    float n=fb(u*6.,6.,6), m=fb(u*22.+3.,22.,5), c=vor(u*30.,30.).x;
    a=mix(vec3(.72),vec3(1.22),n)*mix(vec3(1.05,.98,.9),vec3(.92,.98,1.02),m);
    h=n*.028+m*.008+(1.-c)*.0012; r=.9; a*=.5;
  }
#elif LAYER == 2 // rock
#define ASPECT 1.0
void surf(vec2 u,out vec3 a,out float h,out float r){
    float n=fb(u*5.,5.,6), m=fb(u*38.,38.,4); vec4 c=vor(u*70.,70.); float id=h21(c.zw);
    float cr=smoothstep(.0,.06,abs(fb(u*4.+9.,4.,5)-.47));
    a=mix(vec3(.30,.235,.19),vec3(.47,.40,.335),n); a=mix(a,vec3(.10,.085,.08),step(.86,id)*.7); a=mix(a,vec3(.60,.55,.49),step(.80,id)*step(id,.86)*.8);
    a*=.7+.6*m; a*=.55+.45*cr; h=n*.045+m*.010+cr*.008; r=.8; }
#elif LAYER == 3 // bark
#define ASPECT 1.0
void surf(vec2 u,out vec3 a,out float h,out float r){
    vec2 q=u*vec2(9.,6.); q.x+=.6*fb(u*vec2(6.,9.),0.,4); vec4 c=vor(q*vec2(1.,.45),0.); float e=smoothstep(.02,.30,c.y-c.x); float n=fb(u*vec2(40.,14.),0.,4);
    a=mix(vec3(.035,.026,.02),mix(vec3(.13,.10,.078),vec3(.24,.195,.155),n),e); h=e*.03+n*.012; r=.93; }
#elif LAYER == 4 // leaf
#define ASPECT 1.0
float vein(vec2 u){ float x=abs(u.x-.5); float v=1.-smoothstep(.004,.013,x*(1.2-.5*u.y+.2));
    float s=(u.y-x*1.05)*8.5+.18*vn(vec2(u.x*5.,u.y*6.),0.); float k=abs(fract(s)-.5); float l=smoothstep(.5-.035-.03*(1.-x*2.),.5,k); v=max(v,l*(1.-x*1.1)*.9*step(.0,u.y-x*.7));
    vec4 c=vor(u*vec2(26.,30.)+.5*vn(u*20.,0.),0.); v=max(v,(1.-smoothstep(.02,.10,c.y-c.x))*.42); return v; }
  void surf(vec2 u,out vec3 a,out float h,out float r){
    float v=vein(u), n=fb(u*14.,0.,5); vec4 b=vor(u*110.,0.);
    a=mix(vec3(.050,.098,.026),vec3(.098,.158,.044),n); a=mix(a,vec3(.22,.28,.12),v*.55);
    float sp=smoothstep(.63,.70,fb(u*9.+4.,0.,4)); a=mix(a,vec3(.26,.20,.06),sp*.55);
    h=-v*.0075+n*.012+(1.-b.x)*.0016; r=.62; }
#elif LAYER == 5 // petal
#define ASPECT 0.3
void surf(vec2 u,out vec3 a,out float h,out float r){
    float w=.02*fb(u*vec2(4.,3.),0.,3); float k=vn(vec2((u.x+w)*17.,u.y*1.1),0.), f=vn(vec2((u.x+w)*70.,u.y*3.),0.), c=vn(u*vec2(150.,420.),0.);
    float ridge=pow(abs(sin((u.x+w)*3.14159*6.)),6.);
    vec3 lo=vec3(.80,.36,.006), hi=vec3(.93,.60,.018); a=mix(lo,hi,.35+.5*k+.2*f-.1); a=mix(a,vec3(.72,.27,.004),(1.-smoothstep(0.,.30,u.y))*.55);
    a*=1.-.16*ridge; a*=.93+.10*c; float br=smoothstep(.72,.80,fb(u*vec2(7.,16.)+2.,0.,4)); a=mix(a,vec3(.42,.21,.03),br*.45);
    h=k*.020+f*.005-ridge*.010+c*.0008; r=.55; }
#elif LAYER == 6 // canvas
#define ASPECT 1.0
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
  }
#else // plain: slight mottling for coloured surfaces
#define ASPECT 1.0
void surf(vec2 u,out vec3 a,out float h,out float r){ float n=fb(u*24.,24.,5); a=vec3(.72+.5*n); h=n*.004; r=.62; }
#endif
in vec2 v; uniform vec2 uPx;
layout(location=0) out vec4 oMap; layout(location=1) out vec4 oNrm;
void main(){
  vec3 a,b; float h,r,hx,hy,q;
  surf(v,a,h,r); surf(v+vec2(uPx.x,0.),b,hx,q); surf(v+vec2(0.,uPx.y),b,hy,q);
  oMap=vec4(sqrt(clamp(a,0.,1.)),r);
  oNrm=vec4(normalize(vec3(-(hx-h)/uPx.x,-(hy-h)/uPx.y*ASPECT,1.))*.5+.5,clamp(h*20.+.5,0.,1.));
}
