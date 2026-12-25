// A flat test board facing the eye, placed in metres and drawn through the game's own camera projection.
out vec2 p; uniform mat4 uP; uniform float uD;
void main(){ p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.)*uD*4.; gl_Position=uP*vec4(p,-uD,1.); }
