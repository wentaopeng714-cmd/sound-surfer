import * as T from 'three';
import {clamp,D,row,point,mix} from './sea.js';
const V=T.Vector3;
const vertex=`
attribute float brightness;
varying float alpha;
uniform float scale;
void main(){
 alpha=brightness;
 vec4 v=modelViewMatrix*vec4(position,1.);
 gl_Position=projectionMatrix*v;
 gl_PointSize=clamp(17.*scale*(.54+brightness*.46)/max(1.,-v.z),1.,6.5);
}`;
const frag=`
uniform float warm;
varying float alpha;
void main(){
 float a=alpha;
 #ifdef SPRAY
 vec2 q=gl_PointCoord*2.-1.;
 a*=max(0.,1.-dot(q,q));
 #endif
 gl_FragColor=vec4(mix(vec3(.46,.918,.923),vec3(1.,.74,.38),warm)*a,1.);
}`;
const steps=148,lanes=9,capacity=1900;
function vfx(scene,n,points=false){
 const geo=new T.BufferGeometry;
 for(const [name,size] of [['position',3],['brightness',1]])geo.setAttribute(name,new T.BufferAttribute(new Float32Array(n*size),size).setUsage(T.DynamicDrawUsage));
 const mat=new T.ShaderMaterial({uniforms:{scale:{value:1},warm:{value:0}},vertexShader:vertex,fragmentShader:frag,defines:points?{SPRAY:1}:{},
  transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,forceSinglePass:true});
 const mesh=points?new T.Points(geo,mat):new T.Mesh(geo,mat);
 scene.add(mesh);mesh.frustumCulled=false;mesh.renderOrder=4;
 return {geo,mat,b:geo.attributes.brightness,p:geo.attributes.position};
}
export class Wake{
 constructor(scene){
  this.trail=vfx(scene,steps*lanes*2);
  const indices=[];
  for(let r=0;r<lanes;r++)for(let i=0;i<steps-1;i++){
   let n=(r*steps+i)*2;indices.push(n,n+1,n+2,n+2,n+1,n+3);
  }
  this.trail.geo.setIndex(indices);
  this.spray=vfx(scene,capacity,true);this.reset();
 }
 reset(){this.history=[];this.prev=null;this.drops=[];this.burst=0}
 update(g,f,pose,t,title,dt,px,pulse,end,level,opening){
  const {tail,edge,up}=pose,history=this.history;
  if(!title&&(!history.length||t-history[0].t>=.0078)){
    history.unshift({tail,edge,t,up});if(history.length>steps)history.pop();
  }
  const path=title?[]:history;
  if(title)for(let i=0;i<steps;i++){
    const z=i/(steps-1);
    const q=row(g.s-.935-z*21,t,g.bands,true);
    const p=point(q,g.theta*D+.022+z*.79-.7*z*z+.061*Math.sin(z*8+t*.63));
    p.y+=.195;
    path.push({tail:tail.clone().lerp(p,clamp(z*10,0,1)),edge,t:t-z*1.36});
  }
  const {p,b}=this.trail;
  const fade=(1-end*.85)*opening;
  const base=new V();
  for(let i=0;i<steps;i++){
   const w=path[Math.min(path.length-1,i)],age=clamp((t-w.t)/1.43,0,1),life=1-age;
   base.copy(w.tail);
   if(!title){
     // A small moving average softens the wake from board vibration. The tail
     // still starts at this frame's exact board edge and stays in world space.
     const span=Math.min(3,i,history.length-i-1);
     for(let r=1;r<=span;r++)base.add(history[i-r].tail).add(history[i+r].tail);
     if(span>0)base.multiplyScalar(1/(1+2*span));
     base.addScaledVector(w.up,.32*clamp(age*3.8,0,1));
   }
   for(let k=0;k<lanes;k++){
    const j=k-4;
    const width=(k===4?.031:k%2?.012:.006)*(1-.47*end);
    const x=(.038+.23*age)*j+.19*age*Math.sin(t*1.4+j*3+age*6.2);
    for(let h=0;h<2;h++){
     const id=(k*steps+i)*2+h;
     const a=x+(h?width:-width)*(.28+.72*life);
     p.setXYZ(id,base.x+w.edge.x*a,base.y+w.edge.y*a,base.z+w.edge.z*a);
     b.setX(id,fade*(1-end+end*clamp(age*5,0,1))*(k===4?2.75:.63+.2*Math.sin(j*2.6+age*19))*(1+g.charge+pulse+.044*Math.min(g.combo,10))*life*life);
    }
   }
  }
  p.needsUpdate=b.needsUpdate=true;
  const count=this.burst+Math.floor(Math.min(dt,.04)*(title?740:650+Math.abs(g.omega)*9+g.slip*1800+Math.abs(f.bend)*80)*(.53+.24*level)*(g.air?.08:1));
  const prev=this.prev||pose;
  for(let i=0;i<count&&this.drops.length<capacity;i++){
   const k=Math.random(),r=Math.random(),side=(Math.random()<.5?1:-1),burst=i<this.burst;
   const pos=tail.clone().lerp(prev.tail,Math.random()).addScaledVector(edge,side*k*.175).addScaledVector(f.dir,r*.83);
   const velocity=edge.clone().multiplyScalar(side*(.04+r*r*(burst?6:3))).addScaledVector(up,.21+k*k*(burst?6:3.6)).addScaledVector(f.dir,-1.18-r*3.45);
   this.drops.push({p:pos,v:velocity,age:0,span:.22+.465*Math.random(),gain:.25+Math.random()*1.76});
  }
  this.prev=pose;this.burst=0;
  const spray=this.spray;
  spray.mat.uniforms.scale.value=px;
  let j=0;for(let d of this.drops){
   d.age+=dt;if(d.age>=d.span)continue;
   d.v.y-=7.6*dt;d.p.addScaledVector(d.v,dt);
   this.drops[j]=d;
   spray.p.setXYZ(j,d.p.x,d.p.y,d.p.z);spray.b.setX(j,fade*d.gain*(1-d.age/d.span));j++;
  }
  this.drops.length=j;spray.geo.setDrawRange(0,j);
  spray.p.needsUpdate=spray.b.needsUpdate=true;
 }
}
