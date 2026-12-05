// GLSL for RIME. Everything is procedural: no textures, no models.
// The hash functions are from Hash without Sine (MIT); see THIRD_PARTY_NOTICES.md.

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

// The crystal axis: the direction the branches grow along, as an angle. It turns slowly across
// the pane, so the ferns curve as real window frost does. It only changes when the pane starts
// again, so it is drawn once into a small texture that the growth and the display both read.
export const AXIS_FRAG = /* glsl */ `
precision highp float;
uniform float uAspect;
uniform float uSeed;
varying vec2 vUv;
${HASH}
void main(){
  gl_FragColor=vec4(6.2832*fbm(vUv*vec2(uAspect,1.0)*1.3+uSeed*7.31),0.0,0.0,1.0);
}
`

// One step of the crystal growth. The state is one texel per cell:
//   r  phase      0 = bare glass, 1 = ice
//   g  temperature, where 1 is the melting point and 0 is the cold pane
//   b  relief     how thick the ice was laid down; what the display shades
//   a  wetness    the water left where ice has just melted
//
// The phase and the temperature follow Kobayashi's phase-field model of dendritic
// solidification (Physica D 63, 1993): the interface advances where the liquid is colder than
// the melting point, releases latent heat as it does, and that heat slows the ice next to it.
// The interface energy depends on its direction (six-fold), which is what makes a flat front
// break into branches.
export const SIM_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D tState;
uniform sampler2D tAxis;
uniform vec2 uTexel;
uniform vec2 uCells;
uniform float uStep;
uniform float uSeed;
uniform float uReset;
uniform vec3 uSeeds[SEED_COUNT];
uniform vec4 uHeatSeg;
uniform float uHeat;
uniform float uHeatRadius;
uniform float uThaw;
varying vec2 vUv;
${HASH}

const float DX=0.03;
const float DT=0.0001;
const float TAU=0.0003;
const float EPS=0.01;
const float ANISO=0.045;
const float FOLD=6.0;
const float ALPHA=0.9;
const float GAMMA=10.0;
const float LATENT=2.1;
const float COOLING=1.2;
const float HOT=2.2;

// eps and eps*eps' for an interface whose normal is along g
vec2 energy(vec2 g,float theta0){
  float th=atan(g.y,g.x+1e-12)-theta0;
  float e=EPS*(1.0+ANISO*cos(FOLD*th));
  float d=-EPS*ANISO*FOLD*sin(FOLD*th);
  return vec2(e,e*d);
}

