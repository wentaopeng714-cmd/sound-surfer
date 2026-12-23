// Each spectral slit is a little elliptical tube. Its centre trace is the
// crossing locus used by the continuous scoring test, without a screen-space offset.
import * as T from 'three';
import {row,point,smooth,D} from './sea.js';
import {gates,slit} from './game.js';
const seg=40,facets=6,capacity=6;
const V=T.Vector3;
export class Slits{
 constructor(scene){
  const geom=this.geo=new T.BufferGeometry();
  this.p=new T.BufferAttribute(new Float32Array((seg+1)*facets*capacity*3),3).setUsage(T.DynamicDrawUsage);
  this.c=new T.BufferAttribute(new Float32Array(this.p.array.length),3).setUsage(T.DynamicDrawUsage);
  const idx=[];
  for(let j=0;j<capacity;j++)for(let i=0;i<seg;i++)for(let n=0;n<facets;n++){
   const a=(j*(seg+1)+i)*facets;
   const l=a+n,r=a+(n+1)%facets;
   idx.push(l,r,l+facets,l+facets,r,r+facets);
  }
  geom.setAttribute('position',this.p);geom.setAttribute('color',this.c);geom.setIndex(idx);
  const mat=new T.MeshBasicMaterial({vertexColors:true,transparent:true,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide,forceSinglePass:true});
  this.mesh=new T.Mesh(geom,mat);this.mesh.frustumCulled=false;this.mesh.renderOrder=2;scene.add(this.mesh);
 }
 update(g,t,title){
  this.mesh.visible=!title;if(title)return;
  const L=new V(),N=new V(),P=new V(),B=new V(),R=new V(),A=new V();
  let j=0;
  for(const gate of gates){
   const ds=gate.s-g.s;
   if(ds< -3.4||ds>53)continue;
   for(const line of gate.lines){
    if(j>=capacity)break;
    const tint=line.lip?[1.37,1.42,1.45]:line.high?[1.64,.77,.22]:[.41,1.18,1.07];
    const strength=smooth(-3.4,-.5,ds)*(1-smooth(21,53,ds))*smooth(1.15,2.9,t);
    for(let i=0;i<=seg;i++){
     const u=i/seg,delta=(2*u-1)*line.tol;
     const s=slit(gate,line,delta),a=(line.angle+delta)*D,q=row(s,t,g.bands);
     point(q,a,P);
     point(q,a+.001,A).sub(P).normalize();
     L.set(q.d,0,-q.c);N.crossVectors(A,L).normalize();
     B.copy(L).addScaledVector(A,-line.skew/(q.r*line.tol*D)).normalize();
     const end=Math.sin(u*Math.PI),twinkle=1-smooth(.0,.09,Math.abs(u-(t*.92%1)));
     const size=(.024+.005*g.bands.low+.014*twinkle)*Math.sqrt(end);
     for(let n=0;n<facets;n++){
      const k=(j*(seg+1)+i)*facets+n,phi=n*Math.PI*2/facets;
      R.copy(P).addScaledVector(B,Math.sin(phi)*size).addScaledVector(N,.023+Math.cos(phi)*size);
      const e=strength*(.42+.55*Math.cos(phi)+1.7*twinkle)*Math.sqrt(end);
      this.p.setXYZ(k,R.x,R.y,R.z);
      this.c.setXYZ(k,tint[0]*e,tint[1]*e,tint[2]*e);
     }
    }
    j++;
   }
  }
  this.geo.setDrawRange(0,j*seg*facets*6);this.p.needsUpdate=this.c.needsUpdate=true;
 }
}
