// GLSL for MOJIE. Two passes draw a frame:
//
// 1. SOURCE_FRAG draws the moving picture (one of three scenes) at half resolution.
// 2. FRAG divides the canvas into square cells, reads the picture at the centre of each, and
//    sets in it the character whose ink is closest to how dark the picture is there. Near the
//    pointer the characters melt away and the picture itself shows through.
//
// Space: device pixels with y down (gl_FragCoord flipped), so cells start at the top left.

import { MAX_GLYPHS } from './sets.js'

// The trail the pointer leaves: this many points, each fading on its own.
export const MAX_TRAIL = 24

export const FULLSCREEN_VERT = /* glsl */ `
void main(){
  gl_Position=vec4(position.xy,0.0,1.0);
}
`

const COMMON = /* glsl */ `
// Hash without Sine, by David Hoskins (THIRD_PARTY_NOTICES.md).
float hash12(vec2 p){
  vec3 p3=fract(vec3(p.xyx)*0.1031);
  p3+=dot(p3,p3.yzx+33.33);
  return fract((p3.x+p3.y)*p3.z);
}
// How far through a change of scene a point is: the change spreads out from where it was
// clicked, with a little noise per cell so its front is ragged. 0 before it arrives, 1 after.
float sweep(vec2 cell,vec2 origin,float reach,float progress){
  float at=distance(cell,origin)/reach*0.82+hash12(floor(cell))*0.18;
  return smoothstep(at-0.04,at+0.04,progress);
}
`

