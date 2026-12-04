// GLSL for MYRIAD. Everything is procedural: no textures, no models, no HDRI.
// The simplex noise is from webgl-noise (MIT); see THIRD_PARTY_NOTICES.md.

// 3D simplex noise — Ian McEwan / Ashima Arts (MIT)
export const NOISE = /* glsl */ `
vec3 mod289(vec3 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 mod289(vec4 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 permute(vec4 x){return mod289(((x*34.0)+1.0)*x);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-0.85373472095314*r;}
float snoise(vec3 v){
  const vec2 C=vec2(1.0/6.0,1.0/3.0);
  const vec4 D=vec4(0.0,0.5,1.0,2.0);
  vec3 i=floor(v+dot(v,C.yyy));
  vec3 x0=v-i+dot(i,C.xxx);
  vec3 g=step(x0.yzx,x0.xyz);
  vec3 l=1.0-g;
  vec3 i1=min(g.xyz,l.zxy);
  vec3 i2=max(g.xyz,l.zxy);
  vec3 x1=x0-i1+C.xxx;
  vec3 x2=x0-i2+C.yyy;
  vec3 x3=x0-D.yyy;
  i=mod289(i);
  vec4 p=permute(permute(permute(i.z+vec4(0.0,i1.z,i2.z,1.0))+i.y+vec4(0.0,i1.y,i2.y,1.0))+i.x+vec4(0.0,i1.x,i2.x,1.0));
  float n_=0.142857142857;
  vec3 ns=n_*D.wyz-D.xzx;
  vec4 j=p-49.0*floor(p*ns.z*ns.z);
  vec4 x_=floor(j*ns.z);
  vec4 y_=floor(j-7.0*x_);
  vec4 x=x_*ns.x+ns.yyyy;
  vec4 y=y_*ns.x+ns.yyyy;
  vec4 h=1.0-abs(x)-abs(y);
  vec4 b0=vec4(x.xy,y.xy);
  vec4 b1=vec4(x.zw,y.zw);
  vec4 s0=floor(b0)*2.0+1.0;
  vec4 s1=floor(b1)*2.0+1.0;
  vec4 sh=-step(h,vec4(0.0));
  vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy;
  vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
  vec3 p0=vec3(a0.xy,h.x);
  vec3 p1=vec3(a0.zw,h.y);
  vec3 p2=vec3(a1.xy,h.z);
  vec3 p3=vec3(a1.zw,h.w);
  vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));
  p0*=norm.x;p1*=norm.y;p2*=norm.z;p3*=norm.w;
  vec4 m=max(0.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.0);
  m=m*m;
  return 42.0*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
}
float hash12(vec2 p){
  vec3 p3=fract(vec3(p.xyx)*0.1031);
  p3+=dot(p3,p3.yzx+33.33);
  return fract((p3.x+p3.y)*p3.z);
}
`

export const FULLSCREEN_VERT = /* glsl */ `
varying vec2 vUv;
void main(){
  vUv=position.xy*0.5+0.5;
  gl_Position=vec4(position.xy,0.0,1.0);
}
`

// ───────────────────────── backdrop
export const BACKDROP_FRAG = /* glsl */ `
uniform float uTime,uAspect;
uniform vec2 uCenter,uParallax;
uniform vec3 uColA,uColB,uColC;
varying vec2 vUv;
${NOISE}
void main(){
  vec2 p=(vUv-0.5)*vec2(uAspect,1.0);
  vec2 c=(uCenter-0.5)*vec2(uAspect,1.0);
  vec3 col=mix(vec3(0.004,0.006,0.011),vec3(0.012,0.017,0.03),smoothstep(-0.7,0.8,p.y+p.x*0.25));
  vec3 q=vec3(p*1.1+uParallax*0.15,uTime*0.025);
  float n=snoise(q)*0.55+snoise(q*2.1+7.3)*0.28+snoise(q*4.3-3.1)*0.14;
  float haze=smoothstep(-0.25,0.95,n);
  vec2 d=p-c;
  float fall=exp(-dot(d,d)*0.9);
  col+=mix(uColB,uColA,smoothstep(0.2,0.9,haze))*haze*haze*0.055*(0.35+fall);
  col+=uColA*0.05*exp(-dot(d,d)*3.2);
  col+=uColC*0.022*exp(-dot(d-vec2(0.5,-0.3),d-vec2(0.5,-0.3))*1.6);
  gl_FragColor=vec4(col,1.0);
}
`

