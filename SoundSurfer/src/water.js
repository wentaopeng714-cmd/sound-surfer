import * as T from 'three';
import {oceanGLSL,row,point,TAU,D,smooth,mix,clamp} from './sea.js';
import {gates,nearest,errAngle,slit} from './game.js';

const shared=`
uniform float distanceS, growth, endFade, glitter, combo, hitAge, hitA, hitS, arrival;
uniform float angle, highChoice, drift, quality, heat, portrait;
uniform vec3 bands;
varying vec4 vData;
varying vec4 vExtra;
varying vec3 vWorld;
const float Tau=6.283185307;
`;
const baseVert=oceanGLSL+shared+`
void main() {
 Station q=section(position.x);
 float a=mix(q.a.x,q.a.y,position.y);
 vec3 p=seaPoint(q,a,0.);
 vWorld=p;
 vData=vec4(q.v.x,a,q.a.x,q.a.y);
 vExtra=vec4(q.w.y,q.v.y,q.v.z,position.y);
 gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`;
const baseFrag=shared+`
uniform float clock;
uniform vec4 ridges[6]; // s; centre angle; tolerance; skew in metres
uniform vec3 rewards[6]; // high, lift, intensity
uniform vec2 guidance;
float sq(float x){return x*x;}
float bell(float x){return exp2(-x*x);}
float satur(float x){return clamp(x,0.,1.);}
float wrap(float a){return a-Tau*floor(a/Tau+.5);}
// Band-limited filaments. Leave some energy even above the pixel frequency.
float strand(float x,float width,float d){
 float w=abs(fract(x+.5)-.5);
 float f=max(.001,d*.55);
 return (1.-smoothstep(max(0.,width-f),width+f,w))*min(1.,(width+.006)/f)*(.96-.67*smoothstep(.32,1.08,d));
}
float thread(float x,float w){return strand(x,w,fwidth(x));}
void main(){
 float s=vData.x, a=vData.y, ds=s-distanceS, width=vData.w-vData.z;
 float ring=vExtra.x;
 float x=wrap(a-angle);
 float da=x*vExtra.z;
 float dist=distance(cameraPosition,vWorld);
 float fog=exp2(-.00086*dist*dist);
 float gend=1.-smoothstep(700.,755.,s);
 float body=smoothstep(-.15,.03,growth-abs(da)*.015-max(ds,0.)*.0065);
 float e=mix(smoothstep(0.,.17,a-vData.z)*smoothstep(.0,.049,vData.w-a),1.,ring);
 float rphase=.47*sin(3.*a+s*.111-clock*.58)+.38*sin(6.*a-s*.05+clock*.32);
 float u=(a+.048*sin(3.*a+.12*s-clock*.69)+.014*sin(8.*a-.15*s-clock*.46)+.005*sin(19.*a+s*.209-clock*.31))/Tau;
 u+=ring*.025*sin(.103*s-clock*.67+sin(a*2.)*.4);
 float band=u*39.+.24*sin(a*7.-s*.058+clock*.38);
 float flow=s*.29-clock*3.3;
 float spark=sin(51.*a+flow)+sin(103.*a-.12*s-clock*1.2)+sin(187.*a+.21*s+clock*.46);
 float group=.5+.5*cos(band*1.53+sin(a*7.+clock*.5));
 float filament=.44+.30*sin(17.*a-s*.13)+.24*cos(23.*a+.101*s+clock*.37);
 float oc=.44+.48*smoothstep(-.44,1.,rphase)+.24*group;
 float wave=bell(2.45*(cos(4.*a+s*.091-clock*.5)+.3*sin(9.*a-s*.165)+.2));
 float wave2=bell(3.85*(sin(a*2.+s*.074+clock*.8)-.31));
 float lip=mix(bell((vData.w-a)*6.),0.,ring);
 float veins=thread(u*148.,.031)*(.23+.29*group);
 float wires=thread(u*372.+.28*sin(9.*a+flow*.1),.044)*(.26+.28*filament);
 float fine=thread(u*884.+.31*sin(14.*a-s*.043+clock*.32),.055);
 float micro=thread(u*1854.+.19*sin(band*.81),.047);
 float hair=(fine*.30+micro*.19)*(.59+.41*quality+.57*bands.y);
 float ribbon=thread(u*62.+.21*sin(9.*a-s*.094-clock*.47),.009);
 float strokes=veins+wires+hair+ribbon*(.4+.35*wave);
 float glint=pow(satur(.5+.166*spark),5.);
 float crest=bell((a-1.44-.48*sin(.08*s-clock*.4))*2.4);
 float sheen=(.12+.63*wave+.16*wave2+.58*lip+.25*crest)*(.69+.4*group);
 float speed=.36*bell(sin(1.5*a+s*.216-clock*2.87)*8.)*bell(ds*.07);
 // A single band travels away from the board with each scored kick.
 float waveFront=bell((ds+1.0-heat*18.)*1.22)*bell(da*.13)*glitter;
 float pulse=1.+.13*bands.x+speed+.29*glitter+.87*waveFront;
 float dark=.31+.44*wave2+.42*group*filament;
 float l=strokes*(.165+sheen*1.6+glint*1.39)*oc*pulse*dark;
 l+=thread(u*103.+.1*sin(a*11.+s*.2),.015)*(.16+.4*wave+.13*filament)*(.2+group);
 l+=.006*sheen+.005*wave2+.013*wave*filament+.023*lip;
 l+=thread(u*89.+rphase,.014)*bell((spark-1.66)*2.1)*.85;
 float deep=1.-smoothstep(0.,.45,abs(a));
 vec3 col=vec3(.0039,.0065,.0081)+vec3(.005,.009,.011)*oc;
 vec3 silver=mix(vec3(.73,.81,.84),vec3(.88,.95,.97),filament);
 col+=silver*l;
 col+=vec3(.058,.119,.107)*(wave2*.11+.3*crest+lip*.60)*(.21+strokes*1.6);
 // Darken the thin contact patch without painting a disk under the rider.
 col*=1.-.83*bell(da*1.88)*bell(ds*.98)*arrival;
 float shade=1.-.40*bell(ds*.37)*bell(da*.44);
 col*=shade;
 col*=1.-.43*bell((da+1.)*.65)*bell(ds*.225);
 // A travelling band of light runs around the inner surface of the ring.
 float radial=ds*.22+wrap(a)*2.-clock*1.61;
 col+=ring*vec3(.35,.63,.66)*bell(sin(radial*.5)*12.)*(.02+strokes*.28);
 float p=distance(vec2(s,wrap(a-hitA)*7.),vec2(hitS,0.));
 float shock=bell((p-14.*hitAge)*3.6)*exp(-hitAge*3.1);
 col+=vec3(.42,.93,.86)*shock*(strokes+.53)+vec3(.14,.42,.39)*waveFront*.21;
 // Whisper-thin path on the actual face. It leads to the nearest branch.
 float t=clamp(ds/max(1.,guidance.x),0.,1.);
 float guide=wrap(a-angle-guidance.y*smoothstep(-.3,1.05,t));
 float path=bell(guide*67.)*smoothstep(-.35,1.,ds)*(1.-smoothstep(.69,.99,t));
 float glittering=.52+.48*cos(3.*ds-clock*11.);
 col+=mix(vec3(.34,.92,.82),vec3(1.,.64,.2),highChoice)*path*(.24+glittering*.45+strokes*.67)*smoothstep(0.,1.3,guidance.x);
 float off=bell((da-drift*.66)*5.)*bell((ds-1.)*.45)*abs(drift);
 col+=vec3(.55,.93,.87)*off*(.6+.3*cos(ds*2.-clock*8.));
 // Physical skew and width are shared with Ride.judge() in game.js.
 for(int i=0;i<6;i++){
   vec4 g=ridges[i];float dsG=s-g.x;
   if(abs(dsG)>6.||rewards[i].z<.001)continue;
   float d=wrap(a-g.y)/g.z;
   float v=(dsG-clamp(d,-1.,1.)*g.w);
   float side=abs(d);
   float feather=1.-smoothstep(.73,1.08,side);
   float cap=1.-smoothstep(.62,1.08,abs(dsG)*.394);
   float high=rewards[i].x,lift=rewards[i].y;
   vec3 tint=mix(vec3(.23,1.,.83),vec3(1.,.53,.115),high);
   vec3 mainColor=mix(tint,vec3(1.),lift*.86);
   float b=bell(v*1.72)*.39+bell(v*6.5)*1.1;
   float strips=thread(d*13.,.083)*(.73+.27*sin(dsG*3.-clock*9.+d*12.));
   float centre=bell(d*19.)*(1.5+.65*bands.x);
   float rail=bell((side-.87)*28.)*.48;
   float cuts=bell((abs(v)-.29)*27.)*.82*feather;
   float spread=(feather+.34*bell(d*.95))*(.088+strips*.7+centre+rail);
   col+=(mainColor*(b*feather+cuts)+tint*(spread*cap+bell(v*.68)*bell(d)*.18))*rewards[i].z;
 }
 float line=bell(da*17.)*(1.-smoothstep(.05,.8,growth));
 float first=1.-smoothstep(.001,.048,abs(da)*.083-growth*2.9);
 col=col*body*first+vec3(.72,.98,1.)*line*(1.-smoothstep(11.,36.,ds));
 float alpha=gend*fog*e*(1.-endFade*.92);
 gl_FragColor=vec4(max(vec3(0.),col*alpha),1.);
}`;
const wireVert=oceanGLSL+shared+`
attribute vec4 seed;
varying vec3 tint;
void main(){
 Station q=section(position.x);
 float s=q.v.x, d=s-distanceS, id=seed.x;
 float kind=seed.w;
 float a=q.a.y-.11+id*.57;
 float h=.075+seed.y*.23;
 float fade=1.-q.w.y;
 float bright=.36;
 float ribbon=sin(.141*s+seed.z*.42+id*4.-clock*.57);
 if(kind<.5){
  a+=.095*ribbon+.036*sin(s*.31+id*10.+clock*.55);
  h+=.63*ribbon*id+.58*id*id;
  bright=(.22+.61*seed.y)*(.71+.29*cos(s*.32-id*26.+clock*.36));
 }else if(kind<1.5){
  a=mix(q.a.x,q.a.y,id);
  h=.09+.24*seed.y+.18*sin(s*.095+seed.z*6.-clock*.76);
  a+=.04*sin(s*.174+seed.y+id*29.-clock*.46);
  bright=.042+.14*pow(max(0.,sin(s*.171+seed.z*11.+clock*.64)),7.);
  fade=1.;
 }else if(kind<2.5){
  a=q.a.y-.88+id*1.25+.37*ribbon;
  h=-(1.24+1.72*seed.y+1.19*sin(s*.078-clock*.44));
  bright=.048+.17*pow(seed.z,4.);
 }else{
  a=q.a.x+.38+id*1.12+.16*ribbon;
  h=1.7+2.24*id+sin(s*.173+seed.y*.47+clock*.4);
  bright=.036+.083*seed.z;
 }
 vec3 p=seaPoint(q,a,h);
 float fog=exp2(-.00071*dot(cameraPosition-p,cameraPosition-p));
 float gate=smoothstep(.25,1.,growth)*(1.-endFade*.9)*(1.-smoothstep(700.,752.,s));
 tint=mix(vec3(.42,.71,.71),vec3(.82,.88,.9),seed.z)*bright*fade*fog*gate;
 gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`;
