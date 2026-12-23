import {Vector3 as V} from 'three';
import {clamp, D, TAU, row, point, frame, quiet} from './sea.js';

import {BEAT, DURATION, GOOD, TARGETS, orbitBeat, precision} from './tempo.js';

export const STEP=1/240;
export const gates=TARGETS.map(([beat,low,top],i)=>{
 const orbit=orbitBeat(beat), final=beat===92, lip=beat===32||beat===64;
 const lines=[low,top].filter(a=>a!=null).map((angle,n)=>({
   angle,high:!!n,tol:n?13:22,skew:orbit?-2.16:((i+n)%2===0?2.16:-2.16),lip:lip&&!!n
 }));
 return {beat,orbit,final,lip,lines,s:beat*BEAT*15,t:beat*BEAT};
});
export function errAngle(theta,g,a){
 const diff=theta-a.angle;
 return g.final?diff-360*Math.round(diff/360):diff;
}
export function nearest(theta,g) {
 return g.lines.reduce((a,b)=>Math.abs(errAngle(theta,g,a))/a.tol<=Math.abs(errAngle(theta,g,b))/b.tol?a:b);
}
export function slit(g,line,dtheta){return g.s+line.skew*clamp(dtheta/line.tol,-1,1)}
const approach=(v,to,s)=>v+clamp(to-v,-s,s);
const ease=(v,to,rate)=>v+(to-v)*(1-Math.exp(-rate*STEP));
const wrapDeg=a=>a-360*Math.round(a/360);

