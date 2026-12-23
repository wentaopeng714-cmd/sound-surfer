// Real-time, public-UI playthrough. No application internals, simulated clock,
// seek function or injected chart state are needed. Requires npm i -D playwright.
const {chromium}=require('playwright');
const fs=require('node:fs');
const path=require('node:path');
const mobile=process.argv.includes('--touch'), high=process.argv.includes('--high');
const mode=(mobile?'phone':'desktop')+(high?'-high':'-low');
const folder=path.join(process.env.OUT||'captures',mode);
fs.mkdirSync(folder,{recursive:true});
const w=mobile?390:1536,h=mobile?844:920;
(async()=>{
 const browser=await chromium.launch({channel:process.env.BROWSER||'chrome',headless:true,args:['--mute-audio']});
 const report={mode,w,h,browser:browser.version(),errors:[],inputs:[]};
 try{
 const p=await browser.newPage({viewport:{width:w,height:h},hasTouch:mobile,isMobile:mobile,deviceScaleFactor:mobile?2:1});
 p.on('pageerror',e=>report.errors.push(String(e)));
 p.on('console',m=>{if(m.type()==='error')report.errors.push(m.text())});
 const cdp=await p.context().newCDPSession(p);
 let x=.25,y=.51;
 const shots=[];
 const shot=async name=>{
  // Encoding a screenshot must never stall dispatch of the next gesture.
  if(process.argv.includes('--no-shots'))return;
  const job=p.screenshot({type:'jpeg',quality:97,path:path.join(folder,name+'.jpg')})
    .catch(e=>report.errors.push(String(e)));
  if(name==='result'||name==='00-title')await job;
  else shots.push(job);
 };
 const touching=async(type)=>{
  if(mobile)await cdp.send('Input.dispatchTouchEvent',{type:'touch'+type,touchPoints:type==='End'?[]:[{x:x*w,y:y*h,id:0,force:.74}]});
  else{
   if(type!=='End')await p.mouse.move(x*w,y*h,{steps:type==='Move'?3:1});
   if(type==='Start')await p.mouse.down();if(type==='End')await p.mouse.up();
  }
  report.inputs.push([type,x,y,await p.evaluate(()=>parseFloat(document.querySelector('#progress i').style.width)*.48)]);
 };
 const at=async t=>p.waitForFunction(t=>parseFloat(document.querySelector('#progress i').style.width)*.48>=t,t,{timeout:16000});
 const go=async(deg,pressure=false)=>{
  const angle=await p.evaluate(()=>parseFloat(document.querySelector('#cursor').style.left)*1.2-10);
  x+=(deg-angle)/250;y=pressure?.655:.51;
  await touching('Move');
 };
 await p.goto(process.env.SURF_URL||'http://127.0.0.1:48120/');
 await p.waitForSelector('[data-stage=title]');await p.waitForTimeout(1480);
 await shot('00-title');
 // An output meter in parallel with the destination verifies the post-mute
 // signal without a microphone, recording, or access to internal game state.
 await p.evaluate(()=>{
  const connect=AudioNode.prototype.connect;
  AudioNode.prototype.connect=function(dest,...args){
   if(dest===this.context.destination){
    const meter=this.context.createAnalyser();meter.fftSize=2048;
    connect.call(this,meter);window.testMeter=meter;
   }
   return connect.call(this,dest,...args);
  };
  window.framesLog=[];window.grades=[];window.levels=[];let prev=performance.now();
  const samples=new Float32Array(2048);
  new MutationObserver(()=>{grades.push([document.querySelector('#progress i').style.width,document.querySelector('#response').textContent])}).observe(document.querySelector('#response'),{childList:true});
  function tick(t){
   framesLog.push(t-prev);prev=t;
   if(window.testMeter){
    testMeter.getFloatTimeDomainData(samples);
    let sum=0;for(let i=0;i<samples.length;i++)sum+=samples[i]*samples[i];
    levels.push(Math.sqrt(sum/samples.length));
   }
   requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
 });
 await touching('Start');await at(.46);await go(25);
 await at(3.04);await shot('01-carve');
 await at(3.976);await touching('End');
 await at(4.24);await shot('02-cut');
 for(const [time,low,top] of [[6,65],[8,30],[10,75],[12,32,81],[14,12,72],[16,28,88],[20,58],[22,14],[24,76],[26,29],[28,16,70],[30,38,90],[32,13,86],[36,48],[38,14]]){
  await at(time-1.48);
  x=.46;y=.51;await touching('Start');
  const leap=high&&(time===16||time===32);
  await go(high&&top?top:low,leap);
  if([12,14,24,30].includes(time)){await at(time-.81);await shot('split-'+time)}
  await at(time-.024);await touching('End');
  if(leap){
    await at(time+.28);x=.4;y=.51;await touching('Start');
    await at(time+.91);await shot('air-'+time);
    await at(time+1.31);await touching('End');
    await at(time+2.22);await shot('land-'+time);
  }
 }
 await at(38.42);x=.46;y=.51;await touching('Start');await go(0);
 await at(39.20);await touching('End');
 await at(39.44);x=.38;y=.56;await touching('Start');
 await at(39.63);x+=.174;await touching('Move');
 for(let t of [40.74,41.88,42.54,43.59]){await at(t);await shot('orbit-'+t)}
 await at(44.049);await touching('End');
 await at(44.71);x=.36;await touching('Start');await go(34);
 await at(45.41);await shot('exit');await at(45.976);await touching('End');
 await p.waitForSelector('[data-stage=result]',{timeout:6000});await p.waitForTimeout(1110);await shot('result');
 Object.assign(report,await p.evaluate(()=>{
  const times=framesLog.filter(t=>t>1).sort((a,b)=>a-b);
  return {peakRms:Math.max(...levels),audibleFrames:levels.filter(x=>x>.005).length,result:document.querySelector('#result').innerText,grades,meanTicks:1000*times.length/times.reduce((a,b)=>a+b),p95FrameMs:times[Math.floor(times.length*.95)]};
 }));
 if(mobile)await p.tap('#again');else await p.click('#again');
 await p.waitForSelector('[data-stage=play]');await p.waitForTimeout(1150);
 await Promise.all(shots);
 report.retry=await p.locator('#score').innerText();
 console.log(report.result,report.retry,report.errors,report.meanTicks,report.grades);
 if(!report.result.includes('RIDE COMPLETE')||report.audibleFrames<100||report.errors.length||report.retry!=='00000')process.exitCode=1;
 }finally{fs.writeFileSync(path.join(folder,'events.json'),JSON.stringify(report,null,2));await Promise.race([browser.close(),new Promise(r=>setTimeout(r,4500))])}
})().then(()=>process.exit(process.exitCode||0),e=>{console.error(e);process.exit(1)});
