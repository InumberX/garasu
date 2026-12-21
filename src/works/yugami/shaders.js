// GLSL for YUGAMI. One pass draws a frame: the paper with the poem set on it, the shadows the
// panes of glass cast on it, and the panes themselves, which show the paper through them bent
// by their surfaces.
//
// Space: CSS pixels with y down, the same as the layout and the pointer. uUnit is the poem's
// character size, and every measure of the glass (the flutes, the diamonds, the bevel, how
// high a pane floats) is a multiple of it, so the glass keeps its look on any screen.

export const MAX_PANES = 4

// The kinds of glass, by the number the shader reads.
export const GLASS = { reeded: 0, diamond: 1, frosted: 2, lens: 3 }

export const FULLSCREEN_VERT = /* glsl */ `
void main(){
  gl_Position=vec4(position.xy,0.0,1.0);
}
`

export const FRAG = /* glsl */ `
precision highp float;
#define MAX_PANES ${MAX_PANES}

uniform vec2 uRes;    // the canvas, in device pixels
uniform float uDpr;   // device pixels per CSS pixel
uniform vec2 uSize;   // the canvas, in CSS pixels
uniform float uUnit;  // the character size, in CSS pixels
uniform sampler2D tInk;
uniform sampler2D tInkNext;
uniform float uMix;   // from tInk to tInkNext, when the poem changes
uniform float uFade;
// The panes, topmost first. uPane: centre and half size (a lens: its radius twice).
// uPaneR: the cosine and sine of its turn, its kind, and its height over the paper.
uniform vec4 uPane[MAX_PANES];
uniform vec4 uPaneR[MAX_PANES];
uniform int uCount;

const vec3 PAPER=vec3(0.957,0.949,0.925);
const vec3 INK=vec3(0.10,0.105,0.115);
// Towards the light, across the paper (y down: the top left), and where a shadow falls for
// each pixel of height.
const vec2 TO_LIGHT=vec2(-0.5547,-0.8321);
const vec2 SHADOW=vec2(0.42,0.7);

// Hash without Sine, by David Hoskins (THIRD_PARTY_NOTICES.md).
float hash12(vec2 p){
  vec3 p3=fract(vec3(p.xyx)*0.1031);
  p3+=dot(p3,p3.yzx+33.33);
  return fract((p3.x+p3.y)*p3.z);
}
float vnoise(vec2 p){
  vec2 i=floor(p);
  vec2 f=fract(p);
  f=f*f*(3.0-2.0*f);
  return mix(mix(hash12(i),hash12(i+vec2(1.0,0.0)),f.x),
             mix(hash12(i+vec2(0.0,1.0)),hash12(i+1.0),f.x),f.y);
}

// From the canvas into a pane's own frame, and a vector back out of it.
vec2 toLocal(vec2 p,vec4 pane,vec4 r){
  vec2 d=p-pane.xy;
  return vec2(r.x*d.x+r.y*d.y,-r.y*d.x+r.x*d.y);
}
vec2 toWorld(vec2 v,vec4 r){
  return vec2(r.x*v.x-r.y*v.y,r.y*v.x+r.x*v.y);
}

// Signed distance to a pane's outline: negative inside. Panes are rounded rectangles; a lens
// is a disc.
float paneSd(int kind,vec2 l,vec2 half_){
  if(kind==${GLASS.lens}) return length(l)-half_.x;
  float r=min(uUnit*0.08,min(half_.x,half_.y));
  vec2 q=abs(l)-half_+r;
  return length(max(q,0.0))+min(max(q.x,q.y),0.0)-r;
}

float bevelWidth(){ return max(uUnit*0.09,4.0); }

// The slope of a pane's surface at l, in its own frame: which way it rises and how steeply
// (.xy), and how far the paper seen through it shifts along that slope for each pixel the pane
// floats over it (.zw: a surface rising towards the centre of a lens pulls the paper in, and
// magnifies it). The shift is the slope scaled per kind: a lens is far thicker for its slope
// than a flute.
vec4 surface(int kind,vec2 l,vec2 half_){
  vec2 g=vec2(0.0);
  float gain=1.0;
  if(kind==${GLASS.reeded}){
    // flutes running down the pane, each a half cylinder: steep at its sides, so each one
    // shows a narrow slice of the paper, flipped
    float t=fract(l.x/(uUnit*0.36)+0.5)*2.0-1.0;
    g.x=-clamp(t/sqrt(max(1.0-t*t,0.05)),-2.5,2.5);
    gain=0.55;
  }else if(kind==${GLASS.diamond}){
    // patterned glass pressed with small square pyramids set on the diagonal: each of the four
    // faces shows the paper shifted its own way
    vec2 d=vec2(l.x+l.y,l.y-l.x)*0.70710678;
    vec2 u=fract(d/(uUnit*0.55))-0.5;
    vec2 s=abs(u.x)>abs(u.y)?vec2(-sign(u.x),0.0):vec2(0.0,-sign(u.y));
    s*=0.6*smoothstep(0.0,0.04,max(abs(u.x),abs(u.y)));
    g=vec2(s.x-s.y,s.x+s.y)*0.70710678;
    gain=1.1;
  }else if(kind==${GLASS.frosted}){
    // ground glass: a fine grain, and light scattered in every direction
    vec2 cell=floor(l/max(uUnit*0.025,1.0));
    g=(vec2(hash12(cell),hash12(cell+17.31))-0.5)*0.25;
  }else{
    // a lens: part of a sphere, rising to its centre
    float rc=half_.x*1.5;
    g=-l/sqrt(max(rc*rc-dot(l,l),1.0));
    // a larger lens is thicker, and magnifies more for the same height
    gain=2.6*half_.x/uUnit;
  }
  // every pane's edge is ground to a bevel that falls away outwards
  vec2 e=vec2(0.5,0.0);
  float sd=paneSd(kind,l,half_);
  vec2 out_=normalize(vec2(paneSd(kind,l+e.xy,half_)-paneSd(kind,l-e.xy,half_),
                           paneSd(kind,l+e.yx,half_)-paneSd(kind,l-e.yx,half_))+1e-6);
  float k=1.0-clamp(-sd/bevelWidth(),0.0,1.0);
  vec2 bevel=-out_*k*k*1.2;
  return vec4(g+bevel,g*gain+bevel);
}

// How much light reaches the paper at q: the panes' shadows, which are pale (glass lets most
// light through) but dark along the bevels, with the light a lens or the flutes gather.
float light(vec2 q){
  float shade=1.0;
  for(int i=0;i<MAX_PANES;i++){
    if(i>=uCount) break;
    vec4 pane=uPane[i];
    vec4 r=uPaneR[i];
    int kind=int(r.z+0.5);
    float h=r.w;
    vec2 l=toLocal(q-SHADOW*h,pane,r);
    float sd=paneSd(kind,l,pane.zw);
    float soft=h*0.35+1.0;
    float cover=1.0-smoothstep(-soft,soft,sd);
    float band=exp(-pow((sd+bevelWidth()*0.5)/(bevelWidth()*0.6+soft),2.0));
    float dark=cover*0.05+band*0.13;
    float bright=0.0;
    if(kind==${GLASS.lens}){
      float spot=pane.z*0.12+h*0.4;
      bright=cover*0.08*exp(-dot(l,l)/(spot*spot));
    }else if(kind==${GLASS.reeded}){
      float t=fract(l.x/(uUnit*0.36)+0.5)*2.0-1.0;
      bright=cover*0.07*exp(-t*t*12.0);
    }else if(kind==${GLASS.frosted}){
      dark+=cover*0.03;
    }
    shade*=1.0-dark+bright;
  }
  return shade;
}

float inkAt(vec2 q){
  vec2 uv=vec2(q.x/uSize.x,1.0-q.y/uSize.y);
  return mix(texture2D(tInk,uv).r,texture2D(tInkNext,uv).r,uMix);
}

// The ink at q, seen through scattering glass: an average over a disc of the given radius.
float inkBlurred(vec2 q,float radius){
  if(radius<0.5) return inkAt(q);
  float sum=0.0;
  float turn=hash12(q*uDpr)*6.2832;
  for(int k=0;k<16;k++){
    float a=float(k)*2.39996+turn;
    float d=sqrt((float(k)+0.5)/16.0)*radius;
    sum+=inkAt(q+vec2(cos(a),sin(a))*d);
  }
  return sum/16.0;
}

vec3 paper(vec2 q){
  // long soft fibres and a fine grain
  float fibre=vnoise(q*vec2(0.05,0.012))*0.6+vnoise(q*vec2(0.21,0.06))*0.4;
  float grain=hash12(floor(q*uDpr));
  return PAPER*(1.0-0.022*fibre-0.012*grain);
}

vec3 scene(vec2 q,float radius){
  return mix(paper(q),INK,inkBlurred(q,radius))*light(q);
}

void main(){
  vec2 p=vec2(gl_FragCoord.x,uRes.y-gl_FragCoord.y)/uDpr;
  // Where each colour of the paper is seen from: the panes over p, topmost first, each bending
  // the line of sight on to the next. Red bends a little less than blue.
  vec2 qR=p;
  vec2 qG=p;
  vec2 qB=p;
  float radius=0.0;
  vec3 tint=vec3(1.0);
  vec3 glow=vec3(0.0);
  for(int i=0;i<MAX_PANES;i++){
    if(i>=uCount) break;
    vec4 pane=uPane[i];
    vec4 r=uPaneR[i];
    int kind=int(r.z+0.5);
    float h=r.w;
    vec2 l=toLocal(qG,pane,r);
    float sd=paneSd(kind,l,pane.zw);
    float w=clamp(0.5-sd*uDpr,0.0,1.0);
    if(w<=0.0) continue;
    vec4 s=surface(kind,l,pane.zw);
    vec2 slope=toWorld(s.xy,r);
    vec2 shift=toWorld(s.zw,r)*h*w;
    qR+=shift*0.96;
    qG+=shift;
    qB+=shift*1.05;
    // ground glass scatters the light: the paper blurs, more the higher the pane floats
    if(kind==${GLASS.frosted}) radius+=h*0.5*w;
    // the glass itself: a faint green that deepens where it is seen through its thickness
    // (the bevel), a whitening of the room it reflects, and the faces turned to the light
    float edge=1.0-smoothstep(0.0,bevelWidth(),-sd);
    vec3 body=mix(vec3(0.988,0.996,0.992),vec3(0.86,0.93,0.91),edge);
    if(kind==${GLASS.frosted}) body*=vec3(1.01);
    tint*=mix(vec3(1.0),body,w);
    float facing=-dot(slope,TO_LIGHT)/(1.0+length(slope));
    float lit=0.012+0.05*facing+0.3*pow(clamp(facing-0.45,0.0,1.0),2.0)*edge;
    if(kind==${GLASS.frosted}) lit+=0.05;
    glow+=vec3(clamp(lit,-0.08,0.6))*w;
  }
  vec3 col=vec3(scene(qR,radius).r,scene(qG,radius).g,scene(qB,radius).b);
  col=col*tint+glow;
  col=mix(PAPER,col,uFade);
  gl_FragColor=vec4(clamp(col,0.0,1.0),1.0);
}
`
