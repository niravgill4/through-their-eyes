layout(location=0) in vec3 aP; layout(location=1) in vec4 aN; layout(location=2) in vec2 aT; layout(location=3) in vec4 aC; layout(location=4) in uvec4 aM;
uniform mat4 uVP; uniform mat4 uM[GROUPS]; uniform mat4 uRest[7]; uniform float uMark[7];
out vec3 vP,vR,vN,vC; out vec2 vT; out vec4 vK; flat out vec2 vF;
void main(){
  int g=int(aM.w); float flex=float(aM.z)/255.; vec3 p=aP; mat4 m=uM[g];
  // A plant's matrix is the identity plus a bend. The bend grows from the ground up.
  vec3 w=(g>=1&&g<8)?aP+m[3].xyz*flex:(m*vec4(aP,1.)).xyz;
  vR=g>=8&&g<15?(uRest[g-8]*vec4(aP,1.)).xyz:g<8?aP:w; vP=w;
#ifdef SHADOW
  w=vR;
#endif
  vN=mat3(m)*aN.xyz; vT=aT; vC=2.*aC.rgb*aC.rgb; vK=vec4(aC.a,float(aM.x)/255.,float(aM.y)/255.,0.);
  vF=vec2(floor(aN.w*127.+.5),g>=8&&g<15?uMark[g-8]:-1.);
  gl_Position=uVP*vec4(w,1.);
}