export class Ride {
 constructor(send=()=>{}){
  this.send=send;this.inputTime=this.time=this.s=this.h=this.theta=this.omega=this.tick=0;
  this.index=this.combo=this.best=this.score=this.perfect=this.high=this.normal=this.orbit=this.lands=this.misses=0;
  this.input={key:0,down:false,boost:false,pressed:false,dx:0,dy:0,goal:0};
  this.spin=this.charge=this.slip=this.landFlex=this.returning=this.unstable=this.draining=0;
  this.crossing=null;this.stroke=null;this.warned=false;this.locks=0;
  this.lastGrip=-Infinity;this.lastMove=-Infinity;this.hitCount=0;
  this.air=null;this.log=[];this.exited=this.done=this.full=this.pass=false;
  this.maxArc=0; this.orbitOrigin=0;this.speed=15;this.curvature=0;this.bands=quiet;
 }
 // Fold only at the mesh seam in the fully closed zone. Scoring always uses unwrapped angles.
 get faceAngle(){return this.theta>=270?this.theta-360:this.theta}
 get next(){return gates[this.index]}
 get beat(){return this.time/BEAT}
 get looping(){return this.beat>=79.35&&this.beat<88.8}
 get priming(){return this.time>=38.3&&this.time<40&&this.theta<=22}
 get braced(){return this.priming&&(this.input.dx>.055||this.input.key>0)}
 press(){
  const i=this.input; i.pressed=true;i.dx=i.dy=0;i.goal=this.theta;
 }
 drag(dx,dy){
  const i=this.input;
  if(!i.pressed)return;
  if(Math.abs(dx)>.0001)this.lastMove=this.time;
  // The cue arrives before the first downbeat. A new rightward grip near
  // the base is buffered, while a left correction still adjusts the line.
  if(this.priming&&dx>0&&i.dx<0)i.dx=0;
  i.dx=clamp(i.dx+dx,-.49,.49);i.dy=clamp(i.dy+dy,-.24,.32);
  if(!this.looping){
    if(this.priming&&i.dx>0)i.goal=Math.min(i.goal,this.theta);
    else i.goal=clamp(i.goal+dx*250,this.theta-105,this.theta+105);
  }
 }
 key(dir,down=false,boost=false,spin=false,cancel=false) {
  const i=this.input;
  if(dir)this.lastMove=this.time;
  if(!cancel&&!this.air){
   if(i.down&&!down)this.strike('release');
   else if(!i.down&&down)this.strike('key');
   else if(i.key&&!dir&&!down)this.strike('edge');
  }
  i.key=dir;i.down=down;i.boost=boost;i.airKey=spin;
 }
 release(cancel=false) {
  const i=this.input;
  if(!cancel&&!this.air&&i.pressed)this.strike('release');
  i.pressed=false;i.dx=i.dy=0;i.goal=this.theta;
 }
 // A timed stroke and the swept geometric crossing are independent.
 // Either may come first. One action cannot score twice or arm the next slit.
 strike(source='release'){
  const g=this.next;
  if(!g||g.orbit||this.air||this.draining||this.stroke||this.done)return;
  // Use the audio clock at the input event, including the part of the
  // current physics step which has not completed yet.
  const time=Math.max(this.time,this.inputTime),delta=time-g.t;
  if(delta<-.43||delta>GOOD+1e-8)return;
  const line=nearest(this.theta,g);
  const error=errAngle(this.theta,g,line);
  if(precision(delta)==='miss'){
   if(!this.warned&&Math.abs(error)<=line.tol){
    this.warned=true;
    this.emit('early',{beat:g.beat,inputMs:delta*1000});
   }
   return;
  }
  const launch=source==='release'&&line.lip&&this.charge>=.57&&this.slip<=0;
  this.stroke={time,delta,source,launch,line};
  if(this.crossing)this.resolve();
  else this.emit('touch',{beat:g.beat,high:line.high});
 }
 launch(){
  const start=point(row(this.s,this.time,this.bands),this.theta*D);
  const end=point(row(this.s+30,this.time+2,quiet),52*D);
  const v=end.clone().sub(start).multiplyScalar(.5);v.y+=9.81;
  this.air={t:this.time,p:start.clone(),start,v,angle:this.theta,velY:v.y};
  this.spin=0;this.charge=0;this.emit('jump',{vy:v.y});
 }
 emit(type,details={}){
  const event={type,t:this.time,theta:this.theta,combo:this.combo,score:this.score,...details};
  this.log.push(event);this.send(event);
 }
 flight(){
  const a=this.air, dt=this.time-a.t;
  a.p.copy(a.start).addScaledVector(a.v,dt);a.p.y-=4.905*dt*dt;a.velY=a.v.y-9.81*dt;
  // In both jump reaches the path is straight. Invert its climbing face
  // along a vertical ray, then bracket and interpolate first contact.
  const q=row(this.s,this.time,this.bands),p=new V();
  let l=-.3,r=1.86;
  for(let n=0;n<17;n++){ const u=(l+r)/2; if(point(q,u,p).x<a.p.x)l=u;else r=u }
  const theta=(l+r)*.5;
  this.theta=theta/D;
  const dist=a.p.y-point(q,theta,p).y;
  const i=this.input;
  if(i.pressed||i.airKey||i.down)this.spin+=TAU*1.05*STEP;
  else this.spin=approach(this.spin,Math.round(this.spin/TAU)*TAU,STEP*8.6);
  if(dist<=0 && dt>.15 && a.velY<0){
   const landingTime=this.time-STEP*clamp(-dist/Math.max(.0001,this.h-dist),0,1);
   const tangent=frame(this.s,this.theta*D,this.time,this.bands);
   const board=tangent.dir.clone().applyAxisAngle(tangent.normal,this.spin);
   const error=Math.acos(clamp(tangent.dir.dot(board),-1,1))/D;
   const good=error<18;
   if(good){this.lands++;this.score+=120}
   else{this.combo=0;this.slip=.63;this.misses++}
   this.landFlex=1;this.air=null;this.h=0;this.spin=wrapDeg(this.spin/D)*D;
   this.input.goal=this.theta;this.input.dx=0;this.omega=0;
   this.emit(good?'land':'slip',{error,duration:landingTime-a.t,impact:a.velY,bonus:good?120:0});
  }else this.h=Math.max(0,dist);
 }
 advance(now,bands=quiet){
  this.bands=bands;
  // Always integrate to the same sample count, even after long frames.
  const n=Math.min(Math.floor((now+1e-8)/STEP),DURATION/STEP);
  while(this.tick<n)this.step();
  this.inputTime=Math.min(now,DURATION);
 }
 step(){
  const prev=this.theta,ps=this.s,grounded=!this.air;
  this.time=++this.tick*STEP;this.s=this.time*15;
  const i=this.input,loop=this.looping,beat=this.beat;
  this.slip=Math.max(0,this.slip-STEP);
  this.returning=Math.max(0,this.returning-STEP);
  this.landFlex=ease(this.landFlex,0,5.5);
  if(this.air)this.flight();
  else{
   this.charge=ease(this.charge,(i.down||i.dy>.078)?1:0,7);
   this.spin=ease(this.spin,0,8);
   let drive=0;
   if(this.tick===38.25*240)i.dx=0;
   if(loop){
    // Unwrapped angular coordinates, and always screen-relative input.

    const mag=Math.abs(i.dx);
    drive=i.key?(i.boost?125:90)*i.key:
      Math.sign(i.dx)*(90*clamp((mag-.012)/.123,0,1)+35*clamp((mag-.238)/.115,0,1));
    if(beat>80.3&&this.theta>108&&this.theta<255&&Math.abs(this.omega)<31)this.unstable+=STEP;
    else this.unstable=Math.max(0,this.unstable-STEP*2);
    if(this.unstable>.42&&!this.draining){
      this.draining=1; this.combo=0; this.unstable=0;this.emit('drain');
    }
    if(this.draining){
     drive=-125;
     if(this.theta<=15){this.draining=0;this.omega=0}
    }
    i.goal=this.theta;
   }else{
    this.draining=0;
    const base=beat>88&&this.theta>=270?360:0;
    const angle=this.theta-base;
    if(angle>100||angle< -4){
      drive=angle>100?-103:105;
      i.goal=this.theta;
    }else{
     if(i.key){drive=i.key*98;i.goal=this.theta}
     else if(i.pressed){
      i.goal=clamp(i.goal,base-4,base+100);
      drive=clamp((i.goal-this.theta)*10,-105,105);
     }
     if(this.returning>0&&angle>9)drive=Math.min(drive,-Math.min(56,(angle-8)*5));
     if(this.slip>0)drive=drive*.36-28;
    }
   }
   if(this.priming&&drive>0)drive=0;
   this.omega=ease(this.omega,drive,loop?15:18);
   this.theta+=this.omega*STEP;
   if(!loop&&beat<79.35){
    this.theta=clamp(this.theta,-4,100);
    if((this.theta>=100&&this.omega>0)||(this.theta<=-4&&this.omega<0))this.omega=0;
   }
   if(loop){
     this.theta=clamp(this.theta,-10,388);
     if(beat<80)this.orbitOrigin=Math.max(0,this.theta);
     this.maxArc=Math.max(this.maxArc,this.theta-this.orbitOrigin);
   }else if(beat>=88.8){
     // Keep returning at the physical speed limit until we actually reach
     // the open wall. Only clamp motion from inside its permitted interval.
     const base=prev>=270?360:0;
     if(prev<=base+100&&this.theta>base+100){this.theta=base+100;this.omega=0}
     if(prev>=base-4&&this.theta<base-4){this.theta=base-4;this.omega=0}
   }
  }
  if(this.next)this.judge(ps,prev,grounded);
  if(ps<705&&this.s>=705&&!this.air&&Math.abs(wrapDeg(this.theta))<78)this.exited=true;
  if(this.tick===DURATION/STEP){
   this.done=true;
   this.pass=this.normal>=10&&this.orbit>=3&&this.exited;
   this.full=this.pass&&this.orbit===5&&!this.misses&&this.maxArc>=354;
   this.emit('finish',{pass:this.pass,full:this.full});
  }
 }
 // A short, quiet tuning note marks entry into a line's precise centre.
 // It is earned by steering, never by the route advancing beneath an idle board.
 tune(g){
  if(g.orbit||this.air||this.returning||this.slip||g.t-this.time>3.7||g.t-this.time<.33)return;
  if(this.time-this.lastMove>1.35&&!this.input.key)return;
  for(const line of g.lines){
   const mask=line.high?2:1;
   if(!(this.locks&mask)&&Math.abs(errAngle(this.theta,g,line))<line.tol*.48){
    this.locks|=mask;
    this.emit('align',{beat:g.beat,high:line.high});
   }
  }
 }
 nextGate(){
  this.index++;this.crossing=null;this.stroke=null;this.warned=false;this.locks=0;
 }
 resolve(){
  const g=this.next,c=this.crossing,u=this.stroke;
  if(!g||!c||!u||c.line!==u.line||this.draining)return;
  const grade=precision(Math.max(Math.abs(c.delta),Math.abs(u.delta)));
  if(grade==='miss')return;
  const perfect=grade==='perfect',a=c.line;
  const bonus=(perfect?150:100)+(a.high?60:0);
  const launch=u.launch&&a.lip&&Math.abs(errAngle(this.theta,g,a))<=a.tol;
  this.nextGate();this.combo++;this.hitCount++;this.best=Math.max(this.best,this.combo);
  this.score+=bonus;if(perfect)this.perfect++;if(a.high)this.high++;
  if(g.orbit)this.orbit++;else if(!g.final)this.normal++;
  this.emit(grade,{beat:g.beat,high:a.high,ms:c.delta*1000,when:c.when,error:c.error,
   inputMs:u.delta*1000,action:u.source,bonus,orbit:g.orbit,launch});
  // Early charged releases are held until the physical crossing. Jumping
  // before it would remove the board from the surface and invalidate the cut.
  if(launch)this.launch();
  if(g.orbit&&this.orbit===5)this.emit('orbit',{beat:g.beat});
 }
 judge(ps,prev,grounded){
  const g=this.next;
  this.tune(g);
  const i=this.input;
  if(g.orbit&&(i.key>0||(i.pressed&&i.dx>.04)))this.lastGrip=this.time;
  if(this.s<g.s-2.5)return;
  if(!this.crossing&&grounded&&!this.air&&!this.draining)for(const a of g.lines){
   const d0=errAngle(prev,g,a),d1=errAngle(this.theta,g,a);
   const x0=ps-slit(g,a,d0),x1=this.s-slit(g,a,d1);
   if(x0>0||x1<-.0003||x1<=x0)continue;
   const f=Math.min(1,-x0/(x1-x0)),error=d0+(d1-d0)*f;
   const when=(ps+(this.s-ps)*f)/15,delta=when-g.t;
   if(Math.abs(error)>a.tol||precision(delta)==='miss')continue;
   this.crossing={line:a,when,delta,error};
   break;
  }
  if(this.crossing){
   // The ring is one held phrase. Keep the grip across the half-bar accents
   // and actually visit the quadrants. A missing grip cannot earn idle points.
   if(g.orbit&&this.time-this.lastGrip<=.10&&(g.beat===80||this.omega>26)){
    this.stroke={delta:this.time-g.t,source:'hold',line:this.crossing.line};
   }
   this.resolve();
   if(g!==this.next)return;
  }
  if(this.time>g.t+GOOD+1e-8){
   const a=nearest(this.theta,g),e=errAngle(this.theta,g,a);
   const reason=this.air?'EARLY LIFT':this.draining?'LOST GRIP':
    !this.crossing&&Math.abs(e)>a.tol?(e<0?'TOO LOW':'TOO HIGH'):
    g.orbit?'HOLD WALL':this.warned&&!this.stroke?'TOO EARLY':this.crossing&&!this.stroke?'NO STROKE':'OFF BEAT';
   this.combo=0;this.misses++;
   const details={beat:g.beat,reason,error:e,inputMs:this.stroke?this.stroke.delta*1000:null,
     ms:this.crossing?this.crossing.delta*1000:null};
   this.nextGate();
   if(!g.orbit&&!this.air){this.returning=.37;this.input.goal=this.theta-Math.max(0,Math.min(19,this.theta-8))}
   this.emit('miss',details);
  }
 }
 contact(title=false,time=this.time){
  const f=frame(this.s,this.faceAngle*D,time,this.bands,title);
  f.velocity=f.along.clone().multiplyScalar(15).addScaledVector(f.across,this.omega*D);
  this.speed=this.air?this.air.v.clone().setY(this.air.velY).length():f.velocity.length();
  this.curvature=f.bend;
  if(this.air)f.p.copy(this.air.p);
  return f;
 }
}