export const SOURCE_FRAG = /* glsl */ `
precision highp float;
uniform vec2 uRes;       // the target, in pixels
uniform float uTime;
uniform int uScene;
uniform int uNext;       // the scene being changed to, while uProgress runs
uniform float uProgress;
uniform vec2 uOrigin;    // where the change starts, in target pixels (y down)
uniform float uCell;     // the cell size, in target pixels

const vec3 PAPER=vec3(0.957,0.949,0.925);
${COMMON}
float vnoise(vec2 p){
  vec2 i=floor(p);
  vec2 f=fract(p);
  f=f*f*(3.0-2.0*f);
  return mix(mix(hash12(i),hash12(i+vec2(1.0,0.0)),f.x),
             mix(hash12(i+vec2(0.0,1.0)),hash12(i+1.0),f.x),f.y);
}
float fbm(vec2 p){
  float sum=0.0;
  float amp=0.5;
  mat2 turn=mat2(0.8,0.6,-0.6,0.8);
  for(int i=0;i<5;i++){
    sum+=amp*vnoise(p);
    p=turn*p*2.03+17.1;
    amp*=0.5;
  }
  return sum;
}

// 0: suminagashi, ink dropped on water and drawn out by a slow current. The current bends the
// noise through itself twice (domain warping), so the ink folds into thin marbled lines.
vec3 ink(vec2 p,float t){
  vec2 q=vec2(fbm(p+vec2(0.0,t*0.05)),fbm(p+vec2(5.2,1.3)-t*0.04));
  vec2 r=vec2(fbm(p+3.0*q+vec2(1.7,9.2)+t*0.06),fbm(p+3.0*q+vec2(8.3,2.8)-t*0.05));
  float f=fbm(p+3.2*r);
  // the ink lies in thin bands where the folded noise crosses a few levels; between them the
  // water stays clear
  float bands=pow(0.5+0.5*cos(f*22.0),6.0);
  float pool=smoothstep(0.62,0.8,f);
  float d=clamp(bands*smoothstep(0.3,0.55,f)+pool*0.8,0.0,1.0);
  vec3 indigo=vec3(0.13,0.2,0.38);
  vec3 rust=vec3(0.55,0.25,0.16);
  vec3 tint=mix(indigo,rust,smoothstep(0.45,0.8,r.x));
  return mix(PAPER,tint,d);
}

// 1: glass beads rolling over paper. Each bead is a sphere seen from above: dark at the rim,
// where the paper is seen at a glancing angle through more glass, with a bright highlight and
// a shadow and a caustic beside it.
vec3 beads(vec2 p,float t){
  vec3 color=PAPER;
  vec2 toLight=normalize(vec2(-0.6,-0.8));
  for(int i=0;i<7;i++){
    float fi=float(i);
    vec2 c=vec2(0.5+0.38*sin(t*(0.11+0.03*fi)+fi*2.1),0.5+0.36*cos(t*(0.09+0.025*fi)+fi*1.3));
    c.x*=uRes.x/uRes.y;
    float r=0.09+0.05*fract(fi*0.618);
    vec2 d=p-c;
    // the shadow, offset away from the light, with a bright caustic in its middle
    float s=length(d+toLight*r*0.55)/r;
    color*=1.0-0.32*smoothstep(1.05,0.75,s);
    color+=vec3(0.18,0.2,0.16)*smoothstep(0.55,0.0,length(d+toLight*r*0.9)/r);
    float k=length(d)/r;
    if(k<1.0){
      vec3 n=vec3(d/r,sqrt(1.0-k*k));
      float fresnel=pow(1.0-n.z,2.2);
      vec3 hue=mix(vec3(0.24,0.5,0.52),vec3(0.62,0.46,0.22),fract(fi*0.37));
      // the paper through the glass, darkened and tinted towards the rim
      vec3 glass=mix(PAPER*0.98,hue*0.4,smoothstep(0.05,0.9,fresnel));
      // the highlight: the light reflected where the surface faces it
      glass+=smoothstep(0.24,0.0,length(n.xy+toLight*0.45))*0.85;
      color=mix(color,glass,smoothstep(1.0,0.97,k));
    }
  }
  return clamp(color,0.0,1.0);
}

// 2: rain on a pond. Drops fall at random places and times; each sends out a ring that widens
// and fades, and the rings add up where they cross.
vec3 rain(vec2 p,float t){
  float h=0.0;
  for(int i=0;i<10;i++){
    float fi=float(i);
    float period=3.2+fract(fi*0.731)*1.8;
    float phase=t/period+fract(fi*0.417);
    float n=floor(phase);
    float age=fract(phase)*period;
    vec2 c=vec2(hash12(vec2(fi,n)),hash12(vec2(n,fi+7.0)));
    c.x*=uRes.x/uRes.y;
    float d=distance(p,c);
    float front=age*0.16;
    float x=d-front;
    // a short train of waves behind the front
    float ring=exp(-x*x*160.0)*cos(x*55.0);
    h+=ring*exp(-age*0.55);
  }
  vec3 deep=vec3(0.14,0.27,0.34);
  // the crests catch the sky and the troughs show the deep water
  float shade=clamp(0.12+h*0.75,0.0,1.0);
  return mix(PAPER,deep,shade);
}

vec3 scene(int id,vec2 p,float t){
  if(id==0)return ink(p*1.3,t);
  if(id==1)return beads(p,t);
  return rain(p,t);
}

void main(){
  vec2 px=vec2(gl_FragCoord.x,uRes.y-gl_FragCoord.y);
  vec2 p=px/uRes.y;
  vec3 color=scene(uScene,p,uTime);
  if(uProgress>0.0){
    vec2 cell=floor(px/uCell);
    float s=sweep(cell,floor(uOrigin/uCell),length(uRes)/uCell,uProgress);
    if(s>0.0)color=mix(color,scene(uNext,p,uTime),s);
  }
  gl_FragColor=vec4(color,1.0);
}
`

