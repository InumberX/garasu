// GLSL for RAMUNE. Everything is procedural: no textures, no models.
//
// Two passes draw a frame. The first draws the dish, the table, and the marbles' shadows and
// caustics into a texture. The second shows that texture and draws each marble on a square
// that faces the camera (one instance per marble); the square's pixels find the sphere
// exactly, and look up the texture where the light that reaches them left the floor.
//
// Space: the dish's frame has its floor at z = 0, its centre at the origin and z up; the world
// is the dish's frame before it is tilted (uToWorld turns one into the other, uToDish back).

export const MAX_MARBLES = 40

const COMMON = /* glsl */ `
#define MAX_MARBLES ${MAX_MARBLES}
const float FLOOR_R=1.0;  // the flat floor
const float RIM_OUT=1.16; // the outer edge of the rim
const float RIM_H=0.075;  // how high the rim stands over the floor
const float TABLE_Z=-0.05;
const vec3 SUN_COL=vec3(1.0,0.97,0.92);
const vec3 SKY_COL=vec3(0.86,0.92,1.0);

// Highlights roll off softly instead of clipping.
vec3 tone(vec3 c){
  vec3 k=max(c-0.72,0.0);
  return min(c,vec3(0.72))+0.28*(1.0-exp(-k/0.28));
}

// The room the glass reflects, by world direction: a pale ceiling, darker walls, and a bright
// window towards the sun (uWin, with its axes uWinU and uWinV). The window has no frame: on
// marbles this small a cross of panes reads as a symbol rather than as glass.
uniform vec3 uWin;
uniform vec3 uWinU;
uniform vec3 uWinV;
vec3 env(vec3 d){
  vec3 col=mix(vec3(0.2,0.22,0.25),vec3(0.96,0.98,1.0),smoothstep(0.0,0.8,d.z));
  float c=dot(d,uWin);
  if(c>0.0){
    vec2 p=vec2(dot(d,uWinU),dot(d,uWinV))/c;
    vec2 a=abs(p);
    float pane=(1.0-smoothstep(0.26,0.5,a.x))*(1.0-smoothstep(0.16,0.38,a.y));
    col+=vec3(12.0,11.8,11.2)*pane;
    // the light falling off round the window
    col+=vec3(0.35,0.34,0.32)*exp(-dot(p,p)*0.8);
  }
  // a second, dimmer window on the opposite side of the room
  float c2=dot(d,normalize(vec3(-uWin.x,-uWin.y,uWin.z)));
  col+=vec3(0.5)*smoothstep(0.9,0.94,c2);
  return col;
}
`

export const FULLSCREEN_VERT = /* glsl */ `
varying vec2 vUv;
void main(){
  vUv=position.xy*0.5+0.5;
  gl_Position=vec4(position.xy,0.0,1.0);
}
`

