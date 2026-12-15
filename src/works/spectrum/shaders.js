// GLSL for SPECTRUM. The rays themselves are traced in optics.js; these draw them, add the
// passes up, and lay the light on the desk. Everything is procedural: no textures, no models.
//
// Units: the screen is 1 tall, x grows to the right and y upward, and the origin is the middle
// of the screen. uView is the visible rectangle: its lower left corner, then its size.

export const FULLSCREEN_VERT = /* glsl */ `
varying vec2 vUv;
void main(){
  vUv=position.xy*0.5+0.5;
  gl_Position=vec4(position.xy,0.0,1.0);
}
`

const TO_CLIP = /* glsl */ `
uniform vec4 uView;
vec4 toClip(vec2 p){
  return vec4((p-uView.xy)/uView.zw*2.0-1.0,0.0,1.0);
}
`

// One stretch of one ray: a thin quad. position.z runs from -1 to 1 across it.
export const LINE_VERT = /* glsl */ `
${TO_CLIP}
attribute vec3 aColor;
varying float vAcross;
varying vec3 vColor;
void main(){
  vAcross=position.z;
  vColor=aColor;
  gl_Position=toClip(position.xy);
}
`

// A soft profile across the line whose mean is 1, so a line carries the same light whatever
// its width.
export const LINE_FRAG = /* glsl */ `
varying float vAcross;
varying vec3 vColor;
void main(){
  gl_FragColor=vec4(vColor*1.5*(1.0-vAcross*vAcross),1.0);
}
`

// The running mean of the passes, weighted by their rays: the new pass is given the weight
// uAlpha (its rays / all the rays so far), so the image is the average over every ray.
export const BLEND_FRAG = /* glsl */ `
uniform sampler2D tPrev;
uniform sampler2D tPass;
uniform float uAlpha;
varying vec2 vUv;
void main(){
  gl_FragColor=vec4(mix(texture2D(tPrev,vUv).rgb,texture2D(tPass,vUv).rgb,uAlpha),1.0);
}
`

// A quarter-size copy for the glow: four bilinear taps cover a 4 × 4 block.
export const DOWN_FRAG = /* glsl */ `
uniform sampler2D tSrc;
uniform vec2 uTexel;
varying vec2 vUv;
void main(){
  vec3 c=texture2D(tSrc,vUv+uTexel*vec2(-1.0,-1.0)).rgb;
  c+=texture2D(tSrc,vUv+uTexel*vec2(1.0,-1.0)).rgb;
  c+=texture2D(tSrc,vUv+uTexel*vec2(-1.0,1.0)).rgb;
  c+=texture2D(tSrc,vUv+uTexel*vec2(1.0,1.0)).rgb;
  gl_FragColor=vec4(c*0.25,1.0);
}
`

// A Gaussian blur along uDir (a step of one or more texels, across or down).
export const BLUR_FRAG = /* glsl */ `
uniform sampler2D tSrc;
uniform vec2 uDir;
varying vec2 vUv;
void main(){
  vec3 c=texture2D(tSrc,vUv).rgb*0.2270;
  c+=(texture2D(tSrc,vUv+uDir*1.3846).rgb+texture2D(tSrc,vUv-uDir*1.3846).rgb)*0.3162;
  c+=(texture2D(tSrc,vUv+uDir*3.2308).rgb+texture2D(tSrc,vUv-uDir*3.2308).rgb)*0.0703;
  gl_FragColor=vec4(c,1.0);
}
`

// An integer hash, for the grain of the desk and the dither.
const HASH = /* glsl */ `
float hash(vec2 p){
  uvec2 q=uvec2(ivec2(floor(p))+ivec2(32768));
  uint h=q.x*1664525u+q.y*1013904223u;
  h^=h>>16;
  h*=2246822519u;
  h^=h>>13;
  h*=3266489917u;
  h^=h>>16;
  return float(h)/4294967295.0;
}
float vnoise(vec2 p){
  vec2 i=floor(p);
  vec2 f=fract(p);
  f=f*f*(3.0-2.0*f);
  return mix(mix(hash(i),hash(i+vec2(1.0,0.0)),f.x),mix(hash(i+vec2(0.0,1.0)),hash(i+vec2(1.0,1.0)),f.x),f.y);
}
`

// The desk, and the light on it. The light is in linear units; the desk is lit a little by
// the glow around the beams, as dust and the grain of the surface would scatter it.
export const DISPLAY_FRAG = /* glsl */ `
${HASH}
uniform sampler2D tAccum;
uniform sampler2D tGlow;
uniform vec4 uView;
uniform float uFade;
uniform float uSeed;
varying vec2 vUv;
void main(){
  vec2 p=uView.xy+vUv*uView.zw;
  vec3 light=texture2D(tAccum,vUv).rgb;
  vec3 glow=texture2D(tGlow,vUv).rgb;

  // a dark, matte desk: a slow mottle and a fine grain, darker toward the corners
  float mottle=vnoise(p*7.0+uSeed)*0.6+vnoise(p*23.0-uSeed)*0.4;
  float grain=hash(gl_FragCoord.xy+uSeed*97.0);
  vec2 q=(vUv-0.5)*vec2(uView.z/uView.w,1.0);
  float vignette=1.0-0.55*smoothstep(0.25,1.1,length(q));
  vec3 desk=vec3(0.0032,0.0036,0.0044)*(0.8+0.4*mottle+0.12*grain)*vignette;

  vec3 lit=light+glow*0.4;
  // the beam is brightest where it skims the grain of the desk
  lit*=0.85+0.3*mottle;
  vec3 c=desk+lit*uFade;
  c=1.0-exp(-c*1.6);
  c=pow(c,vec3(1.0/1.8));
  c+=(hash(gl_FragCoord.xy*1.37+uSeed)-0.5)/255.0;
  gl_FragColor=vec4(c,1.0);
}
`

// The outlines of the glass, the lamp and the handles: flat triangles with a colour each.
export const SHAPE_VERT = /* glsl */ `
${TO_CLIP}
attribute vec4 aColor;
varying vec4 vColor;
void main(){
  vColor=aColor;
  gl_Position=toClip(position.xy);
}
`

export const SHAPE_FRAG = /* glsl */ `
varying vec4 vColor;
void main(){
  gl_FragColor=vColor;
}
`
