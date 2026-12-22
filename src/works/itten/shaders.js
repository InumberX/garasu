// GLSL for ITTEN. A frame is drawn in five steps:
//
// 1. DEPTH_FRAG adds up, for every pixel, how much glass the line of sight goes through, times
//    what the glass absorbs. A face the sight enters by subtracts its distance and one it
//    leaves by adds it, so closed solids sum to their thickness in any order.
// 2. The same from the light, on the floor (SHADOW_VERT), blurred by BLUR_FRAG.
// 3. ROOM_FRAG draws the room, with the coloured shadows on its floor.
// 4. GLASS_FRAG draws the nearest faces: the room and the glass behind, bent by the face.
// 5. GLINT_FRAG adds the light the faces turned away reflect inside the glass.

// The direction to the light, and the height of the floor.
export const LIGHT = [0.42, 1, 0.3]
export const FLOOR = -2.75
// The shadow map covers this far from the point under the origin, along the light.
export const SHADOW_REACH = 6.5

// Where a vertex is, shared by every pass over the glass.
const PLACE = /* glsl */ `
attribute vec3 aCentre;
attribute vec3 aTint;
attribute vec2 aShard;     // a random number, and one over the thickness
uniform mat4 uTurn;        // from the space of the character to the room
uniform vec3 uSight;       // the eye, in the space of the character
uniform float uTime;
uniform float uAppear;     // 0 gone, 1 in place
// Sides seen almost edge on cover less than a pixel; read at the pixel's own centre, off the
// face, their distance would be far out and leave dark specks.
centroid varying vec3 vWorld;
varying vec3 vNormal;
varying vec3 vAbsorb;
varying float vPerDepth;

void place(){
  // a shard drifts along its own line of sight: it moves for anyone but the eye
  float sway=1.0+0.035*sin(uTime*(0.35+0.3*aShard.x)+aShard.x*40.0);
  vec3 p=position;
  vec3 n=normal;
  // coming and going, each at its own moment, it turns and shrinks about its centre
  float a=smoothstep(0.0,1.0,clamp(uAppear*1.7-fract(aShard.x*7.31)*0.7,0.0,1.0));
  if(a<1.0){
    float angle=(1.0-a)*(2.0+aShard.x*3.0);
    vec3 axis=normalize(vec3(sin(aShard.x*50.0),cos(aShard.x*50.0),0.4));
    float c=cos(angle);
    float s=sin(angle);
    vec3 d=(p-aCentre)*a;
    d=d*c+cross(axis,d)*s+axis*dot(axis,d)*(1.0-c);
    p=aCentre+d;
    n=n*c+cross(axis,n)*s+axis*dot(axis,n)*(1.0-c);
  }
  p=uSight+(p-uSight)*sway;
  vWorld=(uTurn*vec4(p,1.0)).xyz;
  vNormal=mat3(uTurn)*n;
  vAbsorb=aTint;
  vPerDepth=aShard.y;
}
`

export const GLASS_VERT = /* glsl */ `
${PLACE}
varying float vMiddle;     // the distance of the shard's centre, taken off for precision
void main(){
  place();
  vMiddle=distance((uTurn*vec4(aCentre,1.0)).xyz,cameraPosition);
  gl_Position=projectionMatrix*viewMatrix*vec4(vWorld,1.0);
}
`

export const SHADOW_VERT = /* glsl */ `
${PLACE}
const vec3 LIGHT=vec3(${LIGHT.map((v) => v.toFixed(3)).join(',')});
varying float vMiddle;
varying float vHeight;
void main(){
  place();
  vHeight=vWorld.y;
  vMiddle=(uTurn*vec4(aCentre,1.0)).y;
  // slid along the light on to the plane y = 0
  vec2 q=vWorld.xz-LIGHT.xz/LIGHT.y*vWorld.y;
  gl_Position=vec4(q/${SHADOW_REACH.toFixed(2)},0.0,1.0);
}
`