void main(){
  vec2 t=uTexel;
  vec4 c=texture2D(tState,vUv);
  vec4 e=texture2D(tState,vUv+vec2(t.x,0.0));
  vec4 w=texture2D(tState,vUv-vec2(t.x,0.0));
  vec4 n=texture2D(tState,vUv+vec2(0.0,t.y));
  vec4 s=texture2D(tState,vUv-vec2(0.0,t.y));
  float ee=texture2D(tState,vUv+vec2(2.0*t.x,0.0)).r;
  float ww=texture2D(tState,vUv-vec2(2.0*t.x,0.0)).r;
  float nn=texture2D(tState,vUv+vec2(0.0,2.0*t.y)).r;
  float ss=texture2D(tState,vUv-vec2(0.0,2.0*t.y)).r;
  vec4 ne=texture2D(tState,vUv+t);
  vec4 nw=texture2D(tState,vUv+vec2(-t.x,t.y));
  vec4 se=texture2D(tState,vUv+vec2(t.x,-t.y));
  vec4 sw=texture2D(tState,vUv-t);

  float phi=c.r;
  float temp=c.g;
  float h=0.5/DX;

  // The interface terms. Deep inside the ice or out on bare glass every neighbour is the
  // same and they are all zero, so most of the pane skips them.
  float lo=min(min(min(e.r,w.r),min(n.r,s.r)),min(min(ne.r,nw.r),min(se.r,sw.r)));
  float hi=max(max(max(e.r,w.r),max(n.r,s.r)),max(max(ne.r,nw.r),max(se.r,sw.r)));
  lo=min(min(lo,phi),min(min(ee,ww),min(nn,ss)));
  hi=max(max(hi,phi),max(max(ee,ww),max(nn,ss)));
  float div=0.0;
  float cross=0.0;
  // read outside the branch: a texture read inside one can make a compiler run both sides
  float theta0=texture2D(tAxis,vUv).r;
  if(hi-lo>1e-5){
    vec2 gc=vec2(e.r-w.r,n.r-s.r)*h;
    vec2 ge=vec2(ee-phi,ne.r-se.r)*h;
    vec2 gw=vec2(phi-ww,nw.r-sw.r)*h;
    vec2 gn=vec2(ne.r-nw.r,nn-phi)*h;
    vec2 gs=vec2(se.r-sw.r,phi-ss)*h;
    vec2 kc=energy(gc,theta0);
    vec2 ke=energy(ge,theta0);
    vec2 kw=energy(gw,theta0);
    vec2 kn=energy(gn,theta0);
    vec2 ks=energy(gs,theta0);
    float c2=kc.x*kc.x;
    div=(
      0.5*(ke.x*ke.x+c2)*(e.r-phi)-0.5*(c2+kw.x*kw.x)*(phi-w.r)+
      0.5*(kn.x*kn.x+c2)*(n.r-phi)-0.5*(c2+ks.x*ks.x)*(phi-s.r)
    )/(DX*DX);
    cross=(-(ke.y*ge.y-kw.y*gw.y)+(kn.y*gn.x-ks.y*gs.x))*h;
  }

  float m=ALPHA/3.14159265*atan(GAMMA*(1.0-temp));
  float jitter=0.05*(hash12(gl_FragCoord.xy+uStep*vec2(17.0,31.0))-0.5);
  float react=phi*(1.0-phi)*(phi-0.5+m+jitter);
  float dphi=DT/TAU*(div+cross+react);
  // anything hotter than the melting point melts through, not only at its edge
  dphi-=DT*4000.0*max(temp-1.05,0.0)*phi;
  float next=clamp(phi+dphi,0.0,1.0);
  dphi=next-phi;

  float lap=(4.0*(e.g+w.g+n.g+s.g)+ne.g+nw.g+se.g+sw.g-20.0*temp)/(6.0*DX*DX);
  float nextTemp=temp+DT*(lap-COOLING*temp)+LATENT*dphi*(dphi>0.0?1.0:0.35);

  // warmth: the pointer's stroke since the last frame, and the thaw that sweeps the pane
  vec2 cell=vUv*uCells;
  vec2 pa=cell-uHeatSeg.xy;
  vec2 ba=uHeatSeg.zw-uHeatSeg.xy;
  float along=clamp(dot(pa,ba)/max(dot(ba,ba),1e-4),0.0,1.0);
  float dist=length(pa-ba*along)/uHeatRadius;
  float warm=uHeat*exp(-dist*dist*2.2);
  // the thaw spreads out from where the sun stands, low on the right
  if(uThaw>0.0){
    vec2 fromSun=(vUv-0.5)*vec2(uCells.x/uCells.y,1.0)-vec2(0.36,-0.12);
    float reach=length(fromSun)/length(vec2(0.5*uCells.x/uCells.y+0.36,0.62))+0.22*(fbm(vUv*5.0+uSeed)-0.5);
    warm=max(warm,smoothstep(uThaw*1.3,uThaw*1.3-0.15,reach));
  }
  nextTemp+=(HOT-nextTemp)*min(warm*0.5,1.0);

  // ice laid down in colder water is thicker: the spine of each branch stands above the
  // ice that later fills in beside it
  float cold=clamp(1.0-temp,0.0,1.0);
  float relief=c.b+max(dphi,0.0)*(0.14+7.0*cold*cold);
  if(dphi<0.0)relief*=next/max(phi,1e-4);
  // wet where ice has melted, and where the glass itself has been warmed
  float wet=c.a*(1.0-DT*1.6)+max(-dphi,0.0)*1.5+DT*600.0*max(nextTemp-1.05,0.0);
  wet=min(wet,1.0)*(1.0-0.02*next);

  vec4 state=vec4(next,nextTemp,relief,wet);

  if(uReset>0.5){
    state=vec4(0.0);
    for(int i=0;i<SEED_COUNT;i++){
      float d=length(cell-uSeeds[i].xy);
      float dot_=smoothstep(uSeeds[i].z,uSeeds[i].z-2.0,d);
      state.r=max(state.r,dot_);
      state.b=max(state.b,dot_*0.9);
    }
  }
  gl_FragColor=state;
}
`

// The state is read with nearest filtering (a float texture cannot always be filtered), so
// this pass makes the texture the display reads: coverage, relief and the relief's slope,
// each smoothed over the neighbouring cells, in a half-float texture that filters.
export const RELIEF_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D tState;
uniform vec2 uTexel;
varying vec2 vUv;
vec3 tap(vec2 o){
  vec4 s=texture2D(tState,vUv+o*uTexel);
  return vec3(s.r,s.b,s.a);
}
vec3 smoothTap(vec2 o){
  return 0.25*tap(o)+0.125*(tap(o+vec2(1.0,0.0))+tap(o-vec2(1.0,0.0))+tap(o+vec2(0.0,1.0))+tap(o-vec2(0.0,1.0)))
    +0.0625*(tap(o+vec2(1.0,1.0))+tap(o+vec2(-1.0,1.0))+tap(o+vec2(1.0,-1.0))+tap(o-vec2(1.0,1.0)));
}
void main(){
  vec3 c=smoothTap(vec2(0.0));
  float hx=smoothTap(vec2(1.0,0.0)).y-smoothTap(vec2(-1.0,0.0)).y;
  float hy=smoothTap(vec2(0.0,1.0)).y-smoothTap(vec2(0.0,-1.0)).y;
  gl_FragColor=vec4(c.x,c.y,hx,hy);
}
`

