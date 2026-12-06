// GLSL for SHOAL. Everything is procedural: no textures, no models.
// The hash functions are from Hash without Sine (MIT); see THIRD_PARTY_NOTICES.md.
//
// Units: the screen is 1 tall, x grows to the right and y upward, and the origin is the middle
// of the screen. The water surface sits at z = 0 and the sand below it at z = -depth(p).

export const FULLSCREEN_VERT = /* glsl */ `
varying vec2 vUv;
void main(){
  vUv=position.xy*0.5+0.5;
  gl_Position=vec4(position.xy,0.0,1.0);
}
`

// Hash without Sine — David Hoskins (MIT)
const HASH = /* glsl */ `
float hash12(vec2 p){
  vec3 q=fract(vec3(p.xyx)*vec3(0.1031,0.1030,0.0973));
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
vec2 hash22(vec2 p){
  vec3 q=fract(vec3(p.xyx)*vec3(0.1031,0.1030,0.0973));
  q+=dot(q,q.yzx+33.33);
  return fract((q.xx+q.yz)*q.zy);
}
float vnoise(vec2 p){
  vec2 i=floor(p);
  vec2 f=fract(p);
  f=f*f*(3.0-2.0*f);
  return mix(mix(hash12(i),hash12(i+vec2(1.0,0.0)),f.x),mix(hash12(i+vec2(0.0,1.0)),hash12(i+vec2(1.0,1.0)),f.x),f.y);
}
float fbm(vec2 p){
  float a=0.5;
  float s=0.0;
  for(int i=0;i<4;i++){s+=a*vnoise(p);p=p*2.03+17.1;a*=0.5;}
  return s;
}
`

// The surface and the bed, shared by the caustics and the display.
//
// The surface is the sum of WAVE_COUNT travelling waves that the wind raises (each a
// wavenumber vector, a frequency from the dispersion of water waves, an amplitude and a phase),
// plus the ripples the visitor makes, which come from the simulation as a slope texture.
// The bed is a shoal: shallow toward one corner, deeper toward the other.
const WATER = /* glsl */ `
uniform vec4 uWaves[WAVE_COUNT];
uniform float uPhases[WAVE_COUNT];
uniform float uTime;
uniform sampler2D tRipple;
uniform vec4 uDomain;
uniform float uBedSeed;

// the slope of the wind's waves at p: (dh/dx, dh/dy)
vec2 windSlope(vec2 p){
  vec2 g=vec2(0.0);
  for(int i=0;i<WAVE_COUNT;i++){
    vec4 w=uWaves[i];
    g+=w.w*cos(dot(w.xy,p)-w.z*uTime+uPhases[i])*w.xy;
  }
  return g;
}

// the slope of the ripples at p; the simulation covers uDomain (its corner, then its size)
vec2 rippleSlope(vec2 p){
  return texture2D(tRipple,(p-uDomain.xy)/uDomain.zw).rg;
}

vec2 surfaceSlope(vec2 p){
  return windSlope(p)+rippleSlope(p);
}

float depthAt(vec2 p){
  float t=dot(p,normalize(vec2(1.0,-0.7)));
  return 0.42+0.34*smoothstep(-0.8,0.7,t)+0.1*(fbm(p*1.6+uBedSeed)-0.5);
}
`

// One step of the ripples: the wave equation on a grid. Each texel holds the height (r) and
// its velocity (g). Near the edge of the grid the ripples are damped away, so they do not
// bounce back from a wall that is not there.
export const SIM_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D tState;
uniform vec2 uTexel;
uniform vec2 uCells;
uniform vec4 uSeg;
uniform float uPush;
uniform float uRadius;
uniform vec4 uDrop;
uniform float uReset;
varying vec2 vUv;

float bump(vec2 cell,vec2 a,vec2 b,float radius){
  vec2 pa=cell-a;
  vec2 ba=b-a;
  float along=clamp(dot(pa,ba)/max(dot(ba,ba),1e-4),0.0,1.0);
  float d=length(pa-ba*along)/radius;
  return exp(-d*d*2.0);
}

void main(){
  vec4 c=texture2D(tState,vUv);
  float e=texture2D(tState,vUv+vec2(uTexel.x,0.0)).r;
  float w=texture2D(tState,vUv-vec2(uTexel.x,0.0)).r;
  float n=texture2D(tState,vUv+vec2(0.0,uTexel.y)).r;
  float s=texture2D(tState,vUv-vec2(0.0,uTexel.y)).r;
  float h=c.r;
  float v=c.g;
  v+=((e+w+n+s)*0.25-h)*1.7;
  vec2 edge=min(vUv,1.0-vUv)/uTexel;
  v*=mix(0.9,0.9965,smoothstep(2.0,28.0,min(edge.x,edge.y)));
  h+=v;
  h*=0.9995;

  vec2 cell=vUv*uCells;
  // the pointer presses the surface down along its stroke, and a drop where it lands
  h-=uPush*bump(cell,uSeg.xy,uSeg.zw,uRadius);
  h-=uDrop.w*bump(cell,uDrop.xy,uDrop.xy,uDrop.z);
  gl_FragColor=uReset>0.5?vec4(0.0):vec4(h,v,0.0,1.0);
}
`

// The state is read with nearest filtering (a float texture cannot always be filtered), so
// this pass turns the heights into slopes in a half-float texture that filters.
export const SLOPE_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D tState;
uniform vec2 uTexel;
uniform float uScale;
varying vec2 vUv;
void main(){
  float e=texture2D(tState,vUv+vec2(uTexel.x,0.0)).r;
  float w=texture2D(tState,vUv-vec2(uTexel.x,0.0)).r;
  float n=texture2D(tState,vUv+vec2(0.0,uTexel.y)).r;
  float s=texture2D(tState,vUv-vec2(0.0,uTexel.y)).r;
  gl_FragColor=vec4(vec2(e-w,n-s)*uScale,0.0,1.0);
}
`

