// Half size: one bilinear tap between four texels is their exact mean. Scene sizes are multiples of 32.
in vec2 v; layout(location=0) out vec4 o; uniform sampler2D tS;
void main(){ o=texture(tS,v); }