export const FRAG = /* glsl */ `
precision highp float;
#define MAX_GLYPHS ${MAX_GLYPHS}
#define MAX_TRAIL ${MAX_TRAIL}

uniform vec2 uRes;        // the canvas, in device pixels
uniform float uCell;      // the cell size, in device pixels
uniform sampler2D tSource;
// The two character sets: the one shown, and the one a change of scene brings in. Each atlas
// holds its glyphs in one row, lightest first, one cell each; uLevels are their inks.
uniform sampler2D tAtlas;
uniform sampler2D tAtlasNext;
uniform float uLevels[MAX_GLYPHS];
uniform float uLevelsNext[MAX_GLYPHS];
uniform int uCount;
uniform int uCountNext;
uniform float uProgress;
uniform vec2 uOrigin;     // where the change starts, in device pixels (y down)
// The pointer's trail: position (device pixels, y down) and strength, newest first.
uniform vec3 uTrail[MAX_TRAIL];
uniform float uRadius;    // how far the picture shows around the pointer, in device pixels
uniform float uFade;

const vec3 PAPER=vec3(0.957,0.949,0.925);
const vec3 INK=vec3(0.10,0.105,0.115);
${COMMON}
// The step whose ink is closest to the darkness: 0 is blank, 1 the lightest glyph.
int pick(float darkness,float levels[MAX_GLYPHS],int count){
  int best=0;
  float bestDistance=darkness;
  for(int i=0;i<MAX_GLYPHS;i++){
    if(i>=count)break;
    float distance=abs(levels[i]-darkness);
    if(distance<bestDistance){
      best=i+1;
      bestDistance=distance;
    }
  }
  return best;
}
float glyph(sampler2D atlas,int count,int step,vec2 local){
  if(step==0)return 0.0;
  vec2 uv=vec2((float(step-1)+local.x)/float(count),local.y);
  return texture2D(atlas,uv).r;
}
float reveal(vec2 px){
  float sum=0.0;
  for(int i=0;i<MAX_TRAIL;i++){
    vec3 point=uTrail[i];
    if(point.z<=0.0)continue;
    vec2 d=(px-point.xy)/uRadius;
    sum=max(sum,point.z*exp(-dot(d,d)*2.2));
  }
  return sum;
}

void main(){
  vec2 px=vec2(gl_FragCoord.x,uRes.y-gl_FragCoord.y);
  vec2 cell=floor(px/uCell);
  vec2 centre=(cell+0.5)*uCell;
  vec2 local=fract(px/uCell);
  vec3 seen=texture2D(tSource,centre/uRes*vec2(1.0,-1.0)+vec2(0.0,1.0)).rgb;
  vec3 here=texture2D(tSource,px/uRes*vec2(1.0,-1.0)+vec2(0.0,1.0)).rgb;

  // how dark the cell is: the paper is blank, and contrast is raised so that the middle tones
  // spread over more of the characters
  float luma=dot(seen,vec3(0.299,0.587,0.114));
  float darkness=clamp((0.93-luma)/0.78,0.0,1.0);
  darkness=pow(darkness,0.8);
  // a little noise per cell, so a flat tone is set in a mix of neighbouring characters
  if(darkness>0.04)darkness=clamp(darkness+(hash12(cell)-0.5)*0.1,0.0,1.0);

  float ink=glyph(tAtlas,uCount,pick(darkness,uLevels,uCount),local);
  if(uProgress>0.0){
    float s=sweep(cell,floor(uOrigin/uCell),length(uRes)/uCell,uProgress);
    float next=glyph(tAtlasNext,uCountNext,pick(darkness,uLevelsNext,uCountNext),local);
    // each cell flips from one set to the other at once, as the front reaches it
    ink=s>0.5?next:ink;
  }

  // the characters take the colour of the picture under them, deepened so they read as ink
  vec3 inkColor=mix(INK,seen*0.7,0.7);
  vec3 type=mix(PAPER,inkColor,ink*uFade);

  // around the pointer, each cell melts into the picture at its own moment
  float r=reveal(centre);
  float melt=smoothstep(0.0,0.35,r-hash12(cell+3.1)*0.55);
  vec3 color=mix(type,here,melt);
  gl_FragColor=vec4(color,1.0);
}
`