// ───────────────────────── glass form
export const GLASS_VERT = /* glsl */ `
uniform float uTime,uPulse,uPointerAmt;
uniform vec3 uPointer;
varying vec3 vWorldPos,vNormal;
varying float vDisp;
${NOISE}
float disp(vec3 p){
  float t=uTime;
  vec3 w=p+0.22*vec3(
    snoise(p*0.7+vec3(0.0,t*0.11,0.0)),
    snoise(p*0.7+vec3(5.2,-t*0.09,1.3)),
    snoise(p*0.7+vec3(-3.1,2.7,t*0.10)));
  float d=snoise(w*0.8+t*0.07)*0.26;
  d+=snoise(w*1.7-t*0.12)*0.06;
  d+=uPulse*0.05*snoise(p*3.0+t*1.4);
  vec3 pd=normalize(uPointer+vec3(1e-4));
  d+=uPointerAmt*0.26*exp(-7.0*(1.0-dot(p,pd)));
  return d;
}
vec3 displaced(vec3 n){return n*(1.0+disp(n));}
void main(){
  vec3 n=normalize(position);
  vec3 t1=normalize(cross(n,abs(n.y)<0.99?vec3(0.0,1.0,0.0):vec3(1.0,0.0,0.0)));
  vec3 t2=cross(n,t1);
  const float e=0.018;
  vec3 p0=displaced(n);
  vec3 p1=displaced(normalize(n+t1*e));
  vec3 p2=displaced(normalize(n+t2*e));
  vNormal=normalize(cross(p1-p0,p2-p0));
  vDisp=length(p0)-1.0;
  vec4 wp=modelMatrix*vec4(p0,1.0);
  vWorldPos=wp.xyz;
  gl_Position=projectionMatrix*viewMatrix*wp;
}
`

export const GLASS_FRAG = /* glsl */ `
uniform sampler2D tBack;
uniform vec2 uRes;
uniform float uTime,uAspect,uRefr;
uniform vec3 uColA,uColB,uColC;
varying vec3 vWorldPos,vNormal;
varying float vDisp;
${NOISE}
// A small procedural studio: one hard softbox overhead, three coloured rim lights, a horizon line.
vec3 env(vec3 d){
  vec3 c=vec3(0.006,0.008,0.014);
  vec2 q=d.xz/max(d.y,1e-3);
  float box=step(0.0,d.y)*smoothstep(0.95,0.8,abs(q.x-0.15))*smoothstep(0.42,0.3,abs(q.y+0.35));
  c+=vec3(1.0,0.98,0.95)*5.0*box;
  float bar=step(0.0,d.y)*smoothstep(0.07,0.03,abs(q.x+1.25))*smoothstep(1.3,1.0,abs(q.y));
  c+=vec3(1.0)*3.0*bar;
  c+=uColA*4.0*pow(max(dot(d,normalize(vec3(-0.85,0.25,0.45))),0.0),28.0);
  c+=uColB*4.0*pow(max(dot(d,normalize(vec3(0.9,-0.15,0.35))),0.0),18.0);
  c+=uColC*2.2*pow(max(dot(d,normalize(vec3(0.1,-1.0,0.25))),0.0),7.0);
  c+=mix(uColB,vec3(0.7,0.85,1.0),0.5)*0.35*exp(-abs(d.y)*7.0);
  return c;
}
void main(){
  vec3 N=normalize(vNormal);
  vec3 V=normalize(cameraPosition-vWorldPos);
  float ndv=clamp(dot(N,V),0.0,1.0);
  vec3 Nv=normalize((viewMatrix*vec4(N,0.0)).xyz);
  vec3 Iv=normalize((viewMatrix*vec4(-V,0.0)).xyz);
  vec2 uv=gl_FragCoord.xy/uRes;

  // spectral refraction: one index of refraction per wavelength sample
  const int STEPS=10;
  float jit=hash12(gl_FragCoord.xy);
  vec3 acc=vec3(0.0),wsum=vec3(0.0);
  for(int i=0;i<STEPS;i++){
    float t=(float(i)+jit)/float(STEPS);
    vec3 r=refract(Iv,Nv,1.0/mix(1.14,1.36,t));
    vec2 o=(r.xy-Iv.xy)*uRefr;
    o.x/=uAspect;
    vec3 w=max(vec3(0.0),1.0-abs(t*2.0-vec3(0.0,1.0,2.0)));
    acc+=texture2D(tBack,uv+o).rgb*w;
    wsum+=w;
  }
  vec3 refr=acc/wsum;
  refr*=mix(vec3(1.0),mix(uColA,uColB,0.5)+0.35,0.22);

  vec3 R=reflect(-V,N);
  vec3 refl=env(R);
  // thin-film interference
  vec3 film=0.5+0.5*cos(6.28318*(vec3(0.0,0.33,0.67)+1.5*ndv+vDisp*1.3+uTime*0.015));
  refl*=mix(vec3(1.0),film*1.7,0.5);

  float F=0.035+0.965*pow(1.0-ndv,5.0);
  vec3 col=refr*(1.0-F)+refl*(F+0.05);
  col+=mix(uColA,uColB,film.r)*pow(1.0-ndv,3.0)*0.22;
  gl_FragColor=vec4(col,1.0);
}
`