// The same smoothing for the wetness, which the display reads from a second texture.
export const WET_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D tState;
uniform vec2 uTexel;
varying vec2 vUv;
void main(){
  float w=0.0;
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
    w+=texture2D(tState,vUv+vec2(float(x),float(y))*uTexel).a;
  }
  gl_FragColor=vec4(w/9.0,0.0,0.0,1.0);
}
`

// A wide blur of the ice's coverage, made in two passes at an eighth of the grid: how much
// ice is near each point, which is where the thin frost settles.
export const HALO_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D tMap;
uniform vec2 uStep;
varying vec2 vUv;
void main(){
  float sum=0.0;
  float total=0.0;
  for(int y=-2;y<=2;y++)for(int x=-2;x<=2;x++){
    float w=exp(-float(x*x+y*y)*0.35);
    sum+=w*texture2D(tMap,vUv+vec2(float(x),float(y))*uStep).r;
    total+=w;
  }
  gl_FragColor=vec4(sum/total,0.0,0.0,1.0);
}
`

// The window: a winter morning out of focus behind the pane, and the frost on it.
export const DISPLAY_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D tRelief;
uniform sampler2D tWet;
uniform sampler2D tHalo;
uniform float uAge;
uniform vec2 uRes;
uniform vec2 uCells;
uniform float uTime;
uniform float uFade;
uniform vec2 uParallax;
uniform sampler2D tAxis;
uniform vec3 uSeeds[SEED_COUNT];
varying vec2 vUv;
${HASH}

const vec2 SUN=vec2(0.36,-0.12);

// The view through the glass, for a point p (y up, 1 unit = the pane's height) and a blur
// from 0 (as sharp as it gets: the camera is focused on the pane) to 1.
vec3 outside(vec2 p,float blur){
  float y=p.y;
  vec3 sky=mix(vec3(0.98,0.80,0.66),vec3(0.97,0.90,0.84),smoothstep(-0.2,0.08,y));
  sky=mix(sky,vec3(0.70,0.80,0.91),smoothstep(0.0,0.55,y));
  vec2 d=p-SUN;
  float r=length(d);
  sky+=vec3(1.0,0.70,0.42)*0.30*exp(-r*r*7.0);
  sky+=vec3(1.0,0.90,0.72)*0.55*smoothstep(0.06+blur*0.2,0.02,r)/(1.0+blur*1.5);

  float soft=0.03+blur*0.12;
  // the far hills, pale with distance
  float far=-0.12+0.09*fbm(vec2(p.x*1.7+3.0,0.0));
  vec3 col=mix(sky,mix(vec3(0.63,0.70,0.81),vec3(0.95,0.78,0.68),exp(-r*r*7.0)),smoothstep(soft,-soft,y-far)*0.85);
  // the wood in front of them
  float near=-0.27+0.07*fbm(vec2(p.x*2.6,5.0));
  col=mix(col,mix(vec3(0.38,0.45,0.58),vec3(0.66,0.55,0.55),exp(-r*r*5.0)),smoothstep(soft,-soft,y-near)*0.9);
  // snow
  float ground=-0.37+0.025*fbm(vec2(p.x*1.1,9.0));
  vec3 snow=mix(vec3(0.82,0.87,0.95),vec3(0.99,0.92,0.86),exp(-d.x*d.x*3.0));
  snow=mix(snow,vec3(0.72,0.80,0.92),smoothstep(-0.36,-0.62,y));
  col=mix(col,snow,smoothstep(soft,-soft,y-ground));
  // a few lit windows at the foot of the wood, out of focus
  for(int i=0;i<5;i++){
    vec2 h=hash22(vec2(float(i),4.0));
    vec2 c=vec2((h.x-0.5)*2.6,-0.335+0.03*h.y);
    float size=0.012+0.012*h.y+blur*0.05;
    col+=vec3(1.0,0.74,0.42)*0.5*smoothstep(size,size*0.6,length(p-c))/(1.0+blur*5.0);
  }
  return col;
}