// ── pass 1: the dish, the table, and the marbles' shadows and caustics
export const FLOOR_FRAG = /* glsl */ `
precision highp float;
${COMMON}
uniform mat4 uInvProjView;
uniform vec3 uCam;
uniform mat3 uToDish;
uniform vec3 uLight;  // towards the sun, in the dish's frame
uniform int uCount;
uniform vec4 uMarble[MAX_MARBLES]; // x, y, radius
uniform vec3 uTint[MAX_MARBLES];
uniform vec4 uVane[MAX_MARBLES];   // the vanes' colour, and 1 when there are vanes
varying vec2 vUv;

// a soft fine grain for the table's linen
float grain(vec2 p){
  return sin(p.x*620.0)*sin(p.y*590.0)*0.5+sin((p.x+p.y)*230.0)*0.5;
}

// What reaches a point of the floor from the sun, past the marbles: each glass sphere throws a
// pale shadow with a bright spot of gathered light in it, the caustic. A sphere of glass with
// an index of 1.5 brings light to a focus half a radius beyond its far side; how far the floor
// is from that focus sets how wide and how bright the spot is.
vec3 marbleLight(vec3 p,out float ao){
  vec3 light=vec3(1.0);
  ao=1.0;
  for(int i=0;i<MAX_MARBLES;i++){
    if(i>=uCount)break;
    vec4 m=uMarble[i];
    float r=m.z;
    vec3 c=vec3(m.xy,r);
    vec2 dc=p.xy-m.xy;
    float d2=dot(dc,dc);
    // the darkness right under the marble, where it touches, and the sky it hides round it
    ao*=1.0-0.45*exp(-d2/(r*r*0.03));
    ao*=1.0-0.14*exp(-d2/(r*r*1.2));
    vec3 w=c-p;
    float along=dot(w,uLight);
    if(along<=0.0)continue;
    float s=sqrt(max(dot(w,w)-along*along,0.0))/r;
    if(s>1.08)continue;
    float inside=1.0-smoothstep(0.9,1.06,s);
    float blur=clamp(abs(along/(1.5*r)-1.0)*0.9+0.11,0.11,0.9);
    // about three fifths of the light that crosses the sphere is gathered into the spot
    float spot=min(0.6/(blur*blur),9.0)*exp(-s*s/(blur*blur));
    vec3 tint=uTint[i];
    vec3 through=tint*(0.3*(1.0-smoothstep(0.55,0.95,s))+0.08+spot);
    // the vanes inside a cat's eye stain the shadow with their colour
    vec4 v=uVane[i];
    float stain=v.w*0.6*exp(-pow((s-0.45)/0.22,2.0));
    through*=mix(vec3(1.0),v.rgb*0.9,stain);
    light*=mix(vec3(1.0),through,inside);
  }
  return light;
}

vec3 lit(vec3 albedo,vec3 n,float ao,vec3 sun){
  return albedo*(SKY_COL*0.36*ao+SUN_COL*0.66*max(dot(n,uLight),0.0)*sun);
}

void main(){
  vec2 ndc=vUv*2.0-1.0;
  vec4 farP=uInvProjView*vec4(ndc,1.0,1.0);
  vec3 rd=normalize(uToDish*normalize(farP.xyz/farP.w-uCam));
  vec3 ro=uToDish*uCam;

  vec3 p=ro+rd*(-ro.z/rd.z);
  float rho=length(p.xy);
  // taken before the branches: a derivative inside one is undefined where a 2x2 block of pixels
  // takes different sides
  float fw=fwidth(rho);
  vec3 col;
  if(rho<FLOOR_R){
    // porcelain, with one fine blue line drawn round it
    vec3 albedo=vec3(0.93,0.93,0.92);
    float line=abs(rho-0.9);
    float aa=fw*1.2+1e-4;
    albedo=mix(albedo,vec3(0.36,0.52,0.7),(1.0-smoothstep(0.004,0.004+aa,line))*0.85);
    // the rim shades the floor beside it from the sun: follow the light back to the rim and
    // see whether it has risen above it by then
    vec2 l=normalize(uLight.xy);
    float b=dot(p.xy,l);
    float s=-b+sqrt(max(b*b-dot(p.xy,p.xy)+1.06*1.06,0.0));
    float rise=s*uLight.z/max(length(uLight.xy),1e-3);
    float sun=smoothstep(RIM_H*0.55,RIM_H*1.25,rise);
    float ao;
    vec3 marbles=marbleLight(p,ao);
    // the floor meets the wall in a soft curve
    ao*=mix(1.0,0.84,smoothstep(0.86,1.0,rho));
    col=lit(albedo,vec3(0.0,0.0,1.0),ao,sun*marbles);
  }else{
    // the rim: rises from the floor, rounds over, and falls to the table outside. Its slope
    // gives the normal; seen from above the small shift in height is left out.
    float s=min((rho-FLOOR_R)/(RIM_OUT-FLOOR_R),1.0);
    float slope=s<0.75?1.3*sin(3.14159*s/0.75):-2.4*sin(3.14159*(s-0.75)/0.5);
    vec3 n=normalize(vec3(-slope*p.xy/rho,1.0));
    // a pale blue glaze, the colour of a ramune bottle, round the lip
    vec3 albedo=mix(vec3(0.93,0.93,0.92),vec3(0.6,0.82,0.86),smoothstep(0.3,0.55,s)*(1.0-smoothstep(0.82,0.97,s)));
    // marbles against the wall throw their shadows onto it too
    float ao;
    vec3 marbles=marbleLight(p,ao);
    col=lit(albedo,n,ao*mix(0.84,1.0,smoothstep(0.0,0.35,s)),marbles);
    // past the rim's edge, the table, blended over a pixel so the edge is smooth
    float edge=smoothstep(RIM_OUT-fw,RIM_OUT+fw,rho);
    if(edge>0.0){
      vec3 q=ro+rd*((TABLE_Z-ro.z)/rd.z);
      float rq=length(q.xy);
      vec3 table=vec3(0.86,0.85,0.82)*(1.0+0.025*grain(q.xy));
      // the dish's shadow, and the dark ring round its foot
      float sh=length(q.xy+uLight.xy/uLight.z*(RIM_H-TABLE_Z)*0.9);
      float sun=smoothstep(RIM_OUT-0.06,RIM_OUT+0.12,sh);
      float ao=mix(0.72,1.0,smoothstep(RIM_OUT,RIM_OUT+0.3,rq));
      col=mix(col,lit(table,vec3(0.0,0.0,1.0),ao,vec3(sun)),edge);
    }
  }
  gl_FragColor=vec4(pow(tone(col),vec3(1.0/2.2)),1.0);
}
`

