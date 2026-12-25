layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec4 aG;
uniform mat4 uVP; out vec3 vP,vN; out vec4 vG;
void main(){ vP=aP; vN=aN; vG=aG; gl_Position=uVP*vec4(aP,1.); }