const DEPTH_COMMON = /* glsl */ `
precision highp float;
centroid varying vec3 vWorld;
varying vec3 vNormal;
varying vec3 vAbsorb;
varying float vPerDepth;
varying float vMiddle;
`

export const DEPTH_FRAG = /* glsl */ `
${DEPTH_COMMON}
void main(){
  vec3 view=vWorld-cameraPosition;
  float d=length(view);
  float side=dot(vNormal,view)>0.0?1.0:-1.0;
  gl_FragColor=vec4(vAbsorb*vPerDepth*side*(d-vMiddle),1.0);
}
`

export const SHADOW_FRAG = /* glsl */ `
${DEPTH_COMMON}
varying float vHeight;
const vec3 LIGHT=vec3(${LIGHT.map((v) => v.toFixed(3)).join(',')});
void main(){
  float side=dot(vNormal,LIGHT)>0.0?1.0:-1.0;
  gl_FragColor=vec4(vAbsorb*vPerDepth*side*(vHeight-vMiddle)*length(LIGHT),1.0);
}
`

export const FULLSCREEN_VERT = /* glsl */ `
varying vec2 vUv;
void main(){
  vUv=position.xy*0.5+0.5;
  gl_Position=vec4(position.xy,0.0,1.0);
}
`

// The shadow holds sums of absorption; what is blurred is the light that gets through.
export const BLUR_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D tMap;
uniform vec2 uStep;
uniform bool uFirst;
varying vec2 vUv;
vec3 read(vec2 uv){
  vec3 v=texture2D(tMap,uv).rgb;
  return uFirst?exp(-max(v,0.0)):v;
}
void main(){
  vec3 sum=vec3(0.0);
  float total=0.0;
  for(int i=-6;i<=6;i++){
    float w=exp(-float(i*i)/14.0);
    sum+=read(vUv+uStep*float(i))*w;
    total+=w;
  }
  gl_FragColor=vec4(sum/total,1.0);
}
`

export const ROOM_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D tShadow;
uniform mat4 uUnproject;
uniform vec3 uEye;
uniform float uAlign;
uniform float uAspect;
varying vec2 vUv;
const vec3 LIGHT=vec3(${LIGHT.map((v) => v.toFixed(3)).join(',')});
void main(){
  vec4 far=uUnproject*vec4(vUv*2.0-1.0,1.0,1.0);
  vec3 dir=normalize(far.xyz/far.w-uEye);

  // the wall, lighter towards the floor, and a floor that runs into it without a line
  vec3 wall=mix(vec3(0.50,0.52,0.58),vec3(0.30,0.33,0.42),smoothstep(-0.1,0.75,dir.y));
  vec3 color=wall;
  if(dir.y<-0.001){
    float t=(${FLOOR.toFixed(2)}-uEye.y)/dir.y;
    vec3 p=uEye+dir*t;
    vec2 q=p.xz-LIGHT.xz/LIGHT.y*p.y;
    vec2 uv=q/${SHADOW_REACH.toFixed(2)}*0.5+0.5;
    vec2 edge=smoothstep(vec2(0.0),vec2(0.05),uv)*smoothstep(vec2(1.0),vec2(0.95),uv);
    vec3 through=mix(vec3(1.0),texture2D(tShadow,uv).rgb,edge.x*edge.y);
    // the light falls in a pool about the glass
    vec2 fromPool=p.xz-LIGHT.xz/LIGHT.y*p.y;
    vec3 pool=vec3(0.86,0.84,0.82)*exp(-dot(fromPool,fromPool)*0.012);
    vec3 ground=mix(wall,max(wall,pool),0.9)*through;
    color=mix(ground,wall,smoothstep(9.0,24.0,t));
  }
  // in place, the character is lit from behind
  vec2 c=(vUv-0.5)*vec2(max(uAspect,1.0),max(1.0/uAspect,1.0));
  color+=vec3(0.52,0.50,0.46)*uAlign*exp(-dot(c,c)*5.0);
  color*=1.0-0.35*dot(c,c)*(0.6+0.4*uAlign);
  gl_FragColor=vec4(color,1.0);
}
`