// ── pass 2a: the floor's texture, as it is, faded in from white
export const DISPLAY_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D tFloor;
uniform float uFade;
varying vec2 vUv;
void main(){
  vec3 col=texture2D(tFloor,vUv).rgb;
  gl_FragColor=vec4(mix(vec3(0.97),col,uFade),1.0);
}
`

// ── pass 2b: the marbles
export const MARBLE_VERT = /* glsl */ `
attribute vec3 aMarble; // x, y, radius
attribute vec4 aQuat;
attribute vec3 aTint;
attribute vec4 aVane;
uniform mat3 uToWorld;
uniform mat4 uProjView;
varying vec3 vWorld;
varying vec3 vCentre;
varying vec4 vQuat;
varying vec3 vTint;
varying vec4 vVane;
void main(){
  vCentre=vec3(aMarble.xy,aMarble.z);
  vQuat=aQuat;
  vTint=aTint;
  vVane=aVane;
  // a square round the sphere, flat to the camera, large enough to hold its outline at the
  // edges of a wide view
  vec3 centre=uToWorld*vCentre;
  vWorld=centre+vec3(position.xy*aMarble.z*1.3,0.0);
  gl_Position=uProjView*vec4(vWorld,1.0);
}
`

export const MARBLE_FRAG = /* glsl */ `
precision highp float;
${COMMON}
uniform vec3 uCam;
uniform mat3 uToDish;
uniform mat3 uToWorld;
uniform mat4 uProjView;
uniform vec3 uSun; // towards the sun, in the world
uniform sampler2D tFloor;
uniform float uFade;
varying vec3 vWorld;
varying vec3 vCentre;
varying vec4 vQuat;
varying vec3 vTint;
varying vec4 vVane;

const float IOR=1.5;
// red, green and blue leave the glass at slightly different angles
const float SPREAD=0.018;

// Turns a vector from the dish's frame into the marble's own, so the vanes roll with it.
vec3 toLocal(vec3 v){
  vec3 q=-vQuat.xyz;
  return v+2.0*cross(q,cross(q,v)+vQuat.w*v);
}

float schlick(float c){
  return 0.04+0.96*pow(1.0-clamp(c,0.0,1.0),5.0);
}

// The floor's texture where a ray leaving the glass at p in direction d meets it; above the
// floor, the room.
vec3 behind(vec3 p,vec3 d){
  if(d.z>-1e-3)return tone(env(uToWorld*d));
  vec3 f=p+d*(-p.z/d.z);
  vec4 clip=uProjView*vec4(uToWorld*f,1.0);
  vec2 uv=clamp(clip.xy/clip.w*0.5+0.5,0.0,1.0);
  return pow(texture2D(tFloor,uv).rgb,vec3(2.2));
}

