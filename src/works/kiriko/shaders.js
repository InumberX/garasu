// GLSL for KIRIKO. Everything is procedural: no textures, no models.
// The hash function is from Hash without Sine (MIT); see THIRD_PARTY_NOTICES.md.

export const FULLSCREEN_VERT = /* glsl */ `
varying vec2 vUv;
void main(){
  vUv=position.xy*0.5+0.5;
  gl_Position=vec4(position.xy,0.0,1.0);
}
`

// One frame, drawn straight to the canvas: the cup is found by sphere tracing a signed distance
// field, and each ray follows one path through the glass (in, across, out, across the inside of
// the cup, and through the far wall) before it looks up the room.
export const KIRIKO_FRAG = /* glsl */ `
precision highp float;
uniform vec2 uRes;
uniform vec3 uCamPos;
uniform mat3 uCamRot;
uniform float uFocal;
uniform vec2 uOffset;
uniform float uSpin;
// the pattern being cut (uCut) over the one before it (uPrev), as uMix goes from 0 to 1
uniform int uCut;
uniform int uPrev;
uniform float uMix;
uniform vec3 uTint;
uniform float uFade;
uniform float uTime;
varying vec2 vUv;

#define PI 3.14159265
#define TAU 6.28318531

// ── the cup, in units of its height
const float H=1.0;
const float RB=0.54;       // outer radius at the foot
const float RT=0.64;       // outer radius at the rim
const float WALL=0.055;
const float BASE=0.2;      // the thick base
const float LAYER=0.0035;  // the coloured glass cased over the clear
const float SLOPE=0.85;    // the cutting wheel's V: depth per unit of distance from the groove
const float BAND0=0.17;    // the cut band, between two horizontal lines
const float BAND1=0.86;
const float IOR=1.52;
const float DISPERSION=0.022;

const vec3 LIGHT=normalize(vec3(-0.5,0.78,-0.55)); // towards the key light
const vec3 CLEAR=vec3(0.06,0.025,0.035);           // the clear glass, a faint green, per unit

// a V-groove's profile, its edges and its floor rounded a little as polishing leaves them
float vee(float x){
  const float k=0.0025;
  return x>k?x:(x>-k?(x+k)*(x+k)/(4.0*k):0.0);
}

float smax(float a,float b,float k){
  float h=max(k-abs(a-b),0.0)/k;
  return max(a,b)+h*h*k*0.25;
}

// ── patterns. Each takes a point in cells and returns the distance to its nearest groove line,
// in cells, and that groove's half width (as a fraction of the pattern's widest groove) in w.

// 麻の葉: a triangular lattice, and in every triangle the lines from its centre to its corners
float distSegment(vec2 p,vec2 a,vec2 b){
  vec2 pa=p-a;
  vec2 ba=b-a;
  return length(pa-ba*clamp(dot(pa,ba)/dot(ba,ba),0.0,1.0));
}
float asanoha(vec2 p,out float w){
  const float S3=1.7320508;
  vec2 q=vec2(p.x-p.y/S3,p.y*2.0/S3);
  vec2 c=floor(q);
  vec2 f=q-c;
  vec2 a;vec2 b;vec2 d;
  if(f.x+f.y<1.0){a=c;b=c+vec2(1.0,0.0);d=c+vec2(0.0,1.0);}
  else{a=c+vec2(1.0,0.0);b=c+vec2(0.0,1.0);d=c+vec2(1.0,1.0);}
  a=vec2(a.x+a.y*0.5,a.y*S3*0.5);
  b=vec2(b.x+b.y*0.5,b.y*S3*0.5);
  d=vec2(d.x+d.y*0.5,d.y*S3*0.5);
  vec2 m=(a+b+d)/3.0;
  float edge=min(min(distSegment(p,a,b),distSegment(p,b,d)),distSegment(p,d,a));
  float spoke=min(min(distSegment(p,m,a),distSegment(p,m,b)),distSegment(p,m,d));
  w=edge<spoke?1.0:0.75;
  return min(edge,spoke);
}

// 七宝: circles on a square lattice, each one overlapping its four neighbours by a petal
float shippo(vec2 p,out float w){
  vec2 c=floor(p);
  float r=0.70710678;
  float d=1e3;
  for(int j=0;j<2;j++)for(int i=0;i<2;i++){
    d=min(d,abs(length(p-c-vec2(float(i),float(j)))-r));
  }
  // a short cross where four circles meet, as the wheel leaves one
  vec2 h=abs(p-c-0.5);
  float cross=min(h.x,h.y)+max(max(h.x,h.y)-0.12,0.0);
  w=d<cross?1.0:0.6;
  return min(d,cross);
}

// 菊繋ぎ: chrysanthemums in a diagonal lattice, each a burst of fine rays that meets its
// neighbours along the lattice's lines
float kiku(vec2 p,out float w){
  vec2 r=vec2(p.x+p.y,p.x-p.y)*0.5;
  vec2 c=floor(r+0.5);
  vec2 centre=vec2(c.x+c.y,c.x-c.y);
  vec2 q=p-centre;
  // the lattice's lines: the edges of this flower's diamond
  float lat=(1.0-abs(q.x)-abs(q.y))*0.70710678;
  // sixteen rays: fold the point into the first sixteenth but one, between 0 and 45 degrees,
  // where two rays lie, at 11.25 and 33.75 degrees
  vec2 f=abs(q);
  if(f.y>f.x)f=f.yx;
  float ray=min(abs(dot(f,vec2(-0.19509032,0.98078528))),abs(dot(f,vec2(-0.55557023,0.83146961))));
  float l=length(q);
  // the rays narrow towards the flower's heart
  float rw=0.5*smoothstep(0.0,0.45,l);
  float centreDisc=max(l-0.07,0.0);
  if(lat<ray){w=1.0;return lat;}
  if(centreDisc<ray){w=0.7;return centreDisc;}
  w=rw;
  return ray;
}

// the pattern's distance in world units, and its groove half width
float pattern(int id,vec2 cell,float size,out float w){
  float d;
  if(id==0)d=kiku(cell,w);
  else if(id==1)d=asanoha(cell*(9.0/14.0),w)*(14.0/9.0);
  else d=shippo(cell,w);
  return d*size;
}

// The groove depth cut into the side at angle a (0..1 around) and height y.
float sideGroove(float a,float y){
  if(y<BAND0-0.03||y>BAND1+0.03)return 0.0;
  // the two horizontal lines that close the band
  float band=min(abs(y-BAND0),abs(y-BAND1));
  float g=SLOPE*vee(0.018-band);
  if(y<BAND0||y>BAND1)return g;
  float n=14.0;
  float size=TAU*(RB+RT)*0.5/n;
  vec2 cell=vec2(a*n,(y-BAND0)/size);
  // the wheel goes once round the cup, cutting the new pattern as it passes
  float sweep=clamp((uMix*1.25-a)*4.0,0.0,1.0);
  float w;
  float half_=0.024;
  float cur=0.0;
  if(sweep>0.0){
    float dc=pattern(uCut,cell,size,w);
    cur=SLOPE*vee(half_*w-dc)*sweep;
  }
  float prev=0.0;
  if(sweep<1.0){
    float dp=pattern(uPrev,cell,size,w);
    prev=SLOPE*vee(half_*w-dp)*(1.0-sweep);
  }
  return max(g,max(cur,prev));
}

// The star cut into the foot (底菊), seen through the bottom of the cup.
float footGroove(vec2 xz){
  float r=length(xz);
  if(r>RB-0.035)return 0.0;
  float a=atan(xz.y,xz.x);
  float step=TAU/24.0;
  float ra=(floor(a/step)+0.5)*step;
  float d=r*abs(sin(a-ra));
  float half_=0.004+r*0.05;
  float rim=abs(r-(RB-0.06));
  return SLOPE*max(vee(half_-d)*smoothstep(0.0,0.05,r),vee(0.012-rim));
}

// The cup's cross-section, as a 2D distance in (radius, height).
float section(float r,float y){
  float k=(RT-RB)/H;
  float sc=inversesqrt(1.0+k*k);
  float side=(r-(RB+k*y))*sc;
  float outer=smax(side,-y,0.04);
  outer=smax(outer,y-H,0.012);
  float inner=smax((r-(RB-WALL+k*y))*sc,BASE-y,0.16);
  return smax(outer,-inner,0.014);
}

vec3 toCup(vec3 p){
  float c=cos(uSpin);
  float s=sin(uSpin);
  return vec3(c*p.x-s*p.z,p.y,s*p.x+c*p.z);
}

// whether a point on the surface is on the outside of the cup, where the colour is cased
bool cased(vec3 p){
  p=toCup(p);
  return length(p.xz)-(RB+(RT-RB)/H*p.y)>-WALL*0.5||p.y<BASE*0.5;
}

// the distance to the cup; cut is how deep the grooves are at p
float cup(vec3 p,out float cut){
  p=toCup(p);
  float r=length(p.xz);
  float d=section(r,p.y);
  cut=0.0;
  if(d<0.03){
    float k=(RT-RB)/H;
    float side=r-(RB+k*p.y);
    if(side>-WALL*0.5&&p.y>0.02){
      float a=atan(p.z,p.x)/TAU+0.5;
      cut=sideGroove(a,p.y)*smoothstep(-WALL*0.5,-WALL*0.3,side);
    }else if(p.y<BASE*0.5){
      cut=footGroove(p.xz)*smoothstep(BASE*0.5,BASE*0.3,p.y);
    }
  }
  return d+cut;
}
float cup(vec3 p){
  float c;
  return cup(p,c);
}

vec3 cupNormal(vec3 p){
  const vec2 e=vec2(1.0,-1.0)*0.0009;
  return normalize(e.xyy*cup(p+e.xyy)+e.yyx*cup(p+e.yyx)+e.yxy*cup(p+e.yxy)+e.xxx*cup(p+e.xxx));
}

// the bounding cylinder, as the range of t along the ray inside it
vec2 bounds(vec3 ro,vec3 rd){
  float R=RT+0.02;
  float a=dot(rd.xz,rd.xz);
  float b=dot(ro.xz,rd.xz);
  float c=dot(ro.xz,ro.xz)-R*R;
  float h=b*b-a*c;
  if(h<0.0)return vec2(1.0,-1.0);
  h=sqrt(h);
  vec2 t=vec2(-b-h,-b+h)/max(a,1e-6);
  float y0=(-0.01-ro.y)/rd.y;
  float y1=(H+0.01-ro.y)/rd.y;
  vec2 ty=vec2(min(y0,y1),max(y0,y1));
  return vec2(max(max(t.x,ty.x),0.0),min(t.y,ty.y));
}

// ── the room: a white table under a softbox, a pale wall beyond, and two black cards that give
// the cut facets something dark to show
float softbox(vec3 d,vec3 centre,vec2 size){
  vec3 x=normalize(cross(centre,vec3(0.0,1.0,0.0)));
  vec3 y=cross(x,centre);
  float f=dot(d,centre);
  if(f<=0.0)return 0.0;
  vec2 q=vec2(dot(d,x),dot(d,y))/f;
  vec2 e=smoothstep(size,size*0.8,abs(q));
  return e.x*e.y;
}

// the wall behind the table, as the camera sees it past the cup
vec3 backdrop(vec3 d){
  return mix(vec3(0.70,0.71,0.73),vec3(0.93,0.93,0.92),smoothstep(-0.1,0.5,d.y));
}

// the room as the glass reflects and refracts it, lights and cards included
vec3 sky(vec3 d){
  vec3 c=backdrop(d);
  c+=vec3(1.0,0.97,0.92)*7.0*softbox(d,LIGHT,vec2(0.34,0.24));
  c+=vec3(0.9,0.95,1.0)*2.2*softbox(d,normalize(vec3(0.95,0.25,0.1)),vec2(0.12,0.55));
  c*=1.0-0.92*softbox(d,normalize(vec3(-0.9,0.12,0.35)),vec2(0.35,0.5));
  c*=1.0-0.85*softbox(d,normalize(vec3(0.3,0.15,-0.95)),vec2(0.25,0.35));
  return c;
}

// A rough shadow for the table as the glass sees it: tinted where the light came through the cup.
vec3 tableColour(vec3 p){
  float r=length(p.xz);
  vec3 albedo=vec3(0.86,0.85,0.83);
  // the table falls away into the room
  float fall=exp(-r*r*0.018);
  // the cup's shadow along the light
  float t=clamp(-dot(p.xz,LIGHT.xz)/dot(LIGHT.xz,LIGHT.xz),0.0,H/LIGHT.y);
  vec3 c=p+LIGHT*t;
  float inside=smoothstep(RT+0.05,RB-0.08,length(c.xz));
  vec3 light=mix(vec3(1.0),uTint*uTint*0.9+0.08,inside);
  float diffuse=LIGHT.y;
  float contact=1.0-0.35*exp(-max(r-RB,0.0)*14.0)*step(RB*0.9,r);
  return albedo*(0.32+0.95*diffuse*light)*contact*fall;
}

vec3 env(vec3 o,vec3 d){
  if(d.y<-0.002){
    float t=-o.y/d.y;
    vec3 p=o+d*t;
    vec3 table=tableColour(p);
    // the far table fades into the wall
    return mix(table,sky(vec3(d.x,0.0,d.z)),smoothstep(10.0,22.0,t));
  }
  return sky(d);
}

float fresnel(float cosi,float eta){
  float r0=(1.0-eta)/(1.0+eta);
  r0*=r0;
  return r0+(1.0-r0)*pow(1.0-cosi,5.0);
}

// Follows a ray through the cup. Returns the light gathered by reflections in acc (when gather is
// set) and leaves o and d (three directions, one per colour) where the ray left the cup, with
// what survived of it in thru.
void trace(inout vec3 o,inout vec3 d,inout vec3 dR,inout vec3 dB,
           out vec3 thru,out vec3 acc,bool gather,out bool hitCup){
  // the camera's rays may be turned back by the cut facets more often than the light's
  int events=gather?7:5;
  thru=vec3(1.0);
  acc=vec3(0.0);
  hitCup=false;
  bool inGlass=false;
  for(int event=0;event<7;event++){
    // Out of surfaces: a ray still inside the glass leaves in the direction it is going, as if
    // it got out where it is. Only rays the cut facets keep turning back get this far.
    if(event>=events)return;
    float cut=0.0;
    if(!inGlass){
      vec2 b=bounds(o,d);
      if(b.x>b.y)return;
      float t=b.x;
      bool hit=false;
      for(int i=0;i<90;i++){
        float s=cup(o+d*t);
        if(s<0.0006){hit=true;break;}
        // the grooves steepen the field near the surface, so step shorter there
        t+=s<0.03?s*0.6:s;
        if(t>b.y)break;
      }
      if(!hit)return;
      hitCup=true;
      o+=d*t;
      cup(o,cut);
      vec3 n=cupNormal(o);
      float cosi=max(dot(-d,n),0.0);
      float f=fresnel(cosi,1.0/IOR);
      if(gather)acc+=thru*f*env(o,reflect(d,n));
      thru*=1.0-f;
      d=refract(d,n,1.0/IOR);
      dR=refract(dR,n,1.0/(IOR-DISPERSION));
      dB=refract(dB,n,1.0/(IOR+DISPERSION));
      // through the cased colour, unless the wheel cut through it here
      float layer=max(LAYER-cut,0.0);
      vec3 cosT=vec3(max(abs(dot(dR,n)),0.2),max(abs(dot(d,n)),0.2),max(abs(dot(dB,n)),0.2));
      if(cased(o))thru*=pow(uTint,vec3(layer/0.0035)/cosT);
      o-=n*0.002;
      inGlass=true;
    }else{
      float t=0.0;
      for(int i=0;i<48;i++){
        float s=cup(o+d*t);
        if(s>-0.0006)break;
        t+=max(-s*0.8,0.0008);
      }
      o+=d*t;
      thru*=exp(-CLEAR*t);
      cup(o,cut);
      vec3 n=cupNormal(o);
      vec3 out_=refract(d,-n,IOR);
      if(dot(out_,out_)<0.5){
        // total internal reflection: the cut facets send the light back into the glass
        d=reflect(d,-n);
        dR=reflect(dR,-n);
        dB=reflect(dB,-n);
        o-=n*0.002;
        continue;
      }
      float cosi=max(dot(d,n),0.0);
      float f=fresnel(cosi,IOR);
      if(gather)acc+=thru*f*0.6*env(o,reflect(d,-n));
      thru*=1.0-f;
      float layer=max(LAYER-cut,0.0);
      if(cased(o))thru*=pow(uTint,vec3(layer/0.0035)/max(abs(dot(out_,n)),0.2));
      d=out_;
      vec3 r=refract(dR,-n,IOR-DISPERSION);
      dR=dot(r,r)<0.5?d:r;
      r=refract(dB,-n,IOR+DISPERSION);
      dB=dot(r,r)<0.5?d:r;
      o+=n*0.002;
      inGlass=false;
    }
  }
}

vec3 envSplit(vec3 o,vec3 d,vec3 dR,vec3 dB){
  return vec3(env(o,dR).r,env(o,d).g,env(o,dB).b);
}

// the table as the camera sees it, with the light that came through the cup
vec3 table(vec3 p){
  vec3 o=p+vec3(0.0,0.0005,0.0);
  vec3 d=LIGHT;
  vec3 dR=d;
  vec3 dB=d;
  vec3 thru;
  vec3 acc;
  bool hitCup;
  trace(o,d,dR,dB,thru,acc,false,hitCup);
  vec3 light=vec3(1.0);
  if(hitCup){
    // how much of the softbox each colour still sees, after the glass bent it
    float w=0.035;
    vec3 aim=vec3(dot(dR,LIGHT),dot(d,LIGHT),dot(dB,LIGHT));
    light=thru*smoothstep(1.0-w*2.6,1.0-w*0.3,aim)*1.3;
  }
  float r=length(p.xz);
  vec3 albedo=vec3(0.86,0.85,0.83);
  float fall=exp(-r*r*0.018);
  float contact=1.0-0.4*exp(-max(r-RB,0.0)*16.0);
  return albedo*(0.26+1.05*LIGHT.y*light)*contact*fall;
}

vec3 aces(vec3 x){
  return clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14),0.0,1.0);
}

// Hash without Sine — David Hoskins (MIT)
float hash12(vec2 p){
  vec3 q=fract(vec3(p.xyx)*vec3(0.1031,0.1030,0.0973));
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}

void main(){
  vec2 frag=gl_FragCoord.xy;
  vec2 uv=(frag-0.5*uRes-uOffset*uRes)/uRes.y;
  vec3 rd=normalize(uCamRot*vec3(uv,-uFocal));
  vec3 ro=uCamPos;

  vec3 o=ro;
  vec3 d=rd;
  vec3 dR=rd;
  vec3 dB=rd;
  vec3 thru;
  vec3 acc;
  bool hitCup;
  trace(o,d,dR,dB,thru,acc,true,hitCup);
  vec3 col;
  if(!hitCup){
    if(rd.y<0.0){
      float t=-ro.y/rd.y;
      vec3 p=ro+rd*t;
      col=mix(table(p),backdrop(vec3(rd.x,0.0,rd.z)),smoothstep(10.0,22.0,t));
    }else col=backdrop(rd);
  }else{
    col=acc+thru*envSplit(o,d,dR,dB);
  }

  col=aces(col*1.05);
  col=pow(col,vec3(1.0/2.2));
  vec2 q=frag/uRes;
  col*=0.86+0.14*pow(16.0*q.x*q.y*(1.0-q.x)*(1.0-q.y),0.2);
  col+=(hash12(frag+fract(uTime)*97.0)-0.5)/255.0;
  gl_FragColor=vec4(col*uFade,1.0);
}
`
