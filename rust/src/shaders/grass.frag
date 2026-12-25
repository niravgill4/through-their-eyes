in vec3 vP,vR,vN; in vec4 vK; in float vS;
void main(){
  float t=vK.y,s=vK.z; vec3 dry=mix(vec3(.60,.43,.19),vec3(.42,.28,.125),fract(s*7.3)), grn=mix(vec3(.10,.19,.028),vec3(.17,.255,.055),fract(s*3.1));
  float k=smoothstep(.38,.62,vK.x+(t-.45)*.5); if(vS>1.5) k=0.;
  vec3 c=mix(grn,dry,k)*(.86+.14*cos(vK.w*44.))*(.86+.28*fract(s*13.));
  if(vS>.5&&vS<1.5) c=mix(vec3(.50,.36,.16),mix(vec3(.52,.36,.20),vec3(.34,.17,.13),fract(s*9.)),step(.62,t));
  vec3 N=normalize(vN); if(dot(N,uEye-vP)<0.) N=-N;
  float uv=mix(.035,.085,k); // foliage and dry grass
  o=shade(vP,vR,N,vec4(c,uv),vec4(c*mix(vec3(.85,1.15,.5),vec3(.62,.56,.42),k),.012),mix(.22,1.,smoothstep(0.,.55,t)),.5);
}
