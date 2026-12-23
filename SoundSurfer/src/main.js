import {View} from './view.js';
import {Ride,nearest,errAngle} from './game.js';
import {ScoreAudio} from './music.js';
import {clamp,smooth} from './sea.js';
import {BEAT,DURATION,GOOD} from './tempo.js';
const $=id=>document.getElementById(id),canvas=$('sea');
let stage='loading',view,ride,last=0,elapsed=0,muted=false,attract=0,resultsAt=0;
const keys=new Set;
const song=new ScoreAudio;
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const beatLights=Array.from($('meter').children);
let previousText='',lastGrade=null;
const setStage=s=>{document.body.dataset.stage=stage=s};
function sound(){
 muted=!muted;song.mute(muted);
 $('sound').classList.toggle('muted',muted);
 $('sound').setAttribute('aria-label',muted?'开启声音':'静音');
 $('sound').title=(muted?'开启声音':'静音')+' · M';
}
function event(e){
 view.event(e);
 if(stage==='play')song.fx(e);
 if(e.type==='align'||e.type==='touch'||e.type==='finish')return;
 if(e.type==='jump'&&lastGrade&&e.t-lastGrade.t<.1)return;
 if(e.type==='orbit'&&lastGrade&&e.t-lastGrade.t<.1)return;
 if(e.type==='good'||e.type==='perfect')lastGrade=e;
 const reasons={'NO STROKE':'漏拍 · 重拍松手','TOO LOW':'位置偏低','TOO HIGH':'位置偏高','OFF BEAT':'错过亮缝','TOO EARLY':'松手过早','HOLD WALL':'向右拖住','LOST GRIP':'失去支撑'};
 const labels={miss:reasons[e.reason]||e.reason,early:'太早 · 再点一次',perfect:'PERFECT',good:'GOOD',jump:'AIR',slip:'SIDE SLIP',land:'LANDED',drain:'LOST GRIP',orbit:'ORBIT'};
 const el=$('response');
 let grade=labels[e.type];
 if(e.type==='good'){
   const diff=Math.abs(e.inputMs)>Math.abs(e.ms)?e.inputMs:e.ms;
   grade+='  '+(diff>0?'晚':'早')+Math.round(Math.abs(diff))+' ms';
 }
 if(e.launch)grade+=' · AIR';
 if(e.orbit&&e.beat===88&&ride.orbit===5)grade+=' · ORBIT';
 el.textContent=grade+(e.bonus?'  +'+e.bonus:'');
 el.style.color=e.high?'var(--gold)':e.type==='perfect'||e.type==='land'?'var(--ice)':e.type==='miss'||e.type==='slip'?'#ffd3a3':'var(--white)';
 el.classList.remove('fly');void el.offsetWidth;el.classList.add('fly');
}
function hud(){
 const g=ride,b=g.beat;
 $('score').textContent=String(g.score).padStart(5,'0');
 $('combo').textContent=g.combo>1?'×'+String(g.combo).padStart(2,'0')+'  COMBO':'';
 $('runTime').textContent='00:'+String(Math.ceil(48-g.time)).padStart(2,'0');
 $('progress').firstElementChild.style.width=b/96*100+'%';
 const gate=g.next,ring=gate?.orbit&&b>78.8,span=ring?405:120;
 const dt=gate?gate.t-g.time:Infinity;
 const active=gate&&nearest(g.theta,gate);
 const inLine=active&&Math.abs(errAngle(g.theta,gate,active))<=active.tol;
 const armed=g.charge>.57&&active?.lip;
 const level=b-Math.floor(b), beatIndex=Math.floor(b)%4;
 const glow=Math.exp(-level*6.7);
 for(let j=0;j<4;j++){
  const l=beatLights[j];
  l.style.opacity=j===beatIndex?.79+.21*glow:.31;
  l.style.transform='scaleY('+(j===beatIndex?1.52+(reduced.matches?0:1.19*glow):1)+')';
  l.classList.toggle('strong',j===0||ring&&j===2);
 }
 $('meter').style.opacity=b<93?1:0;
 let msg='';
 if(b<4.5)msg='拖动对线　·　重拍松手';
 else if(g.air)msg=g.air.t+1.45>g.time?'按住旋转':'松开接浪';
 else if(b>76.65&&b<80.6)msg=g.braced?'HOLD THE WALL':'向右拖住　·　保持四秒';
 else if(b>20.5&&b<22)msg='LOW　/　<span>HIGH</span>';
 else if(gate&&!gate.orbit&&g.time>1){
  if(g.stroke)msg='';
  else if(dt<GOOD)msg=armed?'松手起跳':'松 手';
  else if(active.lip&&dt>1.02)msg=armed?'蓄力就绪':'向下拖动蓄力';
  else if(dt<=1.02&&(g.hitCount<3||g.misses&&g.combo<2))msg=dt>.5?'听两声预告':'下一拍松手';
  else if(g.hitCount===0&&dt>1.02)msg='白针对准亮线';
 }
 if(msg!==previousText){$('hint').innerHTML=msg;previousText=msg}
 $('hint').style.opacity=msg?1:0;
 $('hint').classList.toggle('strike',dt<GOOD&&!!msg&&!gate?.orbit);
 // The closing circle reaches the size of the needle on the accented kick.
 const cue=$('beatRing'),stageTime=clamp(dt/(2*BEAT),0,1);
 const visible=gate&&!g.air&&!gate.orbit&&dt<1.1&&!g.stroke;
 cue.style.opacity=visible?(inLine?.86:.55)*smooth(1.1,.96,dt):0;
 cue.style.width=cue.style.height=(18+(reduced.matches?0:42*stageTime))+'px';
 cue.style.color=!inLine?'#eeeeee':active.high?'var(--gold)':'var(--ice)';
 cue.classList.toggle('now',visible&&Math.abs(dt)<=GOOD);
 $('cursor').classList.toggle('tuned',!!inLine);
 const x=a=>100*clamp((a+(ring?18:10))/span,0,1)+'%';
 $('balance').style.opacity=gate&&!g.air&&b>1.6?.91:0;
 $('cursor').style.left=x(ring?g.theta:g.theta-Math.round(g.theta/360)*360);
 $('cursor').classList.toggle('charged',g.charge>.57||g.braced);
 for(const [n,id] of ['low','high'].entries()){
   const a=gate?.lines[n],el=$(id);el.style.display=a?'block':'none';
   if(a){el.style.left=x(a.angle);el.style.width=100*a.tol/span+'%';el.style.background=a.lip&&gate.t-g.time<.165?'white':''}
 }
}
function results(now){
 resultsAt=now;setStage('result');
 const g=ride;
 $('status').textContent=g.pass?'RIDE COMPLETE':g.normal<10?'CUTS  '+g.normal+' / 10':g.orbit<3?'ORBIT  '+g.orbit+' / 3':'EXIT MISSED';
 $('total').textContent=String(g.score).padStart(5,'0');
 $('perfect').textContent=String(g.perfect).padStart(2,'0');
 $('lines').textContent=String(g.high).padStart(2,'0');
 $('full').textContent=g.full?'YES':'—';
 song.stop();keys.clear();pointer=null;
}
async function start(){
 if(stage!=='title'&&stage!=='result')return;
 setStage('arming');view.reset();keys.clear();
 $('response').textContent='';lastGrade=null;previousText='';$('hint').innerHTML='';ride=new Ride(event);
 try{await song.start()}catch(e){console.error(e);$('error').textContent='无法启动音频，轻触重试';setStage('title');return}
 $('error').textContent='';elapsed=0;setStage('play');hud();
}
function sync(){
 if(stage!=='play')return;
 elapsed=clamp(song.ctx.currentTime-song.t0-song.outputLag,0,DURATION);
 const bands=song.update(elapsed);
 ride.advance(elapsed,bands);
}
async function pause(){
 if(stage==='play'){
   sync();ride.release(true);keys.clear();pointer=null;ride.key(0,false,false,false,true);
   setStage('paused');await song.ctx.suspend();
 }else if(stage==='paused'){
   await song.ctx.resume();last=performance.now()*.001;setStage('play');
 }
}
function draw(stamp){
 requestAnimationFrame(draw);

 const now=stamp*.001,dt=last?Math.max(.0001,now-last):1/60;last=now;
 if(stage==='paused'||stage==='arming')return;
 view.budget(dt);
 if(stage==='title'){
   attract+=Math.min(dt,.065);
   ride.theta=23+Math.sin(attract*.51)*2.9;ride.omega=0;
   view.render(ride,attract,true,dt);
 }else if(stage==='play'){
   sync();hud();view.render(ride,ride.time,false,dt);
   if(ride.done)results(now);
 }else if(stage==='result'&&now-resultsAt<1.2)view.render(ride,48+Math.min(.18,now-resultsAt),false,dt);
}
let pointer=null,px=0,py=0;
canvas.addEventListener('pointerdown',e=>{
 if(pointer!==null||e.button!==0)return;
 e.preventDefault();
 if(stage==='paused'){pause();return}
 if(stage==='title')start();
 if(!['arming','play'].includes(stage))return;
 sync();pointer=e.pointerId;canvas.setPointerCapture(pointer);px=e.clientX;py=e.clientY;ride.press();
});
function move(e){
 if(e.pointerId!==pointer)return;
 sync();ride.drag((e.clientX-px)/innerWidth,(e.clientY-py)/innerHeight);
 px=e.clientX;py=e.clientY;
}
canvas.addEventListener('pointermove',move);
function release(e){
 if(e.pointerId!==pointer)return;
 sync();ride.release(e.type!=='pointerup');pointer=null;
}
for(const type of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(type,release);
function keyboard(){
 const has=(...k)=>k.some(code=>keys.has(code));
 ride.key(Number(has('KeyD','ArrowRight'))-Number(has('KeyA','ArrowLeft')),has('Space','ArrowDown','KeyS'),has('ShiftLeft','ShiftRight'),has('KeyW','ArrowUp'));
}
window.addEventListener('keydown',e=>{
 if(e.repeat||e.altKey||e.ctrlKey||e.metaKey)return;
 if(e.code==='KeyM'){sound();return}
 if(['KeyP','Escape'].includes(e.code)){pause();return}
 if(!['KeyW','KeyA','KeyD','KeyS','Space','Enter','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','ShiftLeft','ShiftRight'].includes(e.code))return;
 e.preventDefault();
 if(stage==='paused'){pause();return}
 if(stage==='title'||stage==='result')start();
 if(stage==='play'||stage==='arming'){sync();keys.add(e.code);keyboard()}
});
window.addEventListener('keyup',e=>{if(keys.delete(e.code)){sync();keyboard()}});
window.addEventListener('blur',()=>{if(keys.size){keys.clear();ride.key(0,false,false,false,true)}});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&stage==='play')pause()});
$('sound').addEventListener('click',sound);
$('again').addEventListener('click',start);
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();if(stage==='play')pause();$('error').textContent='GRAPHICS PAUSED'});
canvas.addEventListener('webglcontextrestored',()=>{$('error').textContent='';view.resize()});
try{
 view=new View(canvas);ride=new Ride();ride.theta=23;
 view.render(ride,0,true,.016);
 setStage('title');window.addEventListener('resize',()=>{view.resize();if(stage==='paused'||stage==='result')view.render(ride,ride.time,false,.02)});
 requestAnimationFrame(draw);

}catch(e){
 $('error').textContent='请使用支持 WebGL 2 的浏览器打开';
 $('loading').style.display='none';console.error(e);
}