void main(){
  float aspect=uRes.x/uRes.y;
  vec2 p=(vUv-0.5)*vec2(aspect,1.0);
  // keep the horizon and the sun in view on a tall screen
  float fit=min(1.0,aspect/0.9);
  vec4 relief=texture2D(tRelief,vUv);
  vec2 px=vUv*uRes;
  vec2 cell=vUv*uCells;

  // The ice is not smooth: it is made of fine needles that lie along the crystal's three axes
  // (the same axes the simulation grows its branches along). On the flank of a branch the
  // needles follow the branch; where the surface is level all three show.
  float theta0=texture2D(tAxis,vUv).r;
  float steep=length(relief.zw);
  vec2 along=steep>1e-5?vec2(-relief.w,relief.z)/steep:vec2(0.0);
  float sure=smoothstep(0.01,0.08,steep);
  float fibre=0.0;
  vec2 bend=vec2(0.0);
  float total=0.0;
  for(int k=0;k<3;k++){
    float a=theta0+float(k)*1.0472;
    vec2 d=vec2(cos(a),sin(a));
    vec2 n=vec2(-d.y,d.x);
    float w=mix(1.0,3.0*pow(abs(dot(along,d)),6.0),sure)+0.02;
    vec2 q=vec2(dot(cell,d)*0.05,dot(cell,n)*0.6)+float(k)*31.7;
    float v=vnoise(q)*0.65+vnoise(q*vec2(2.1,2.3)+5.0)*0.35;
    fibre+=w*v;
    bend+=w*(v-0.5)*n;
    total+=w;
  }
  fibre/=total;
  bend/=total;

  // the needles also fray the edge of the ice
  float edge=relief.x*(1.0-relief.x)*4.0;
  // the threshold sits high, which trims the soft flank of each branch and leaves it sharp
  float ice=smoothstep(0.3,0.85,relief.x+(fibre-0.5)*0.55*edge);
  float thick=relief.y;
  float damp=texture2D(tWet,vUv).r;
  float wet=damp*(1.0-ice);

  // Between the branches a thinner frost gathers: short needles that settle first beside the
  // ice and, as the pane ages, further out. Warmed glass stays bare until it has dried.
  float level=smoothstep(0.02,0.35,texture2D(tHalo,vUv).r)*(0.45+0.55*uAge)*(1.0-damp)*(1.0-damp)*(1.0-ice);
  float hoar=0.0;
  for(int l=0;l<3;l++){
    // each layer's lattice is turned, so the needles do not line up into a weave
    float turn=0.6+float(l)*1.1;
    vec2 g=mat2(cos(turn),sin(turn),-sin(turn),cos(turn))*cell/(l==0?2.5:l==1?4.5:8.0)+float(l)*17.3;
    vec2 gi=floor(g);
    vec2 r2=hash22(gi+float(l)*5.0);
    float a=theta0+floor(hash12(gi+9.1)*3.0)*1.0472;
    vec2 d=vec2(cos(a),sin(a));
    vec2 o=fract(g)-0.5-(r2-0.5)*0.3;
    float len=0.14+0.18*r2.x;
    float dist=length(o-d*clamp(dot(o,d),-len,len));
    hoar=max(hoar,smoothstep(0.12,0.04,dist)*smoothstep(r2.y*0.85,r2.y*0.85+0.15,level));
  }

  // and a grain finer than the needles
  float grain=vnoise(px*0.55)*0.6+vnoise(px*0.21)*0.4;
  // the speck each crystal started from stands out as a bead, so the relief is levelled there
  float core=1.0;
  for(int i=0;i<SEED_COUNT;i++)core=min(core,smoothstep(3.0,14.0,length(cell-uSeeds[i].xy)));
  vec2 slope=relief.zw*uCells.y*0.011*core;
  slope+=bend*1.5*ice;
  slope+=(vec2(vnoise(px*0.33+11.0),vnoise(px*0.33+47.0))-0.5)*0.4*ice;
  vec3 nrm=normalize(vec3(-slope,1.0));

  // water left on the glass bends the view a little
  vec2 drip=(vec2(vnoise(px*0.045+3.0),vnoise(px*0.045+19.0))-0.5)*wet;

  float depth=mix(0.75,clamp(thick*0.8-0.05,0.0,1.0),core);
  float blur=max(ice*(0.55+0.45*depth),level*0.3);
  vec2 q=p/fit+vec2(0.0,(1.0-fit)*0.1)-uParallax*0.012+nrm.xy*0.035*ice+drip*0.03;
  vec3 col=outside(q,blur);

  // the ice: lit from behind and to the side by the low sun
  vec2 sun=SUN*vec2(fit,1.0);
  vec3 light=normalize(vec3(sun-p,0.55));
  float lit=clamp(dot(nrm,light),0.0,1.0);
  float glow=exp(-dot(p-sun,p-sun)*2.2);
  vec3 shade=mix(vec3(0.69,0.78,0.90),vec3(0.86,0.80,0.84),glow);
  vec3 bright=mix(vec3(1.0,1.0,1.0),vec3(1.0,0.95,0.88),glow);
  float tone=lit*0.75+depth*0.35+(grain-0.5)*0.22+(fibre-0.5)*0.45;
  vec3 body=mix(shade,bright,smoothstep(0.25,0.95,tone));
  float cover=ice*(0.24+0.62*depth+0.08*grain+0.16*(fibre-0.5));
  col=mix(col,body,clamp(cover,0.0,0.94));
  col=mix(col,mix(shade,bright,0.55),level*0.08);
  col=mix(col,mix(shade,bright,0.5+0.5*lit),hoar*0.34);

  // the rim of the ice, where meltwater gathers and catches the light
  col+=vec3(1.0,0.97,0.92)*edge*0.03;
  col+=vec3(1.0)*wet*0.035*smoothstep(0.55,0.9,vnoise(px*0.09));

  // Glints: each small facet has its own tilt, and lights up when that tilt throws the sun
  // at the eye. So they gather around the sun, and shift as the pointer moves the eye.
  vec2 cellSize=vec2(max(uRes.y/420.0,1.5));
  vec2 id=floor(px/cellSize);
  vec2 f=fract(px/cellSize)-0.5;
  vec2 rnd=hash22(id);
  vec2 tilt=(rnd-0.5)*1.1+nrm.xy*0.4;
  tilt+=0.05*vec2(sin(uTime*(0.3+rnd.x)+rnd.y*40.0),cos(uTime*(0.25+rnd.y)+rnd.x*40.0));
  vec3 facet=normalize(vec3(tilt,1.0));
  vec3 eye=normalize(vec3(uParallax*0.1,1.0));
  vec3 halfway=normalize(normalize(vec3(sun-p,0.45))+eye);
  float glint=pow(max(dot(facet,halfway),0.0),450.0);
  glint*=smoothstep(0.5,0.1,length(f))*(ice*(0.3+depth)+hoar*0.12)*(0.35+1.6*glow);
  col+=mix(vec3(1.0,0.96,0.9),0.6+0.4*cos(6.2832*(rnd.y+vec3(0.0,0.33,0.67))),0.3)*glint*1.6;

  // lens: a little fall-off toward the corners, and dither so the pale sky does not band
  vec2 v=vUv-0.5;
  col*=1.0-0.22*dot(v,v);
  col+=(hash12(px+fract(uTime)*91.0)+hash12(px+fract(uTime)*37.0+11.0)-1.0)/255.0;
  gl_FragColor=vec4(col*uFade,1.0);
}
`
