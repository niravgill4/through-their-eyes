uniform float uTime;
vec2 windAt(vec2 p){
  float t=uTime, a=dot(p,WIND.xy);
  float gust=0.55+0.45*sin(a*0.55-t*0.9+sin(p.y*0.4+t*0.23)*1.3);
  float flut=sin(a*3.1-t*2.7+p.x*1.7)*0.35+sin(p.y*5.3+t*3.9+p.x*2.1)*0.15;
  return (WIND.xy*(gust+flut)+vec2(-WIND.y,WIND.x)*flut*0.6)*WIND.z;
}
