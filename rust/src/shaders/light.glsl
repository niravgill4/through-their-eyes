// Light for every surface, in four bands: R, G, B and ultraviolet in alpha. A white surface in this light is near 1.
// Ultraviolet reflectance arrives as its own number from the material. Nothing here works it out from colour.
layout(location=0) out vec4 o;
uniform highp sampler2DArrayShadow tShadow; uniform vec3 uEye;
uniform vec4 uSh[3]; // each shadow map's middle, along SUN_R, SUN_U and SUN, and its reach
const vec4 SUNLIGHT=vec4(4.10,3.75,3.24,2.50)/3.14159265;
const vec4 SKYLIGHT=vec4(.42,.49,.60,.80), BOUNCE=vec4(.36,.27,.18,.13);
const vec4 HAZE=vec4(.50,.60,.70,.86), HAZE_K=vec4(.0011,.0014,.0019,.0030);
float h2(vec2 p){ vec3 a=fract(vec3(p.xyx)*.1031); a+=dot(a,a.yzx+33.33); return fract((a.x+a.y)*a.z); }
float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
// Shadows are drawn once, with every plant at rest, and looked up at the rest position. Swaying plants carry theirs along.
float shadow(vec3 rest, vec3 N){
  vec3 q=vec3(dot(rest,SUN_R),dot(rest,SUN_U),dot(rest,SUN)), e=q-uSh[0].xyz; float i=0., ext=uSh[0].w;
  if(max(abs(e.x),abs(e.y))>ext*.98){ i=1.; e=q-uSh[1].xyz; ext=uSh[1].w;
    if(max(abs(e.x),abs(e.y))>ext*.98){ i=2.; e=q-uSh[2].xyz; ext=uSh[2].w; if(max(abs(e.x),abs(e.y))>ext*.98) return 1.; } }
  float px=ext/SHADOW_PX*2.; e+=vec3(dot(N,SUN_R),dot(N,SUN_U),dot(N,SUN))*px*1.2;
  vec3 c=vec3(e.xy/ext*.5+.5,.5-e.z/SHADOW_D*.5-px*.6/SHADOW_D); float d=.75/SHADOW_PX, s=0.;
  s+=texture(tShadow,vec4(c.xy+vec2(d,d*.4),i,c.z)); s+=texture(tShadow,vec4(c.xy+vec2(-d*.4,d),i,c.z));
  s+=texture(tShadow,vec4(c.xy+vec2(-d,-d*.4),i,c.z)); s+=texture(tShadow,vec4(c.xy+vec2(d*.4,-d),i,c.z));
  return s*.25;
}
vec3 bump(vec3 N, vec3 P, vec2 uv, vec3 n){
  vec3 q0=dFdx(P),q1=dFdy(P); vec2 s0=dFdx(uv),s1=dFdy(uv); vec3 a=cross(q1,N),b=cross(N,q0);
  vec3 T=a*s0.x+b*s1.x, B=a*s0.y+b*s1.y; float d=max(dot(T,T),dot(B,B)), k=d<=0.?0.:inversesqrt(d);
  return normalize(T*(n.x*k)+B*(n.y*k)+N*n.z);
}
vec4 shade(vec3 P, vec3 rest, vec3 N, vec4 albedo, vec4 through, float ao, float rough){
  vec3 V=uEye-P; float dist=length(V); V/=dist;
  float sh=shadow(rest,N)*mix(1.,ao,.35), r=length(P.xz);
  if(r>14.) sh*=mix(1.,.22+.78*smoothstep(.40,.56,n2(P.xz*.021+1.7)*.62+n2(P.xz*.0483+7.9)*.38),smoothstep(14.,30.,r));
  float nl=max(dot(N,SUN),0.), back=clamp(-.85*dot(N,SUN)+.15,0.,1.);
  vec4 amb=mix(BOUNCE,SKYLIGHT,N.y*.5+.5)*ao;
  vec4 c=albedo*(SUNLIGHT*(nl*sh)+amb)+through*(SUNLIGHT*(back*sh)+amb*.5);
  vec3 H=normalize(V+SUN); float a=rough*rough, nh=max(dot(N,H),0.), dd=nh*nh*(a*a-1.)+1., f=.04+.96*pow(1.-max(dot(V,H),0.),5.);
  c+=SUNLIGHT*(nl*sh*f*a*a/(dd*dd*4.*max(.1,mix(dot(N,V),1.,.3))));
  c+=SKYLIGHT*(.05*pow(1.-max(dot(N,V),0.),4.)*(1.-rough)*ao);
  return max(mix(HAZE,c,exp(-HAZE_K*dist)),0.);
}
