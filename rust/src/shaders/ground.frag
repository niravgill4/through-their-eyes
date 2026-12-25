in vec3 vP,vN; in vec4 vG; uniform sampler2DArray tMap,tNrm; uniform vec4 uBlob[2];
void main(){
  vec2 w=vP.xz; float d=length(uEye-vP);
  vec2 u1=w/.28, u2=mat2(.8,.6,-.6,.8)*w/5., u4=mat2(.6,.8,-.8,.6)*w/1.13;
  vec4 s1=texture(tMap,vec3(u1,0.)), s4=texture(tMap,vec3(u4,0.)), e=texture(tMap,vec3(u2,1.));
  vec2 n=(texture(tNrm,vec3(u1,0.)).xy*2.-1.)*.75+(texture(tNrm,vec3(u2,1.)).xy*2.-1.)+(texture(tNrm,vec3(u4,0.)).xy*2.-1.)*.35;
  vec3 col=mix(s1.rgb*s1.rgb,s4.rgb*s4.rgb,.35);
  float ev=dot(e.rgb*e.rgb,vec3(.333))*2., bed=vG.x; col*=.55+.62*ev;
  float wet=clamp(vG.y+.16+.42*smoothstep(.46,.66,n2(w*.85+5.)*.6+n2(w*2.7)*.4),0.,1.);
  vec3 soil=mix(col*vec3(.74,.66,.56),vec3(.33,.245,.125)*(.5+e.r),clamp(vG.z,0.,.75)*(.5+.5*e.r));
  col=mix(soil,col*vec3(1.06,1.,.93),smoothstep(.15,.6,bed)); col*=1.-.30*vG.w;
  col*=mix(vec3(.80,.78,.78),vec3(1.14,1.08,1.),n2(w*.23+3.)*.6+n2(w*.71)*.4);
  float far=smoothstep(9.,26.,length(w)), gr=smoothstep(.42,.62,n2(w*.11+9.)*.55+n2(w*.9)*.45)*(1.-bed);
  col=mix(col,mix(vec3(.23,.19,.085),vec3(.10,.125,.04),n2(w*.31+2.)),gr*far*.8);
  float damp=clamp(wet+.35*(ev-.5),0.,1.); col*=mix(1.,.55,damp*.75);
  float uv=mix(.128,.054,damp); // dry and wet sand
  float ao=1.; for(int i=0;i<2;i++){ vec3 q=vP-uBlob[i].xyz; ao*=1.-.75*exp(-dot(q,q)/(uBlob[i].w*uBlob[i].w)); }
  o=shade(vP,vP,normalize(normalize(vN)-vec3(n.x,0.,n.y)*.8/(1.+d*.03)),vec4(min(col,1.),uv),vec4(0.),ao,mix(.9,.45,damp*damp));
}