// ───────────────────────── core (only seen through the glass)
export const CORE_VERT = /* glsl */ `
varying vec3 vPos,vNormal,vWorld;
void main(){
  vPos=position;
  vNormal=normalize(mat3(modelMatrix)*normal);
  vec4 wp=modelMatrix*vec4(position,1.0);
  vWorld=wp.xyz;
  gl_Position=projectionMatrix*viewMatrix*wp;
}
`
export const CORE_FRAG = /* glsl */ `
uniform float uTime;
uniform vec3 uColA,uColB,uColC;
varying vec3 vPos,vNormal,vWorld;
${NOISE}
void main(){
  vec3 V=normalize(cameraPosition-vWorld);
  float ndv=max(dot(normalize(vNormal),V),0.0);
  float n=snoise(vPos*3.2+vec3(0.0,uTime*0.35,0.0))*0.6+snoise(vPos*7.0-uTime*0.25)*0.4;
  vec3 col=mix(uColA,uColC,smoothstep(-0.4,0.6,n));
  col=mix(col,vec3(1.0),smoothstep(0.35,0.9,n)*0.6);
  gl_FragColor=vec4(col*(1.2+3.2*pow(ndv,2.0))*(0.75+0.5*n),1.0);
}
`

// ───────────────────────── orbit rings
export const RING_VERT = /* glsl */ `
varying vec2 vUv;
void main(){
  vUv=uv;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);
}
`
export const RING_FRAG = /* glsl */ `
uniform float uTime,uSpeed,uPhase,uIntro;
uniform vec3 uColA,uColB;
varying vec2 vUv;
void main(){
  float a=fract(vUv.x-uTime*uSpeed+uPhase);
  float comet=pow(a,14.0);
  float tail=pow(a,3.0)*0.35;
  vec3 col=mix(uColA,uColB,a)*(0.03+tail*0.7)+mix(uColB,vec3(1.0),0.5)*comet*2.2;
  gl_FragColor=vec4(col*uIntro,1.0);
}
`

// ───────────────────────── particles
export const PARTICLE_VERT = /* glsl */ `
attribute vec4 aSeed;
uniform float uTime,uProj,uFocus,uIntro,uPulse,uPointerAmt;
uniform vec3 uPointer,uColA,uColB,uColC;
varying vec3 vCol;
varying float vBlur;
${NOISE}
void main(){
  float t=uTime;
  float r=mix(1.75,6.2,pow(aSeed.x,1.5));
  float ang=aSeed.y*6.28318+t*0.4/pow(r,1.3);
  float h=aSeed.z*2.0-1.0;
  h=sign(h)*h*h*(0.10+0.17*r);
  vec3 p=vec3(cos(ang)*r,h,sin(ang)*r);
  vec3 q=p*0.3+vec3(0.0,t*0.03,0.0);
  p+=vec3(snoise(q),snoise(q+vec3(17.3,3.1,-9.2)),snoise(q+vec3(-5.7,11.9,23.4)))*(0.22+0.12*r);
  p*=mix(0.12,1.0,uIntro)*(1.0+uPulse*0.05*(0.5+aSeed.w));
  vec4 wp=modelMatrix*vec4(p,1.0);
  vec3 dp=wp.xyz-uPointer;
  float dl=length(dp);
  wp.xyz+=dp/max(dl,1e-3)*0.45*exp(-dl*dl*1.4)*uPointerAmt;
  vec4 mv=viewMatrix*wp;
  float dist=max(-mv.z,0.1);

  // thin-lens style defocus: the disc grows with distance from the focal plane, and its energy is spread
  float s0=0.0036+0.018*pow(aSeed.w,7.0);
  float coc=abs(dist-uFocus)/dist*0.045;
  float px=2.0*(s0+coc)*uProj/dist;
  float e=pow(s0/(s0+coc),1.35);
  if(px<1.6){e*=px*px/2.56;px=1.6;}
  gl_PointSize=min(px,56.0);
  vBlur=smoothstep(0.0,0.02,coc);

  vec3 c=mix(uColA,uColB,smoothstep(1.8,5.5,r+h*2.0));
  c=mix(c,uColC,step(0.86,fract(aSeed.w*7.13)));
  c=mix(c,vec3(1.0),0.06+0.5*step(0.97,aSeed.w));
  float tw=0.7+0.3*sin(t*(1.0+aSeed.w*3.0)+aSeed.y*40.0);
  vCol=c*e*tw*(0.17+4.5*pow(aSeed.w,7.0))*uIntro;
  gl_Position=projectionMatrix*mv;
}
`
export const PARTICLE_FRAG = /* glsl */ `
varying vec3 vCol;
varying float vBlur;
void main(){
  vec2 c=gl_PointCoord*2.0-1.0;
  float d=dot(c,c);
  if(d>1.0)discard;
  float sharp=exp(-d*3.5);
  float disc=smoothstep(1.0,0.78,d)*(0.5+0.5*d);
  gl_FragColor=vec4(vCol*mix(sharp,disc,vBlur),1.0);
}
`

