// Test pattern: a sine grating of uCpd cycles per degree at the picture centre, contrast 1, mean 0.5.
in vec2 v; layout(location=0) out vec4 o; uniform vec4 uG; // cpd, focal, width, 0
void main(){ float deg=degrees(atan((v.x-.5)*uG.z/uG.y)); o=vec4(.5+.5*cos(6.2831853*uG.x*deg)); }
