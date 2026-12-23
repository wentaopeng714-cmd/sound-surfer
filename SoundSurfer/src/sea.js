// s is centreline arclength in metres. World up is +Y. Angles in the surface
// API are radians, positive toward the upper (right-hand) wall.
import {Vector3 as V} from 'three';
export const PI=Math.PI, TAU=PI*2, D=PI/180;
export const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export const mix=(a,b,t)=>a+(b-a)*t;
export function smooth(a,b,x) {const v=clamp((x-a)/(b-a),0,1);return v*v*(3-2*v)}
const pulse=(x,a,b,c,d)=>smooth(a,b,x)*(1-smooth(c,d,x));
const {cos,sin}=Math;

// Integrate the unit tangent, not the chord length along -Z. Two straight
// reaches let the rider travel ballistically in world space over each gap.
function heading(s) {
  const b=s/7.5;
  const still=pulse(b,28.3,31.2,37.1,39.7)+pulse(b,60.2,63.1,69.2,71.8)+pulse(b,73.5,77,89,94);
  return (1-still)*(.184*sin(s*.043+.22)+.108*sin(s*.086-.5)+.276*sin(s*.069)*pulse(b,37,41,51,56));
}
const knots=[];
for(let i=0,x=0,z=0;i<4200;i++){
  const a=heading((i+.5)*.25-90);
  knots.push([x,z]);
  x+=sin(a)*.25; z-=cos(a)*.25;
}
export function path(s) {
  const u=clamp((s+90)*4,0,knots.length-1.001),i=Math.floor(u),f=u-i,a=heading(s);
  return {x:mix(knots[i][0],knots[i+1][0],f),z:mix(knots[i][1],knots[i+1][1],f),c:cos(a),d:sin(a)};
}
export const quiet={low:0,mid:0,high:0};
export function row(s,t=0,music=quiet,title=false){
  const b=s/7.5, p=path(s), low=music.low;
  const ring=pulse(b,75.4,79.3,89.3,93);
  const pipe=pulse(b,20.3,25.4,28,31.86)+pulse(b,55.3,58.5,61,63.82)+pulse(b,66.5,70,71.8,74.9);
  const jump=pulse(b,29,31.6,36.5,39)+pulse(b,61.3,63.5,66.4,68.9);
  const ease=smooth(0,8,b);
  let k=mix(.35,.715+.115*sin(s*.048)+.063*sin(s*.145-t*.39),ease);
  k=mix(mix(mix(k,.96,pipe),.536,jump),1,ring);
  let r=mix(7.15+.66*sin(s*.062-t*.25)+.38*sin(s*.138+t*.38)+.16*low,6.42+.14*sin(s*.093)+.13*low,ring);
  let y=.88*sin(s*.104-t*.64)+.4*sin(s*.195+t*.43)+1.14*sin(s*.048)+low*.19;
  y=mix(y,.16*sin(s*.121+t*.32)+low*.09,ring);
  let lip=1.91+.31*sin(s*.091-t*.36)+.205*cos(s*.154+t*.59)+.09*low;
  lip+=.59*pulse(b,9,14,19,23)+.61*pulse(b,38,41,52,56);
  lip=mix(mix(lip,4.07+.23*cos(s*.16),pipe),1.75+.07*sin(s*.14),jump);
  lip=mix(Math.max(1.88,lip),PI*1.5,ring);
  let left=mix(-2.85+.15*sin(s*.08),-PI/2,Math.max(pipe,ring));
  let roll=mix((.105*sin(s*.075-t*.33)+.079*cos(s*.171+t*.42))*(1-jump),0,ring);
  let cross=(1-Math.max(ring,pipe));
  if(title){
    const crown=pulse(s,-3,17,26,57);
    k=.63+.36*crown+.04*sin(.14*s-.22*t);
    r=7.25+.65*sin(s*.098-.31*t);
    lip=1.67+2.34*crown+.24*sin(s*.167-.37*t)+.35*sin(s*.094-.165*t);
    y=.68*sin(.09*s-.41*t)+.57*sin(.155*s+.38*t)-.6;
    left=-3.02; cross=1-.43*crown; roll=-.118+.073*sin(.158*s+.38*t);
  }
  const amp=.038+.034*music.mid+.019*music.high;
  return {...p,s,k,r,y,lip,left,roll,cross,ring,amp,t};
}
// This section is mirrored exactly by seaPoint() in GLSL. The CPU supplies
// each mesh row's path and envelope via one floating point texture.
export function point(q,a,out=new V()){
  const {x,z,c,d,k,r,y,roll,cross,s,t,amp}=q;
  const K=mix(k,.207,cross*smooth(.03,1.75,-a)), u=K*a+roll;
  const relief=amp*(.69*sin(13*a+s*.85-t*2.13)+.31*sin(24*a+s*1.17+t*1.4));
  const dx=r/K*(sin(u)-sin(roll))-relief*sin(u);
  const lift=cross*smooth(.36,2.8,-a)*(2.1*sin(s*.15+a*1.29-t*.54)+1.5*sin(s*.07-t*.31));
  return out.set(x+c*dx, y+r/K*(cos(roll)-cos(u))+relief*cos(u)+lift,z+d*dx);
}
export function frame(s,a,t,music=quiet,title=false) {
  const q=row(s,t,music,title),p=point(q,a);
  const front=point(row(s+.055,t,music,title),a),back=point(row(s-.055,t,music,title),a);
  const along=front.clone().sub(back).multiplyScalar(1/.11);
  const across=point(q,a+.003).sub(point(q,a-.003)).multiplyScalar(1/.006);
  const right=across.clone().normalize(), normal=new V().crossVectors(across,along).normalize();
  const dir=new V().crossVectors(normal,right).normalize();
  const bend=front.add(back).addScaledVector(p,-2).dot(normal)/(.055*.055*along.lengthSq());
  return {p,along,across,right,normal,dir,bend,q};
}
export const oceanGLSL=`
uniform float clock;
uniform sampler2D rows;
const float PI=3.14159265;
struct Station { vec4 p; vec4 v; vec4 w; vec4 a; };
Station section(float index){
  int i=int(index+0.5);
  return Station(texelFetch(rows,ivec2(0,i),0),texelFetch(rows,ivec2(1,i),0),
                 texelFetch(rows,ivec2(2,i),0),texelFetch(rows,ivec2(3,i),0));
}
vec3 seaPoint(Station q,float a,float height){
  float K=mix(q.v.y,.207,q.w.z*smoothstep(.03,1.75,-a));
  float u=K*a+q.w.x;
  float s=q.v.x;
  float relief=q.w.w*(.69*sin(13.*a+s*.85-clock*2.13)+.31*sin(24.*a+s*1.17+clock*1.4))+height;
  float dx=q.v.z/K*(sin(u)-sin(q.w.x))-relief*sin(u);
  float lift=q.w.z*smoothstep(.36,2.8,-a)*(2.1*sin(s*.15+a*1.29-clock*.54)+1.5*sin(s*.07-clock*.31));
  return vec3(q.p.x+q.p.z*dx,q.v.w+q.v.z/K*(cos(q.w.x)-cos(u))+relief*cos(u)+lift,q.p.y+q.p.w*dx);
}
`;