// The cat's eye: three vanes of coloured glass, each a curved petal in a plane through the
// marble's axis. Returns the nearest one the ray from o (in units of the radius) along d meets
// before t = len, its colour in rgb and its cover in a.
vec4 vanes(vec3 o,vec3 d,float len){
  vec4 best=vec4(0.0);
  float bestT=len;
  for(int k=0;k<3;k++){
    float a=float(k)*1.0471976;
    vec3 n=vec3(-sin(a),cos(a),0.0);
    vec3 u=vec3(cos(a),sin(a),0.0);
    float den=dot(d,n);
    if(abs(den)<1e-4)continue;
    float t=-dot(o,n)/den;
    if(t<=0.0||t>=bestT)continue;
    vec3 q=o+d*t;
    float x=dot(q,u);
    // the petal bends a little, as the glass was twisted while it was still soft
    float z=q.z-0.24*x*abs(x);
    float half_=0.2*(1.0-x*x/0.66);
    float edge=half_-abs(z);
    if(edge<=0.0)continue;
    // brighter where the petal is seen face on; seen edge on it is thinner than a pixel and
    // fades out instead of breaking into dots
    float face=abs(den);
    float cover=smoothstep(0.0,0.03,edge)*smoothstep(0.03,0.2,face)*0.95;
    vec3 col=vVane.rgb*(0.5+0.5*face)+0.06*pow(face,8.0);
    best=vec4(col,cover);
    bestT=t;
  }
  return best;
}

void main(){
  vec3 ro=uToDish*uCam;
  vec3 rd=normalize(uToDish*(vWorld-uCam));
  float r=vCentre.z;
  vec3 oc=ro-vCentre;
  float b=dot(oc,rd);
  float h=b*b-dot(oc,oc)+r*r;
  // the outline, one pixel wide, fades out; just past it the ray grazes the sphere
  float miss=sqrt(max(dot(oc,oc)-b*b,0.0))-r;
  float alpha=1.0-smoothstep(-1.0,0.0,miss/max(fwidth(miss),1e-6));
  if(alpha<=0.0)discard;
  float t0=-b-sqrt(max(h,0.0));
  vec3 p0=ro+rd*t0;
  vec3 n0=normalize(p0-vCentre);

  float cosI=-dot(rd,n0);
  float fresnel=schlick(cosI);
  vec3 refl=reflect(rd,n0);
  float glint=pow(max(dot(uToWorld*refl,uSun),0.0),1400.0)*4.0;

  // through the glass
  vec3 d1=refract(rd,n0,1.0/IOR);
  float len=-2.0*r*dot(n0,d1);
  vec3 p1=p0+d1*len;
  vec3 n1=(p1-vCentre)/r;
  // the glass's own colour deepens with the length of glass the light crosses
  vec3 absorb=pow(vTint,vec3(len/(2.0*r)));
  vec3 through;
  vec3 out1=refract(d1,-n1,IOR);
  if(dot(out1,out1)<1e-6){
    through=tone(env(uToWorld*reflect(d1,-n1)))*0.6;
  }else{
    vec3 outR=refract(d1,-n1,IOR-SPREAD);
    vec3 outB=refract(d1,-n1,IOR+SPREAD);
    through=vec3(behind(p1,outR).r,behind(p1,out1).g,behind(p1,outB).b);
    // a little of the light inside is reflected again at the far side
    float f1=schlick(dot(d1,n1));
    through+=f1*tone(env(uToWorld*reflect(d1,-n1)))*0.8;
  }
  through*=absorb;
  if(vVane.w>0.5){
    vec4 v=vanes(toLocal((p0-vCentre)/r),toLocal(d1),len/r);
    // the vanes are lit by what comes through the glass round them
    through=mix(through,v.rgb*(0.55+0.6*absorb),v.a);
  }

  // the reflection is toned after it is weighed, so the window stays bright in it
  vec3 col=through*(1.0-fresnel)+tone(fresnel*env(uToWorld*refl)+glint);
  col=mix(vec3(0.97),col,uFade);
  gl_FragColor=vec4(pow(clamp(col,0.0,1.0),vec3(1.0/2.2)),alpha);
  vec4 clip=uProjView*vec4(uToWorld*p0,1.0);
  gl_FragDepth=clip.z/clip.w*0.5+0.5;
}
`
