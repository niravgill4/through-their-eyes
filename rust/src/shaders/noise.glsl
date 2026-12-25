// Hash, value and cell noise.
vec2 h22(vec2 p){ vec3 a=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); a+=dot(a,a.yzx+33.33); return fract((a.xx+a.yz)*a.zy); }
float h21(vec2 p){ vec3 a=fract(vec3(p.xyx)*.1031); a+=dot(a,a.yzx+33.33); return fract((a.x+a.y)*a.z); }
vec2 mp(vec2 p,float per){ return per>0.?mod(p,per):p; }
float vn(vec2 p,float per){ vec2 i=floor(p),f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.);
 return mix(mix(h21(mp(i,per)),h21(mp(i+vec2(1,0),per)),f.x),mix(h21(mp(i+vec2(0,1),per)),h21(mp(i+vec2(1,1),per)),f.x),f.y); }
float fb(vec2 p,float per,int o){ float s=0.,a=.5; for(int i=0;i<8;i++){ if(i>=o)break; s+=a*vn(p,per); p=p*2.+vec2(per>0.?0.:13.7); per*=2.; a*=.5; } return s; }
// x: nearest distance, y: second distance, zw: cell id
vec4 vor(vec2 p,float per){ vec2 i=floor(p),f=fract(p); vec4 r=vec4(9.,9.,0.,0.);
 for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y),c=mp(i+g,per); vec2 o=h22(c); float d=length(g+o-f);
  if(d<r.x){ r.y=r.x; r.x=d; r.zw=c; } else if(d<r.y) r.y=d; } return r; }