const GLASS_COMMON = /* glsl */ `
precision highp float;
centroid varying vec3 vWorld;
varying vec3 vNormal;
varying vec3 vAbsorb;
// What the glass reflects: a dim room, with a long window high on one side and a round lamp
// in the direction of the light.
vec3 room(vec3 d){
  vec3 color=mix(vec3(0.16,0.17,0.20),vec3(0.52,0.56,0.66),smoothstep(-0.4,0.9,d.y));
  float window=smoothstep(0.16,0.10,abs(d.y-0.42))*smoothstep(0.1,0.25,-d.x)
    *smoothstep(0.02,0.05,abs(fract(atan(d.z,d.x)*2.2)-0.5));
  color+=vec3(3.4,3.5,3.7)*window;
  float lamp=max(dot(d,normalize(vec3(${LIGHT.map((v) => v.toFixed(3)).join(',')}))),0.0);
  color+=vec3(9.0,8.4,7.4)*pow(lamp,220.0)+vec3(0.9,0.85,0.8)*pow(lamp,14.0);
  return color;
}
float fresnel(float c){
  return 0.04+0.96*pow(1.0-c,5.0);
}
vec3 encode(vec3 c){
  // a soft shoulder, so highlights keep a little colour, then sRGB
  c=c/(1.0+max(c-0.8,0.0)*0.6);
  c=clamp(c,0.0,1.0);
  return mix(c*12.92,1.055*pow(c,vec3(1.0/2.4))-0.055,step(0.0031308,c));
}
`

export const SHOW_FRAG = /* glsl */ `
${GLASS_COMMON}
uniform sampler2D tRoom;
uniform float uFade;
varying vec2 vUv;
// Interleaved gradient noise (Jimenez), under one step of the display: it hides the bands in
// the smooth walls.
float dither(vec2 p){
  return (fract(52.9829189*fract(dot(p,vec2(0.06711056,0.00583715))))-0.5)/255.0;
}
void main(){
  gl_FragColor=vec4(encode(texture2D(tRoom,vUv).rgb)*uFade+dither(gl_FragCoord.xy),1.0);
}
`

export const GLASS_FRAG = /* glsl */ `
${GLASS_COMMON}
uniform sampler2D tRoom;
uniform sampler2D tDepth;
uniform vec2 uRes;
uniform float uFade;
void main(){
  vec3 v=normalize(vWorld-cameraPosition);
  vec3 n=normalize(vNormal);
  if(dot(n,v)>0.0)n=-n;
  vec2 uv=gl_FragCoord.xy/uRes;
  // the face bends what is behind it, blue a little more than red
  vec2 bend=(viewMatrix*vec4(n,0.0)).xy*-0.03*vec2(uRes.y/uRes.x,1.0);
  vec3 own=texture2D(tDepth,uv).rgb;
  vec3 through;
  for(int i=0;i<3;i++){
    vec2 at=uv+bend*(1.0+0.22*float(i));
    // bent past the edge of the glass there is nothing to read: the glass here still counts
    float depth=mix(own[i],texture2D(tDepth,at)[i],0.45);
    through[i]=texture2D(tRoom,at)[i]*exp(-max(depth,0.0));
  }
  float c=max(-dot(n,v),0.0);
  vec3 color=through*(1.0-fresnel(c))+room(reflect(v,n))*fresnel(c);
  gl_FragColor=vec4(encode(color)*uFade,1.0);
}
`

export const GLINT_FRAG = /* glsl */ `
${GLASS_COMMON}
uniform float uFade;
void main(){
  vec3 v=normalize(vWorld-cameraPosition);
  vec3 n=normalize(vNormal);
  float c=dot(n,v);
  if(c<=0.0)discard;
  vec3 light=room(reflect(v,-n))*fresnel(c)*exp(-vAbsorb*0.6);
  gl_FragColor=vec4(light*0.6*uFade,1.0);
}
`