// ───────────────────────── post
export const DOWN_FRAG = /* glsl */ `
uniform sampler2D tMap;
uniform vec2 uTexel;
uniform float uPrefilter;
varying vec2 vUv;
vec3 T(float x,float y){return min(texture2D(tMap,vUv+uTexel*vec2(x,y)).rgb,vec3(40.0));}
void main(){
  vec3 col=T(0.0,0.0)*0.125
    +(T(-2.0,2.0)+T(2.0,2.0)+T(-2.0,-2.0)+T(2.0,-2.0))*0.03125
    +(T(0.0,2.0)+T(-2.0,0.0)+T(2.0,0.0)+T(0.0,-2.0))*0.0625
    +(T(-1.0,1.0)+T(1.0,1.0)+T(-1.0,-1.0)+T(1.0,-1.0))*0.125;
  if(uPrefilter>0.5){
    const float th=0.9,knee=0.6;
    float br=max(col.r,max(col.g,col.b));
    float soft=clamp(br-th+knee,0.0,2.0*knee);
    soft=soft*soft/(4.0*knee+1e-4);
    col*=max(soft,br-th)/max(br,1e-4);
  }
  gl_FragColor=vec4(col,1.0);
}
`
export const UP_FRAG = /* glsl */ `
uniform sampler2D tBase,tMap;
uniform vec2 uTexel;
varying vec2 vUv;
vec3 T(float x,float y){return texture2D(tMap,vUv+uTexel*vec2(x,y)).rgb;}
void main(){
  vec3 up=T(0.0,0.0)*0.25
    +(T(-1.0,0.0)+T(1.0,0.0)+T(0.0,-1.0)+T(0.0,1.0))*0.125
    +(T(-1.0,-1.0)+T(1.0,-1.0)+T(-1.0,1.0)+T(1.0,1.0))*0.0625;
  gl_FragColor=vec4(texture2D(tBase,vUv).rgb+up,1.0);
}
`
export const COMPOSITE_FRAG = /* glsl */ `
uniform sampler2D tMain,tBloom;
uniform float uTime,uBloom,uExposure,uFade,uAspect;
varying vec2 vUv;
${NOISE}
vec3 S(vec2 uv){return texture2D(tMain,uv).rgb+texture2D(tBloom,uv).rgb*uBloom;}
vec3 aces(vec3 x){return clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14),0.0,1.0);}
void main(){
  vec2 c=vUv-0.5;
  vec2 ca=c*dot(c,c)*0.008;
  vec3 col=vec3(S(vUv-ca).r,S(vUv).g,S(vUv+ca).b);
  col=aces(col*uExposure);
  float v=length(c*vec2(min(uAspect,1.6)/1.6+0.35,1.0));
  col*=mix(1.0,0.38,smoothstep(0.35,0.95,v));
  col=pow(col,vec3(1.0/2.2));
  col+=(hash12(gl_FragCoord.xy+fract(uTime)*311.0)-0.5)*0.028;
  gl_FragColor=vec4(col*uFade,1.0);
}
`
