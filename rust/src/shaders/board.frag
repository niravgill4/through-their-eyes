// A sine grating of period uG.x metres, contrast uG.y, mean 0.5, with upright bars or level ones (uG.z=1). Or uG.w color samples side by side across uW metres.
in vec2 p; layout(location=0) out vec4 o; uniform vec4 uG; uniform float uW; uniform vec4 uC[8];
void main(){
  if(uG.w<.5){ o=vec4(.5+.5*uG.y*cos(6.2831853*(uG.z>.5?p.y:p.x)/uG.x)); return; }
  o=uC[clamp(int((p.x/uW+.5)*uG.w),0,int(uG.w)-1)];
}
