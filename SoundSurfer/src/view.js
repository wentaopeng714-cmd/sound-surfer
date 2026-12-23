import * as T from 'three';
import {D,smooth,clamp,mix,row,path,point} from './sea.js';
import {Slits} from './slits.js';
import {Water} from './water.js';
import {Wake} from './wake.js';
import {Surfer} from './surfer.js';
import {Finish} from './finish.js';
const V=T.Vector3;
const up=new V(0,1,0);
export class View{
 constructor(canvas){
  this.r=new T.WebGLRenderer({canvas,alpha:false,antialias:false,powerPreference:'high-performance',preserveDrawingBuffer:false});
  this.scene=new T.Scene;this.camera=new T.PerspectiveCamera(55,1,.06,205);
  this.water=new Water(this.scene);
  this.slits=new Slits(this.scene);
  this.hero=new Surfer(this.scene);
  this.wake=new Wake(this.scene);
  this.post=new Finish(this.r,this.scene);
  this.level=2;this.timings=[];this.resize();this.reset();
 }
 reset(){
  this.hit=null;this.wake.reset();this.eye=this.look=null;this.hero.turn=0;
 }
 resize(){
  this.w=window.innerWidth;this.h=window.innerHeight;this.ratio=this.w/this.h;
  const maxArea=[1030000,1900000,3650000][this.level];
  const dpr=Math.min([1.15,1.7,2.35][this.level],devicePixelRatio*(this.level===2?1.22:1),Math.sqrt(maxArea/(this.w*this.h)));
  const w=Math.round(this.w*dpr),h=Math.round(this.h*dpr);
  this.px=h/925;
  this.r.setSize(w,h,false);this.post.size(w,h,this.level);
  this.camera.aspect=this.ratio;this.camera.updateProjectionMatrix();
 }
 budget(dt){
  if(dt>.14||dt<.003)return;
  this.timings.push(dt);
  if(this.timings.length<112)return;
  const avg=this.timings.reduce((s,v)=>s+v)/this.timings.length;
  this.timings=[];
  const next=clamp(this.level+(avg>.025?-1:avg<.015&&this.level<2?1:0),0,2);
  if(next!==this.level){
    this.level=next;this.water.change(next);this.resize();
  }
 }
 event(e){
  if(['perfect','good','land'].includes(e.type))this.hit=e;
  this.wake.burst=({perfect:105,good:61,slip:325,land:198,miss:38,jump:74,drain:146})[e.type]||this.wake.burst;
 }
 track(g,f,t,title,dt){
  const aspect=this.ratio,portrait=1-smooth(.61,1.31,aspect);
  const orbit=title?0:smooth(76.1,79.98,g.beat)*(1-smooth(88.1,91.8,g.beat));
  const pathF=new V(f.q.d,0,-f.q.c),pathR=new V(f.q.c,0,f.q.d);
  const wall=clamp(Math.abs(Math.sin(g.faceAngle*D*.78)),0,1);
  const side=title?mix(5.1,3.65,portrait):mix(3.58,1.44,portrait)+wall*.92;
  const back=title?mix(6.9,7.6,portrait):mix(7.58,8.48,portrait);
  const height=(title?mix(2.22,2.8,portrait):3.24-wall*.98)+g.h*.04;
  const follow=f.p.clone();
  if(g.air)follow.y-=g.h*.17;
  const eye=follow.clone().addScaledVector(pathR,-side).addScaledVector(pathF,-back).addScaledVector(up,height);
  const yaw=Math.atan2(side,back)+(title?mix(-.235,-.077,portrait):mix(-.14,-.045,portrait));
  const pitch=Math.atan2(height,Math.hypot(side,back))-(title?mix(.222,.265,portrait):.172)+.038*g.h;
  const aim=eye.clone().addScaledVector(pathF,Math.cos(yaw)*10).addScaledVector(pathR,Math.sin(yaw)*10).addScaledVector(up,-Math.tan(pitch)*10);
  let fov=title?mix(53,63,portrait):mix(56,64,portrait);
  if(orbit>0){
   fov=mix(fov,mix(63,83,portrait),orbit);
   const center=new V(f.q.x,f.q.y+f.q.r,f.q.z);
   const length=(f.q.r+.52)/(Math.tan(fov*D/2)*Math.min(1,aspect)*.795);
   const fixedEye=center.clone().addScaledVector(pathF,-length);
   eye.lerp(fixedEye,orbit);aim.lerp(center,orbit);
  }
  if(!this.eye||dt>1){
   this.eye=eye;this.look=aim;
  }else{
   const smoothCam=1-Math.exp(-Math.min(.11,dt)*(12+orbit*8));
   this.eye.lerp(eye,smoothCam);this.look.lerp(aim,smoothCam);
  }
  const cam=this.camera;
  cam.position.copy(this.eye);cam.up.set(0,1,0);cam.lookAt(this.look);cam.fov=fov;cam.updateProjectionMatrix();cam.updateMatrixWorld();
  this.screen=f.p.clone().project(cam);
 }
 render(g,t,title,dt,finish=0){
  const f=g.contact(title,t);
  const hit=this.hit;
  const pulse=hit?Math.exp(-Math.max(0,t-hit.t)*5.1):0;
  const end=title?0:smooth(46.54,48.1,t);
  this.track(g,f,t,title,dt);
  const pose=this.hero.pose(f,g,t,title,pulse,dt,end);
  const opening=title?1:smooth(.23,1.49,t);
  if(!title&&t<1.49){
    this.hero.mesh.scale.multiplyScalar(opening);this.hero.mesh.visible=opening>.03;
  }
  this.slits.update(g,t,title);
  this.water.update(g,t,title,g.s,end,hit,this.px);
  this.wake.update(g,f,pose,t,title,Math.min(dt,.046),this.px,pulse,end,this.level,opening);
  const fade=title?0:(1-smooth(0,.24,t))*.82;
  this.post.render(this.scene,this.camera,t,g.bands.low,pulse,opening*(1-.93*end),fade);
 }
}
