// GLSL for the site's background: one clear glass form on a white ground.

// 3D simplex noise — Ian McEwan / Ashima Arts (MIT); see THIRD_PARTY_NOTICES.md.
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

// Shared tail: `uAmbient` washes the picture toward the page colour, then it is encoded for display.
const OUTPUT = /* glsl */ `
vec3 toDisplay(vec3 col,float ambient){
  col=clamp(col,0.0,1.0);
  col=mix(col,vec3(0.925,0.932,0.927),ambient*0.5);
  col=pow(col,vec3(1.0/2.2));
  return col+(hash12(gl_FragCoord.xy)-0.5)/255.0;
}
`

export const BACKDROP_VERT = /* glsl */ `
varying vec2 vUv;
void main(){
  vUv=position.xy*0.5+0.5;
  gl_Position=vec4(position.xy,0.0,1.0);
}
`

// The ground the glass refracts: white, with coloured light behind the form and its shadow and
// caustics on the floor. `uScreen` is 0 when it is drawn into the buffer the glass reads (linear,
// no wash) and 1 when it is drawn to the screen.
export const BACKDROP_FRAG = /* glsl */ `
uniform float uAspect,uScale,uAmbient,uScreen;
uniform vec2 uCenter;
uniform vec3 uColA,uColB,uColC;
varying vec2 vUv;
${NOISE}
${OUTPUT}
void main(){
  vec2 p=(vUv-0.5)*vec2(uAspect,1.0);
  vec2 c=(uCenter-0.5)*vec2(uAspect,1.0);
  vec3 col=mix(vec3(0.915,0.928,0.925),vec3(0.985,0.988,0.986),smoothstep(-0.6,0.5,p.y));
  vec2 d=(p-c)/uScale;
  vec2 o1=d-vec2(-0.13,0.09),o2=d-vec2(0.15,-0.04),o3=d-vec2(0.0,-0.15),o4=d-vec2(0.10,0.16);
  col=mix(col,0.25+0.85*uColA,0.85*exp(-dot(o1,o1)*120.0));
  col=mix(col,0.25+0.85*uColB,0.85*exp(-dot(o2,o2)*130.0));
  col=mix(col,0.25+0.85*uColC,0.80*exp(-dot(o3,o3)*150.0));
  col=mix(col,vec3(0.10,0.13,0.16),0.7*exp(-dot(o4,o4)*260.0));
  float floorAmt=1.0-uAmbient;
  vec2 s1=d-vec2(0.03,-0.325);
  col*=1.0-0.22*floorAmt*exp(-(s1.x*s1.x*9.0+s1.y*s1.y*260.0));
  vec2 k1=d-vec2(0.13,-0.335),k2=d-vec2(-0.08,-0.34),k3=d-vec2(0.27,-0.31);
  col=mix(col,0.45+0.75*uColA,0.55*floorAmt*exp(-(k1.x*k1.x*60.0+k1.y*k1.y*900.0)));
  col=mix(col,0.45+0.75*uColB,0.50*floorAmt*exp(-(k2.x*k2.x*70.0+k2.y*k2.y*1100.0)));
  col=mix(col,0.45+0.75*uColC,0.45*floorAmt*exp(-(k3.x*k3.x*110.0+k3.y*k3.y*1300.0)));
  gl_FragColor=vec4(uScreen>0.5?toDisplay(col,uAmbient):col,1.0);
}
`

export const GLASS_VERT = /* glsl */ `
uniform float uTime,uPointerAmt;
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
  vec3 pd=normalize(uPointer+vec3(1e-4));
  d+=uPointerAmt*0.24*exp(-7.0*(1.0-dot(p,pd)));
  return d;
}
vec3 displaced(vec3 n){return n*(1.0+disp(n));}
void main(){
  // The normal comes from two neighbours on the displaced surface, so no normal attribute is needed.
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
uniform float uTime,uAspect,uRefr,uAmbient;
uniform vec3 uColA,uColB,uColC;
varying vec3 vWorldPos,vNormal;
varying float vDisp;
${NOISE}
${OUTPUT}
// A procedural studio: bright above, dark floor, one dark bar and three coloured lights.
// On white, it is the dark reflections that draw the silhouette.
vec3 env(vec3 d){
  vec3 c=mix(vec3(0.05,0.07,0.09),vec3(0.82),smoothstep(-0.12,0.22,d.y+0.2*d.z));
  c*=1.0-0.75*smoothstep(0.05,0.0,abs(d.y-0.42)-0.035);
  vec2 q=d.xz/max(d.y,1e-3);
  float box=step(0.0,d.y)*smoothstep(0.95,0.8,abs(q.x-0.15))*smoothstep(0.42,0.3,abs(q.y+0.35));
  c+=vec3(0.3)*box;
  c=mix(c,uColA,0.55*pow(max(dot(d,normalize(vec3(-0.85,0.25,0.45))),0.0),10.0));
  c=mix(c,uColB,0.55*pow(max(dot(d,normalize(vec3(0.9,-0.15,0.35))),0.0),8.0));
  c=mix(c,uColC,0.45*pow(max(dot(d,normalize(vec3(0.1,-1.0,0.25))),0.0),5.0));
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
  const int STEPS=8;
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
  refr*=mix(vec3(1.0),vec3(0.30,0.46,0.44),0.04+0.92*pow(1.0-ndv,2.6));

  vec3 R=reflect(-V,N);
  vec3 refl=env(R);
  // thin-film interference
  vec3 film=0.5+0.5*cos(6.28318*(vec3(0.0,0.33,0.67)+1.5*ndv+vDisp*1.3+uTime*0.015));
  refl*=mix(vec3(1.0),film*1.5,0.6);

  float F=0.035+0.965*pow(1.0-ndv,5.0);
  vec3 col=refr*(1.0-F)+refl*(F+0.03);
  vec2 hq=R.xz/max(R.y,1e-3);
  col+=vec3(0.75)*step(0.0,R.y)*smoothstep(0.95,0.85,abs(hq.x-0.15))*smoothstep(0.42,0.36,abs(hq.y+0.35));
  gl_FragColor=vec4(toDisplay(col,uAmbient),1.0);
}
`