const wireFrag=`varying vec3 tint;
void main(){gl_FragColor=vec4(tint,1.);}`;
const fleckVert=oceanGLSL+shared+`
uniform float count, px;
varying vec3 tint;
void main(){
 float k=fract(position.x+.004*clock);
 Station q=section(k*count);
 float s=q.v.x;
 float p=position.y,f=position.z,c=fract(f*372.9);
 float age=fract(clock*(.14+c*.43)+f*8.);
 float spread=p*p*(.28+age*1.62);
 float a=mix(q.a.y+(f-.32)*spread,mix(q.a.x,q.a.y,c),q.w.y);
 float h=age*(1.-age)*4.8*spread+c*.26;
 bool scattered=f<.29;
 if(scattered){
  a=mix(q.a.x,q.a.y,c);
  h=.094+p*p*age*2.9;
 }
 if(f>.94){a=c*6.28;h=p*7.;}
 vec3 world=seaPoint(q,a,h);
 world.y+=age*.34;
 vec4 vp=viewMatrix*vec4(world,1.);
 float fog=exp2(-.0012*dot(vp.xyz,vp.xyz));
 float strength=mix(1.,.45,q.w.y)*sin(age*PI)*(.3+1.21*c*c)*(scattered?.67:1.)*(.87+bands.z*1.95);
 float gate=smoothstep(.17,.86,growth)*(1.-endFade*.91)*(1.-smoothstep(719.,752.,s));
 tint=mix(vec3(.49,.93,.88),vec3(1.),p)*fog*strength*gate;
 gl_Position=projectionMatrix*vp;
 gl_PointSize=clamp(px*(.8+f*1.4)*(14./max(-vp.z,1.)),1.,5.);
}`;
const fleckFrag=`varying vec3 tint;void main(){
 vec2 u=(gl_PointCoord-.5)*2.;
 gl_FragColor=vec4(tint*max(0.,1.-dot(u,u)),1.);
}`;
const addObject=(scene,obj,order=0)=>{
 obj.frustumCulled=false;obj.renderOrder=order;scene.add(obj);return obj;
};
function shader(vert,frag,uniforms,solid=false){
 return new T.ShaderMaterial({uniforms,vertexShader:vert,fragmentShader:frag,side:T.DoubleSide,
  transparent:!solid,depthWrite:solid,blending:solid?T.NormalBlending:T.AdditiveBlending});
}
function grid(N,M){
 const pos=[],idx=[];
 for(let i=0;i<N;i++)for(let j=0;j<=M;j++){
  pos.push(i,j/M,0);
  if(i&&j){let k=i*(M+1)+j;idx.push(k-M-2,k-M-1,k,k,k-1,k-M-2)}
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(idx);return g;
}
let rng=12;
function rand(){rng=(rng*16807)%2147483647;return rng/2147483647}
export class Water{
 constructor(scene){
  this.scene=scene;
  const u=this.u={};
  for(const key of ['rows','clock','angle','distanceS','growth','endFade','bands','combo','hitAge','hitA','hitS','arrival','drift','quality','glitter','highChoice','guidance','heat','count','px','ridges','rewards'])u[key]={value:0};
  u.bands.value=new T.Vector3;u.guidance.value=new T.Vector2;
  u.ridges.value=Array.from({length:6},()=>new T.Vector4);
  u.rewards.value=Array.from({length:6},()=>new T.Vector3);
  this.surface=addObject(scene,new T.Mesh(grid(2,1),shader(baseVert,baseFrag,u,true)));
  this.strands=addObject(scene,new T.Line(new T.InstancedBufferGeometry(),shader(wireVert,wireFrag,u)),1);
  this.spray=addObject(scene,new T.Points(new T.BufferGeometry(),shader(fleckVert,fleckFrag,u)),2);
  this.change(2);
 }
 change(level){
  const N=this.N=[222,304,394][level],M=[104,136,168][level];
  this.u.quality.value=level/2;
  const size=N*4*4;
  const tex=this.tex=new T.DataTexture(new Float32Array(size),4,N,T.RGBAFormat,T.FloatType);
  if(this.u.rows.value)this.u.rows.value.dispose();
  this.u.rows.value=tex;this.u.count.value=N-1;
  this.surface.geometry.dispose();this.surface.geometry=grid(N,M);
  const w=this.strands.geometry;w.dispose();
  const pos=[];for(let i=0;i<N;i++)pos.push(i,0,0);
  w.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  const seeds=[];
  for(const [kind,count] of [155,206,149,101].entries())for(let i=0;i<count*(.46+level*.27);i++)seeds.push(rand(),rand(),rand(),kind);
  w.setAttribute('seed',new T.InstancedBufferAttribute(new Float32Array(seeds),4));w.instanceCount=seeds.length/4;
  const dust=[];for(let i=0;i<[3500,7700,13500][level];i++)dust.push(rand(),rand(),rand());
  this.spray.geometry.dispose();this.spray.geometry.setAttribute('position',new T.Float32BufferAttribute(dust,3));
 }
 update(g,t,title,displayS,end,hit,px){
  const u=this.u, N=this.N, data=this.tex.image.data;
  const theta=g.faceAngle*D,mu=g.bands;
  const grow=title?1:smooth(.02,2.98,t);
  u.clock.value=t;u.px.value=px;u.growth.value=grow;u.angle.value=theta;
  u.distanceS.value=displayS;u.endFade.value=end;u.combo.value=g.combo;
  u.bands.value.set(mu.low,mu.mid,mu.high);
  u.heat.value=g.beat%1;
  u.glitter.value=title||g.beat>=93?0:Math.exp(-u.heat.value*3.6)*(Math.floor(g.beat)%4===0?1.13:.72);
  u.arrival.value=1-smooth(.02,1,g.h);
  u.hitAge.value=hit?Math.max(0,t-hit.t):30;u.hitS.value=hit?hit.t*15:-45;u.hitA.value=hit?hit.theta*D:0;
  let j=0;
  if(!title)for(const gate of gates){
   const ds=gate.s-g.s;
   if(ds< -4||ds>62)continue;
   for(const line of gate.lines){
    if(j===6)break;
    const cue=gate===g.next&&ds<16?(.79+.9*u.glitter.value):.91;
    const active=cue*(1-smooth(27,61,ds))*smooth(-4,-.7,ds);
    u.ridges.value[j].set(gate.s,line.angle*D,line.tol*D,line.skew);
    u.rewards.value[j++].set(+line.high,+line.lip,active);
   }
  }
  for(;j<6;j++)u.rewards.value[j].z=0;
  if(title||!g.next||g.air){
    u.guidance.value.set(0,0);u.drift.value=u.highChoice.value=0;
  }else{
    const a=nearest(g.theta,g.next),e=errAngle(g.theta,g.next,a);
    u.guidance.value.set(g.next.s-g.s,-e*D);u.drift.value=-Math.sign(e)*smooth(a.tol*.35,a.tol,Math.abs(e));
    u.highChoice.value=+a.high;
  }
  for(let i=0;i<N;i++){
   // Dense triangles around the contact and slits. Increase row spacing in the fog.
   const f=i/(N-1);
   const s=displayS-34+f*94+52*f*f*f*f;
   const q=row(s,t,mu,title),n=i*16;
   data[n]=q.x;data[n+1]=q.z;data[n+2]=q.c;data[n+3]=q.d;
   data[n+4]=q.s;data[n+5]=q.k;data[n+6]=q.r;data[n+7]=q.y;
   data[n+8]=q.roll;data[n+9]=q.ring;data[n+10]=q.cross;data[n+11]=q.amp;
   data[n+12]=q.left;data[n+13]=q.lip;
  }
  this.tex.needsUpdate=true;
 }
}
