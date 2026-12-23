import { test } from 'node:test';
import assert from 'node:assert/strict';
import {Ride,gates,STEP} from '../src/game.js';
import {D,point,row,path} from '../src/sea.js';

const dtheta=a=>a-360*Math.round(a/360);
const steer=(g,to,y=0)=>{
 if(!g.input.pressed)g.press();
 g.drag((to-dtheta(g.input.goal))/250,y);
};
// Times are quantized to a 30Hz grid for identical input traces in both runs.
// No ride state is set by the test. Only the public gesture and key events are used.
function replay({rate=60,high=false,action='normal',badLanding=false}={}){
 const g=new Ride(),steps=new Map;
 const at=(s,action)=>steps.set(Math.round(s*rate),action);
 for(const [s,low,top] of [
  [.5,25],[4.5,65],[6.5,30],[8.5,75],[10.5,32,81],[12.5,12,72],[14.5,28,88],
  [18.5,58],[20.5,14],[22.5,76],[24.5,29],[26.5,16,70],[28.5,38,90],[30.5,13,86],[34.5,48],[36.5,14],[38.5,0]
 ])at(s,()=>steer(g,high&&top?top:low,high&&(s===14.5||s===30.5)?.138:0));
 for(const gate of gates){
  if(!gate.orbit&&!gate.final&&!(high&&gate.lip))at(gate.t,()=>g.release());
 }
 at(46,()=>g.release());
 if(high)for(const s of [16,32]){
  at(s+1/15,()=>g.release());
  at(s+(badLanding?8/15:.2),()=>g.press());
  at(s+(badLanding?2.2:1.3),()=>g.release());
 }
 at(39.4,()=>g.release());
 if(action==='normal'){
  at(40,()=>{g.press();g.drag(.174,0)});at(44,()=>g.release());
 }else if(action==='late'){
  at(40.6,()=>g.key(1,false,true));at(42.3,()=>g.key(1));at(44.1,()=>g.key(0));
 }else if(action==='drop'){
  at(40,()=>g.key(1));at(42,()=>g.key(0));
 }
 at(44.8,()=>steer(g,34));
 for(let i=0;i<=48*rate;i++){
  g.advance(i/rate);steps.get(i)?.();
 }
 return g;
}
test('01 · 48 s / 720 m · full low route without flight',()=>{
 const g=replay();
 assert.deepEqual([g.score,g.normal,g.high,g.orbit,g.perfect,g.lands,g.pass,g.full],[3300,16,0,5,22,0,true,true]);
 assert.equal(g.s,720);assert.equal(g.time,48);assert.equal(g.exited,true);
 assert.equal(new Set(gates.map(g=>g.beat)).size,22);
});
test('02 · both charged high lips, world gravity, two stable intersections',()=>{
 const g=replay({high:true});
 assert.deepEqual([g.score,g.high,g.orbit,g.perfect,g.lands,g.pass,g.full],[3900,6,5,22,2,true,true]);
 const land=g.log.filter(e=>e.type==='land');
 assert.equal(land.length,2);
 for(const [i,e]of land.entries()){
  const j=g.log.filter(e=>e.type==='jump')[i];
  assert.ok(Math.abs(e.duration-2)<.015);
  assert.ok(Math.abs(j.vy-e.impact-9.81*e.duration)<.05);
  assert.ok(e.error<18);
 }
});
test('03 · inverted input keeps the same sign; recoverable speed cap',()=>{
 const g=new Ride();g.advance(40);g.press();g.drag(.175,0);g.advance(42);
 assert.ok(g.theta>172&&g.theta<180);const t=g.theta;g.advance(42.2);
 assert.ok(g.theta>180&&g.theta>t&&g.omega>89);
 g.drag(.25,0);g.advance(42.6);assert.ok(g.omega>124&&g.omega<=125);
 g.drag(-.8,0);g.advance(42.95);assert.ok(g.omega<0);
});
test('04 · mesh join, unwrapped crossing at 360°, continuous exit',()=>{
 const g=new Ride();g.advance(40);g.key(1);
 let prev=g.contact().p,theta=0,maxDist=0;
 for(let j=1;j<=1140;j++){
  g.advance(40+j*STEP);const pos=g.contact().p;
  assert.ok(Math.abs(g.theta-theta)<.525);
  maxDist=Math.max(maxDist,prev.distanceTo(pos));prev=pos;theta=g.theta;
 }
 assert.ok(maxDist<.145,'largest step: '+maxDist);
 assert.ok(theta>360);
 const q=row(630,42);
 assert.ok(point(q,Math.PI*1.5).distanceTo(point(q,-Math.PI*.5))<1e-7);
 assert.ok(point(q,Math.PI*2).distanceTo(point(q,0))<1e-7);
 g.advance(46);assert.ok(g.contact().p.distanceTo(point(row(g.s,46),dtheta(g.theta)*D))<1e-6);
});
test('05 · idle never clears',()=>{
 const g=new Ride();g.advance(48);
 assert.equal(g.score,0);assert.equal(g.hitCount,0);assert.ok(!g.pass&&!g.full);
});
test('06 · permanent maximum input cannot clear',()=>{
 for(const mode of [0,1]){
  const g=new Ride();
  if(mode){g.press();g.drag(1,0)}else g.key(1,false,true);
  g.advance(48);assert.ok(!g.pass&&!g.full&&g.normal<10);
 }
});
test('07 · 600 ms late, catch up; support loss retains only earned checkpoints',()=>{
 const late=replay({action:'late'}),drop=replay({action:'drop'});
 assert.ok(late.log.some(e=>e.type==='miss'&&e.beat===82));
 assert.ok(late.orbit===3&&late.pass&&!late.full);
 assert.ok(drop.log.some(e=>e.type==='drain'));
 assert.equal(drop.orbit,3);assert.ok(drop.exited&&drop.pass&&!drop.full);
 assert.deepEqual(drop.log.filter(e=>e.orbit).map(e=>e.beat),[80,82,84]);
});
test('08 · unit-speed path and a nondegenerate tangent frame at every beat',()=>{
 const g=new Ride();
 for(let j=1;j<=96;j++){
  g.advance(j/2,{low:.76,mid:.72,high:.94});
  const a=path(g.s-.125),b=path(g.s+.125);
  assert.ok(Math.abs(Math.hypot(a.x-b.x,a.z-b.z)-.25)<.0001);
  const f=g.contact();assert.ok(Math.abs(f.normal.length()-1)<.000001&&Math.abs(f.normal.dot(f.dir))<.00001);
  assert.ok(f.q.amp<=.12&&Number.isFinite(g.curvature));
  assert.equal(f.p.distanceTo(point(f.q,g.theta*D)),0);
 }
});
test('09 · identical hit times, score and landing angles at 30 and 60 fps',()=>{
 for(const opts of [{},{high:true},{action:'late'},{high:true,badLanding:true}]){
  assert.deepEqual(replay({...opts,rate:30}).log,replay({...opts,rate:60}).log);
 }
});
test('10 · unstable spin loses the landing bonus, then regains the face',()=>{
 const g=replay({high:true,badLanding:true});
 const slips=g.log.filter(e=>e.type==='slip');
 assert.equal(slips.length,2);assert.ok(slips.every(e=>e.error>=18&&e.bonus===0));
 assert.equal(g.full,false);assert.ok(g.pass&&g.normal===16&&g.lands===0);
});
test('11 · timing determined by swept slit contact and actual angular position',()=>{
 for(const [delta,label]of [[-19,'good'],[-7,'perfect'],[7,'perfect'],[18,'good'],[23,'miss']]){
  const g=new Ride();steer(g,25+delta);g.advance(4);g.release();g.advance(4.2);
  const e=g.log.find(e=>['perfect','good','miss'].includes(e.type));assert.equal(e.type,label);
  if(label!=='miss')assert.ok(Math.abs(e.ms-delta/22*144)<.05);
 }
});
test('12 · ordinary release cannot launch; relative 40% displacement = 100°',()=>{
 const g=new Ride();g.press();g.drag(.4,.16);g.advance(1.4);
 assert.ok(g.theta>99.5&&g.theta<=100&&g.charge>.57);
 g.release();g.advance(2);assert.ok(!g.air&&g.charge<.02);
 const plain=new Ride();steer(plain,88);plain.advance(16);plain.release();assert.ok(!plain.air);
});
test('13 · a right hold made during the pre-orbit cue survives the transition',()=>{
 for(const start of [38.34,38.8,39.15,39.55,39.67,39.68,39.8,40]){
  const g=new Ride();g.advance(start);g.press();g.drag(.17,0);g.advance(44.2);
  assert.equal(g.orbit,5,'hold at '+start);
 }
});
test('14 · reversing at the end of the orbit never snaps onto the open face',()=>{
 for(const turnAt of [42.75,42.8,42.9,43,43.2,43.5,43.7,43.9,44.1,44.4]){
  const g=new Ride();g.advance(40);g.key(1);g.advance(turnAt);g.key(-1);
  let prev=g.contact().p;
  while(g.time<47.5){
    const old=g.theta;g.step();
    assert.ok(Math.abs(g.theta-old)<.522);
    const p=g.contact().p;assert.ok(p.distanceTo(prev)<.14);prev=p;
  }
 }
});
test('15 · same centre crossing, different release times have different grades',()=>{
 for(const [ms,label,score] of [[-250,'miss',0],[-150,'good',100],[-100,'good',100],[-75,'perfect',150],[0,'perfect',150],[75,'perfect',150],[100,'good',100],[158,'good',100],[205,'miss',0],[null,'miss',0]]){
  const g=new Ride();steer(g,25);
  if(ms!==null){g.advance(4+ms*.001);g.release()}
  g.advance(4.45);
  const e=g.log.find(x=>['perfect','good','miss'].includes(x.type));
  assert.equal(e.type,label,'release '+ms);assert.equal(g.score,score);
  assert.ok(Math.abs(e.ms)<1,'board at the centre');
 }
});
test('16 · holding on the exact centre never earns automatic ordinary cuts',()=>{
 const g=new Ride();
 for(const gate of gates.slice(0,16)){
   g.advance(gate.t-1.4);g.release(true);steer(g,gate.lines[0].angle);g.advance(gate.t+.24);
 }
 assert.equal(g.normal,0);assert.equal(g.score,0);
 assert.equal(g.log.filter(e=>e.type==='miss').length,16);
});
test('17 · one press/release pair cannot claim two awards; cancellation is silent',()=>{
 const g=new Ride();steer(g,25);g.advance(3.96);g.release(true);g.advance(4.01);
 assert.equal(g.score,0);g.press();g.release();
 for(let j=0;j<5;j++){g.press();g.release();g.key(0,true);g.key(0)}
 assert.equal(g.score,150);assert.equal(g.index,1);
});
test('18 · charged early lift waits for physical contact before launching',()=>{
 for(const t of [15.93,31.93]){
  const g=new Ride();g.advance(t-1.7);steer(g,t<20?88:86,.17);
  g.advance(t);g.release();assert.equal(g.air,null);
  g.advance(t+.16);assert.ok(g.air);
  const hit=g.log.find(e=>e.type==='perfect'&&e.high);
  assert.ok(hit.launch&&hit.inputMs<=-65);
  assert.ok(Math.abs(hit.when-g.air.t)<.005);
 }
});
test('19 · keyboard strike, wrong angle, no grip, and a real recovery after an early attempt',()=>{
 const g=new Ride();steer(g,25);g.advance(4);g.key(0,true);g.advance(4.05);g.key(0);
 assert.equal(g.perfect,1);
 const wrong=new Ride();steer(wrong,81);wrong.advance(4);wrong.release();wrong.advance(4.3);
 assert.equal(wrong.score,0);assert.equal(wrong.log.at(-1).reason,'TOO HIGH');
 const retry=new Ride();steer(retry,25);retry.advance(3.7);retry.release();retry.advance(4.015);retry.press();retry.release();assert.equal(retry.perfect,1);
 const idle=new Ride();idle.advance(44.5);assert.equal(idle.orbit,0);
});
test('20 · both edges of each input window are inclusive on the audio clock, between physics steps',()=>{
 for(const sign of [-1,1])for(const [ms,label] of [[74.9,'perfect'],[75,'perfect'],[75.1,'good'],[164.9,'good'],[165,'good'],[165.1,'miss']]){
  for(const source of ['release','key']){
   const g=new Ride();steer(g,25);g.advance(4+sign*ms/1000);
   if(source==='key')g.key(0,true);else g.release();
   g.advance(4.3);
   const e=g.log.find(x=>['good','perfect','miss'].includes(x.type));
   assert.equal(e.type,label,source+' at '+sign*ms+' ms');
   if(label!=='miss')assert.ok(Math.abs(e.inputMs-sign*ms)<1e-6);
  }
 }
});
