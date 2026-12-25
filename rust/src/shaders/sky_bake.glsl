// Sky in four bands (R, G, B, UV), painted once. BAND: the horizon strip from -2 to 18 degrees, with ray-marched mountains.
in vec2 v; layout(location=0) out vec4 o;
vec4 air(vec3 d){
  float y=max(d.y,0.); float m=max(dot(d,SUN),0.);
  vec4 zen=vec4(.070,.170,.42,.72), hor=vec4(.47,.60,.74,.98);
  vec4 c=mix(hor,zen,pow(1.-exp(-y*4.2),.8));
  c+=vec4(1.,.86,.66,.55)*(.16*pow(m,6.)+.35*pow(m,48.));
  c=mix(c,vec4(.62,.62,.60,.70),exp(-y*14.)*.45);
  return c;
}
float cl(vec2 p){ vec2 w=vec2(fb(p*1.3+3.,0.,3),fb(p*1.3+9.,0.,3)); float b=fb(p+.55*w,0.,8); float k=1.-vor(p*2.6+w,0.).x, k2=1.-vor(p*6.1+w*2.,0.).x; return b*.78+k*.17+k2*.08; }
vec4 sky(vec3 d){
  vec4 c=air(d); if(d.y>.005){
    vec2 p=d.xz/(d.y+.20)*1.15+vec2(2.3,1.7); float side=smoothstep(-.9,1.,d.x*.75-d.z*.55);
    float n=cl(p), cov=mix(.585,.455,side); float den=smoothstep(cov,cov+.085,n);
    float n2=cl(p+SUN.xz*.13); float lit=clamp(.55+(n-n2)*5.0,0.,1.4); float thick=smoothstep(cov+.04,cov+.22,n);
    vec4 hi=vec4(1.42,1.27,1.08,1.0), lo=vec4(.27,.32,.40,.52); vec4 cc=mix(lo,hi,lit*(1.-.55*thick)); cc+=vec4(.9,.75,.55,.4)*pow(max(dot(d,SUN),0.),10.)*(1.-thick)*.5;
    c=mix(c,cc,den*smoothstep(.0,.10,d.y)*.94);
    // distant rain curtain left by the storm
    float az=atan(d.x,-d.z); float rc=smoothstep(.55,.85,az)*(1.-smoothstep(1.35,1.8,az))*(1.-smoothstep(.10,.30,d.y)); rc*=.55+.45*vn(vec2(az*42.,d.y*2.5),0.);
    c=mix(c,vec4(.30,.35,.42,.52),rc*.62);
  }
  return c;
}
#ifdef BAND
float rid(vec2 p){ float s=0.,a=.55; for(int i=0;i<6;i++){ float n=1.-abs(vn(p,0.)*2.-1.); s+=a*n*n; p=mat2(.8,.6,-.6,.8)*p*2.07+7.; a*=.48; } return s; }
float H(vec2 p){ float r=length(p); float az=atan(p.x,-p.y);
  float env=smoothstep(2.4,4.6,r)*(1.-smoothstep(6.5,8.5,r)); 
  float sad=1.-.72*exp(-pow((az-.17)/.085,2.)); float big=.55+.45*sin(az*2.+1.9)+.30*exp(-pow((az-.42)/.16,2.))+.22*exp(-pow((az+.08)/.14,2.));
  float near=smoothstep(1.2,1.9,r)*(1.-smoothstep(2.0,2.7,r))*.10*rid(p*1.7+3.);
  return env*sad*big*(.18+.72*rid(p*.62))*.98+near; }
void main(){ float az=(v.x-.5)*6.2831853, el=radians(mix(-2.,18.,v.y)); vec3 d=vec3(sin(az)*cos(el),sin(el),-cos(az)*cos(el)); vec4 c=sky(d);
    float t=1.2; bool hit=false; float dt=.06; 
    if(el<.30){ for(int i=0;i<90;i++){ vec3 p=d*t; float hh=H(p.xz); if(p.y<hh){ hit=true; break; } dt=.02+.012*t; t+=dt; if(t>8.6)break; } }
    if(hit){ float a=t-dt,b=t; for(int i=0;i<6;i++){ float mid=(a+b)*.5; vec3 p=d*mid; if(p.y<H(p.xz)) b=mid; else a=mid; } t=b;
      vec2 p=(d*t).xz; float e=.012; vec3 n=normalize(vec3(H(p)-H(p+vec2(e,0.)),e,H(p)-H(p+vec2(0.,e)))); float nl=max(dot(n,SUN),0.); 
      float veg=smoothstep(.5,.75,n.y)*vn(p*90.,0.); vec4 al=mix(vec4(.27,.185,.135,.07),vec4(.13,.135,.075,.045),veg*.8); al*=.75+.5*vn(p*24.,0.);
      float cs=smoothstep(.42,.58,fb(p*.8+4.,0.,4)); vec4 L=al*(vec4(2.5,2.25,1.9,1.5)*nl*(.25+.75*cs)*.45+vec4(.32,.42,.58,.8)*(.5+.5*n.y));
      vec4 hz=air(normalize(vec3(d.x,.05,d.z))); vec4 k=vec4(.085,.105,.15,.26); c=mix(hz*vec4(.80,.86,.95,1.),L,exp(-k*t*1.25)); }
    o=c; }
#else
void main(){ float az=(v.x-.5)*6.2831853, el=(v.y-.5)*3.14159265; o=sky(vec3(sin(az)*cos(el),sin(el),-cos(az)*cos(el))); }
#endif