// Caustics, after Evan Wallace's WebGL Water: a fine grid laid over the surface, each vertex
// moved to where the sunlight refracted at that point of the surface reaches the bed. Where
// the triangles shrink, the light they carry is concentrated; where they grow it is spread
// thin. Drawn once per colour, each with its own index of refraction, and added up.
export const CAUSTIC_VERT = /* glsl */ `
precision highp float;
${HASH}
${WATER}
uniform vec3 uLight;
uniform float uIor;
uniform vec4 uView;
varying vec2 vFlat;
varying vec2 vBent;
void main(){
  vec2 p=uDomain.xy+position.xy*uDomain.zw;
  vec2 g=surfaceSlope(p);
  vec3 nrm=normalize(vec3(-g,1.0));
  float d=depthAt(p);
  vec3 r=refract(uLight,nrm,1.0/uIor);
  vec3 r0=refract(uLight,vec3(0.0,0.0,1.0),1.0/uIor);
  vBent=p+r.xy*(d/-r.z);
  vFlat=p+r0.xy*(d/-r0.z);
  gl_Position=vec4((vBent-uView.xy)/uView.zw*2.0-1.0,0.0,1.0);
}
`

export const CAUSTIC_FRAG = /* glsl */ `
precision highp float;
uniform vec3 uChannel;
varying vec2 vFlat;
varying vec2 vBent;
void main(){
  vec2 fx=dFdx(vFlat);
  vec2 fy=dFdy(vFlat);
  vec2 bx=dFdx(vBent);
  vec2 by=dFdy(vBent);
  float before=abs(fx.x*fy.y-fx.y*fy.x);
  float after=max(abs(bx.x*by.y-bx.y*by.x),1e-12);
  gl_FragColor=vec4(uChannel*min(before/after,40.0),1.0);
}
`

// The shoal seen from above: the sand through the moving water, lit by the caustics.
export const DISPLAY_FRAG = /* glsl */ `
precision highp float;
${HASH}
${WATER}
uniform sampler2D tCaustic;
uniform vec4 uView;
uniform vec2 uRes;
uniform vec3 uLight;
uniform float uFade;
varying vec2 vUv;

// the sand: pale, grainy, combed into low ripples by the current
vec3 sand(vec2 q,out vec2 slope){
  vec2 dir=normalize(vec2(0.8,0.6));
  float warp=fbm(q*2.2+uBedSeed*3.0)*5.0;
  float phase=dot(q,dir)*46.0+warp;
  float crest=sin(phase+0.6*sin(phase));
  slope=dir*cos(phase)*0.05*(0.5+fbm(q*1.3+7.0));
  // a grain at the scale of the screen's pixels: any finer and it would shimmer as the view
  // through the waves moves over it
  float grain=vnoise(q*uRes.y*0.5)*0.6+vnoise(q*uRes.y*0.2)*0.4;
  float patch_=fbm(q*3.0+uBedSeed);
  vec3 col=mix(vec3(0.90,0.88,0.83),vec3(0.97,0.96,0.92),patch_);
  col*=0.93+0.09*grain+0.02*crest;
  // here and there a darker grain
  vec2 cellId=floor(q*260.0);
  vec2 h=hash22(cellId);
  float speck=step(0.985,h.x)*smoothstep(0.35,0.1,length(fract(q*260.0)-0.5-(h-0.5)*0.4));
  col*=1.0-speck*0.12;
  return col;
}

void main(){
  vec2 p=uView.xy+vUv*uView.zw;
  vec2 g=surfaceSlope(p);
  vec3 nrm=normalize(vec3(-g,1.0));
  float d=depthAt(p);

  // looking straight down through the surface: the bed shows where the view is bent to
  vec3 r=refract(vec3(0.0,0.0,-1.0),nrm,1.0/1.333);
  vec2 q=p+r.xy*(d/-r.z);
  vec2 bedSlope;
  vec3 albedo=sand(q,bedSlope);
  vec3 bed=normalize(vec3(-bedSlope,1.0));

  vec3 caustic=texture2D(tCaustic,(q-uView.xy)/uView.zw).rgb;
  float facing=clamp(dot(bed,-uLight),0.0,1.0)/clamp(-uLight.z,0.1,1.0);
  vec3 light=vec3(0.40,0.45,0.48)+vec3(1.0,0.97,0.9)*0.8*caustic*facing;

  // the water takes the red out of the light on the way down and back up
  float path=d*(1.0/-r.z+1.0/-uLight.z);
  vec3 col=albedo*light*exp(-path*vec3(0.42,0.09,0.07));

  // a soft shoulder, so the brightest caustics turn white instead of clipping
  col=1.0-exp(-col*2.1);

  // the surface: a faint sky, and the sun where a wave turns it toward the eye
  float cosine=nrm.z;
  float fresnel=0.02+0.98*pow(1.0-cosine,5.0);
  vec3 reflected=reflect(vec3(0.0,0.0,-1.0),nrm);
  col=mix(col,vec3(0.9,0.95,0.99),fresnel);
  float glint=pow(max(dot(reflected,-uLight),0.0),6000.0);
  col+=vec3(1.0,0.98,0.92)*glint*0.9;

  // a little fall-off toward the corners, and dither so the pale water does not band
  vec2 v=vUv-0.5;
  col*=1.0-0.16*dot(v,v);
  vec2 px=vUv*uRes;
  col+=(hash12(px+fract(uTime)*91.0)+hash12(px+fract(uTime)*37.0+11.0)-1.0)/255.0;
  gl_FragColor=vec4(col*uFade+(1.0-uFade)*vec3(0.97),1.0);
}
`
