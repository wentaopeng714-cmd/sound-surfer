import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {clamp,mix,smooth,D} from './sea.js';

const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const Y=V(0,1,0);
const M=()=>new T.Matrix4;
const Q=()=>new T.Quaternion;
const vertexShader=`
attribute float link, finish;
uniform mat4 bones[22];
varying vec3 nrm,p;
varying float kind;
void main(){
 mat4 m= modelMatrix * bones[int(link+.5)];
 p=(m*vec4(position,1.)).xyz;
 nrm=normalize(transpose(inverse(mat3(m)))*normal);
 kind=finish;
 gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`;
const fragmentShader=`
varying vec3 nrm,p;
varying float kind;
uniform float flash;
float lamp(float x){return exp2(-x*x);}
void main(){
 vec3 N=normalize(nrm);
 vec3 V=normalize(cameraPosition-p);
 float edge=pow(1.-abs(dot(V,N)),3.);
 vec3 R=reflect(-V,N);
 float broad=max(0.,dot(N,normalize(vec3(-.55,.86,.35))));
 float plane=R.y+.22*R.x+.13*R.z;
 float studio=lamp((plane-.48)*3.2)+.48*lamp((plane+.72)*7.);
 float spec=lamp((plane-.13)*19.)+lamp((R.x+.56)*16.)*.43;
 float rim=pow(max(0.,dot(N,normalize(vec3(.88,.42,-.3)))),4.);
 vec3 ink=vec3(.064,.085,.083);
 vec3 col=vec3(.58,.62,.66)*(.083+.63*broad+.63*studio)+vec3(.88,1.,1.)*(.64*spec+edge*.81+rim*.8);
 if(kind>.5)col=ink*(.18+.33*broad+.16*studio)+vec3(.36,.43,.48)*(.35*edge+.08*spec);
 if(kind>1.5)col=vec3(.009,.017,.019)+vec3(.24,.39,.43)*(.14*studio+.24*spec+.51*edge);
 if(kind>2.5)col=vec3(.32,.97,.87)*(1.6+flash*2.4);
 if(kind>3.5)col=vec3(.42,.49,.53)*(.22+broad*.45+studio*.58+spec*.39)+vec3(.51,.84,.9)*edge;
 if(kind>4.5)col=vec3(.82,.91,.92)*(1.+flash);
 gl_FragColor=vec4(col,1.);
}`;
// Cross-sections describe cast, elliptical shells with a tapered profile.
// Each array entry is [longitudinal, half-width, half-depth, sagittal offset].
function shell(profile,n=20,board=false){
 const pos=[],idx=[];
 for(let j=0;j<profile.length;j++){
  const [y,w,d,z=0]=profile[j];
  for(let i=0;i<n;i++){
   let a=Math.PI*2*i/n;
   if(board)pos.push(w*Math.cos(a),d*Math.sin(a)+z,-y);
   else pos.push(w*Math.cos(a),y,d*Math.sin(a)+z);
   if(j){
    const k=j*n+i,k1=j*n+(i+1)%n;
    idx.push(k-n,k,k1,k-n,k1,k1-n);
   }
  }
 }
 const g=new T.BufferGeometry;g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(idx);
 g.computeVertexNormals();return g;
}
const helmet=[[-.175,.01,.01],[-.143,.114,.126],[-.068,.151,.17],[.018,.154,.173],[.084,.14,.155],[.139,.104,.119],[.17,.061,.071],[.18,.001,.001]];
const leg=[[-.46,.046,.042],[-.426,.079,.082],[-.24,.102,.102],[-.09,.119,.116],[.16,.139,.127],[.36,.113,.109],[.46,.081,.08]];
const shin=[[-.42,.055,.057],[-.34,.067,.072],[-.14,.088,.082],[-.01,.1,.105],[.21,.097,.088],[.38,.078,.08],[.46,.049,.05]];
const arm=[[-.433,.05,.049],[-.37,.074,.073],[-.124,.076,.074],[.19,.098,.096],[.33,.087,.085],[.44,.046,.048]];
const fore=[[-.454,.032,.031],[-.38,.048,.049],[-.25,.048,.051],[.05,.069,.071],[.26,.078,.077],[.39,.067,.066],[.47,.045,.044]];
const foot=[[-.048,.054,.118,.009],[-.03,.079,.143,.018],[.022,.079,.147,.018],[.047,.07,.117,.002],[.095,.057,.075,-.032],[.12,.024,.04,-.03]];
const deck=[[-1.13,.015,.007,.135],[-1.04,.128,.033,.112],[-.88,.186,.043,.075],[-.55,.241,.05,.054],[-.14,.263,.052,.049],[.2,.265,.05,.054],[.49,.247,.047,.067],[.77,.202,.042,.097],[.96,.139,.035,.144],[1.15,.059,.022,.203],[1.245,.002,.003,.245]];
function makeModel(){
 const parts=[];
 const add=(bone,mat,g,x=0,y=0,z=0,r=0,rz=0)=>{
  g.rotateX(r);g.rotateZ(rz);g.translate(x,y,z);
  const h=g.index?g.toNonIndexed():g;
  h.deleteAttribute('uv');
  h.setAttribute('link',new T.Float32BufferAttribute(new Float32Array(h.attributes.position.count).fill(bone),1));
  h.setAttribute('finish',new T.Float32BufferAttribute(new Float32Array(h.attributes.position.count).fill(mat),1));
  parts.push(h);
 };
 const oval=(b,m,x,y,z,w,h,d,rz=0)=>add(b,m,new T.SphereGeometry(1,14,10).scale(w,h,d),x,y,z,0,rz);
 add(0,0,shell(deck,28,true));
 add(0,2,shell(deck.map(([s,w,d,y])=>[s,w*1.006,d*.72,y+.016]),26,true));
 add(0,3,shell(deck.map(([s,w,d,y])=>[s,w*1.012,d*.17,y+.011]),26,true));
 for(let sign of [-1,1]){
  oval(0,1,0,.104,sign*.379,.195,.017,.234);
  add(0,5,shell(deck.slice(1,-1).map(([s,w,d,y])=>[s,.006,.005,y+d*.89]),6,true),.048*sign,0,0);
  oval(0,3,sign*.095,.134,.839,.018,.008,.12);
 }
 // Pelvis and flexible abdominal seals
 oval(1,1,0,0,0,.2,.146,.147);
 oval(1,4,0,.04,-.027,.204,.104,.133);
 oval(2,1,0,.153,0,.164,.225,.125);
 for(let j=0;j<3;j++)oval(2,j===2?4:1,0,.102+j*.059,0,.171,.06,.138);
 add(2,0,shell([[.182,.142,.113],[.211,.173,.135],[.284,.199,.139],[.384,.239,.158,.012],[.467,.251,.143],[.511,.204,.125],[.561,.118,.097],[.57,.079,.08]]));
 oval(2,2,0,.379,-.144,.049,.134,.018);
 oval(2,3,0,.395,-.164,.013,.078,.005);
 oval(2,1,0,.555,0,.103,.122,.099);
 add(3,0,shell(helmet,28));
 // Continuous smoked glass face shield, pale inset optical strip, hinge rings
 oval(3,2,0,-.012,.058,.156,.113,.146);
 oval(3,3,0,-.018,.077,.143,.008,.132);
 oval(3,2,0,-.042,-.149,.094,.026,.024);
 for(let side=0;side<2;side++){
  const sign=side*2-1, b=4+side*8;
  oval(3,1,sign*.147,-.019,0,.019,.054,.05);
  oval(3,4,sign*.162,-.019,0,.012,.039,.037);
  oval(3,3,sign*.173,-.019,0,.006,.018,.017);
  oval(2,1,sign*.242,.454,0,.113,.109,.113);
  oval(2,0,sign*.263,.49,-.006,.108,.092,.109);
  add(b,0,shell(arm));
  add(b+1,4,shell(fore));
  add(b+1,3,shell([[-.369,.05,.052],[-.327,.053,.055]]));
  oval(b+2,1,0,0,0,.064,.066,.065);
  oval(b+3,1,0,-.032,0,.049,.079,.031);
  oval(b+3,4,0,-.039,-.013,.045,.056,.028);
  for(let j=0;j<4;j++)oval(b+3,1,(j-1.5)*.023,-.115,.006,.0117,.052-Math.abs(j-1.35)*.007,.014,(j-1.5)*.093);
  oval(b+3,1,sign*.052,-.063,.012,.017,.046,.018,sign*.42);
  add(b+4,4,shell(leg));
  add(b+5,0,shell(shin));
  add(b+5,2,shell([[-.338,.069,.072],[-.262,.078,.077]]));
  oval(b+6,1,0,0,0,.095,.099,.095);
  oval(b+6,4,0,0,.044,.086,.091,.071);
  add(b+7,1,shell(foot));
  oval(b+7,0,0,.032,.041,.076,.036,.088);
  oval(b+7,1,0,.082,-.026,.072,.109,.075);
 }
 const geom=mergeGeometries(parts);parts.forEach(p=>p.dispose());return geom;
}
const one=V(1,1,1);
const orient=(yaw=0,pitch=0,bank=0)=>Q().setFromEuler(new T.Euler(pitch,yaw,bank,'YXZ'));
function elbow(a,b,pole,len1,len2){
 const axis=b.clone().sub(a),d=axis.length();axis.normalize();
 const z=clamp((d*d+len1*len1-len2*len2)/(2*d),0,d);
 const sideways=pole.addScaledVector(axis,-pole.dot(axis)).normalize();
 return a.clone().addScaledVector(axis,z).addScaledVector(sideways,Math.sqrt(Math.max(.0001,len1*len1-z*z)));
}
export class Surfer{
 constructor(scene){
  this.bones=Array.from({length:22},M);
  const mat=new T.ShaderMaterial({uniforms:{bones:{value:this.bones},flash:{value:0}},vertexShader,fragmentShader,side:T.DoubleSide});
  this.mesh=new T.Mesh(makeModel(),mat);this.mesh.frustumCulled=false;
  scene.add(this.mesh);this.turn=0;
 }
 put(i,p,q=Q()){this.bones[i].compose(p,q,one)}
 segment(i,a,b){
  const d=a.clone().sub(b),len=d.length();
  this.bones[i].compose(a.clone().lerp(b,.5),Q().setFromUnitVectors(Y,d.normalize()),V(1,len,1));
 }
 pose(f,g,t,title,pulse,dt,end){
  const body=this.mesh;
  const v=g.omega/105,dir=f.velocity.clone().normalize();
  this.turn=mix(this.turn,v,1-Math.exp(-dt*6.4));
  const turn=title?.63:this.turn;
  const air=g.air?Math.sin(Math.PI*clamp((g.time-g.air.t)/2,0,1)):0;
  const drift=g.slip/.63;
  const low=g.charge*.8+g.landFlex*.76+air*.86+drift*.45;
  const flex=clamp(.24+(title?.26:0)+.25*Math.abs(turn)+.14*Math.max(0,-turn)+.039*Math.sin(t*5.8)+low,0,1.18);
  const normal=f.normal.clone().lerp(Y,air*.83).normalize();
  if(g.air){
    // Ease from the launch tangent to ballistic pitch, then line the board
    // up with the destination tangent. The residual twist is judged on impact.
    const flight=g.time-g.air.t;
    const path=g.air.v.clone().setY(g.air.velY*.53).normalize();
    const align=smooth(0,.23,flight)*(1-smooth(1.54,1.92,flight));
    dir.copy(f.dir).lerp(path,align).normalize();
  }
  if(title)dir.copy(f.dir).addScaledVector(f.right,.16*Math.cos(t*.4)-.245).normalize();
  const right=dir.clone().cross(normal).normalize();
  const up=right.clone().cross(dir).normalize();
  const local=M().makeBasis(right,up,dir.clone().negate());
  body.quaternion.setFromRotationMatrix(local);
  body.rotateY(g.spin+drift*.45*Math.sin(drift*4.7));
  body.rotateZ(-.095*turn+drift*.13+air*.18);
  body.rotateX(.009+air*.15);
  body.position.copy(f.p).addScaledVector(normal,.043);
  body.material.uniforms.flash.value=pulse+g.charge;
  body.scale.setScalar((title?1.075:1+.115*f.q.ring)*(1-end*.72));
  body.visible=end<.975;
  const yaw=-1.74-.14*turn+.10*air;
  const hip=V(.08-.043*turn,.999-.272*flex,.012+turn*.041);
  this.put(1,hip,orient(yaw,.05,-.03));
  const torso=orient(yaw-.32+turn*.13,.23+flex*.31+.22*turn,.11-.27*turn+air*.22);
  this.put(2,hip,torso);
  const head=V(0,.701,.046).applyQuaternion(torso).add(hip);
  this.put(3,head,orient(-2.915+.46*turn-.33*air,.038+.23*flex-.27*turn,-.12*turn));
  for(let j=0;j<2;j++){
   const sign=j*2-1,b=4+j*8,back=j===1;
   const shoulder=V(sign*.255,.46,0).applyQuaternion(torso).add(hip);
   const wrist=V((back?.39:-.27)+turn*(back?-.41:.29)+.04*Math.sin(4*t),-.31+.12*Math.sin(3*t+sign)+turn*(back?.31:-.16)-.12*flex,sign*(.456+.13*Math.abs(turn)));
   if(title)wrist.set(back?.39:-.26,back?-.14:-.26,sign*.605);
   wrist.lerp(V(-.09,-.42,sign*.237),air*.85).clampLength(.22,.635).add(shoulder);
   const joint=elbow(shoulder,wrist,V(.53,-1,sign*.4),.334,.325);
   this.segment(b,shoulder,joint);this.segment(b+1,joint,wrist);this.put(b+2,joint);
   this.put(b+3,wrist,orient(-1.24,-.48*sign,.5*sign));
   const root=V(sign*.139,0,0).applyQuaternion(orient(yaw)).add(hip);
   const foot=V(sign*.031,.167,sign*.376);
   const ankle=foot.clone().add(V(.019,.064,-.005));
   const knee=elbow(root,ankle,V(-1,.21,back?-.28:-.79),.483,.476);
   this.segment(b+4,root,knee);this.segment(b+5,knee,ankle);
   this.put(b+6,knee,orient(-1.86+sign*.34));
   this.put(b+7,foot,orient(-1.93+sign*.4));
  }
  body.updateMatrixWorld();
  return {tail:V(0,.118,1.02).applyMatrix4(body.matrixWorld),edge:V(1,0,0).transformDirection(body.matrixWorld),up:V(0,1,0).transformDirection(body.matrixWorld)};
 }
}
