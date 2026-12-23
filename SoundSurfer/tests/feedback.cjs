// Public browser controls only. Observe a parallel AnalyserNode after the
// game's volume control. The browser itself is silent during automation.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
(async()=>{
 const browser=await chromium.launch({channel:process.env.BROWSER||'chrome',args:['--mute-audio']});
 const out=process.env.OUT||'captures';fs.mkdirSync(out,{recursive:true});
 const results={version:browser.version(),errors:[],grades:[]};
 try{
  const p=await browser.newPage({viewport:{width:1120,height:720}});
  p.on('pageerror',e=>results.errors.push(e.message));
  await p.goto(process.env.SURF_URL||'http://127.0.0.1:48120/');
  await p.waitForSelector('[data-stage=title]');
  await p.evaluate(()=>{
    const original=AudioNode.prototype.connect;
    AudioNode.prototype.connect=function(dst,...args){
      if(dst===this.context.destination){
        const tap=this.context.createAnalyser();tap.fftSize=2048;
        original.call(this,tap);window.readLevel=()=>{
          const buf=new Float32Array(2048);tap.getFloatTimeDomainData(buf);
          return Math.sqrt(buf.reduce((s,x)=>s+x*x,0)/buf.length);
        };
      }
      return original.call(this,dst,...args);
    };
  });
  const at=t=>p.waitForFunction(t=>parseFloat(document.querySelector('#progress i').style.width)*.48>=t,t,{timeout:12000});
  const grade=async(stage,expected,score)=>{
    const info=await p.evaluate(()=>[document.querySelector('#response').textContent,+document.querySelector('#score').textContent,readLevel()]);
    results.grades.push([stage,...info]);
    assert.match(info[0],expected);assert.equal(info[1],score);
  };
  const aim=async theta=>{
    const a=await p.evaluate(()=>parseFloat(document.querySelector('#cursor').style.left)*1.2-10);
    await p.mouse.move(460,500);await p.mouse.down();await p.mouse.move(460+1120*(theta-a)/250,500,{steps:3});
  };
  await p.keyboard.press('Enter');await at(.25);
  results.startRms=await p.evaluate(()=>readLevel());
  await p.keyboard.press('m');await p.waitForTimeout(240);
  results.mutedRms=await p.evaluate(()=>readLevel());
  await p.keyboard.press('m');await at(.98);
  results.restoredRms=await p.evaluate(()=>readLevel());
  await p.keyboard.press('p');await p.waitForSelector('[data-stage=paused]');
  const progress=()=>p.locator('#progress i').evaluate(el=>el.style.width);
  const before=await progress();await p.waitForTimeout(380);results.paused=before===await progress();
  await p.keyboard.press('p');await at(1.6);await aim(25);
  // No release in time despite being at the centre of the wave.
  await at(4.26);await grade('held',/漏拍/,0);await p.mouse.up();
  await at(4.6);await aim(65);await at(5.69);await p.mouse.up();
  await at(6.25);await grade('released early',/过早/,0);
  await at(6.67);await aim(30);await at(8.089);await p.mouse.up();
  await at(8.23);await grade('released late',/GOOD/,100);
  await at(8.69);await aim(75);await at(9.98);await p.mouse.up();
  await at(10.19);await grade('on beat',/PERFECT/,250);
  await at(10.64);await aim(32);await at(11.98);await p.keyboard.press('Space');
  await at(12.2);await grade('Space',/PERFECT/,400);
  assert.ok(results.mutedRms<.00001&&results.startRms>.001&&results.restoredRms>.001&&results.paused);
  assert.equal(results.errors.length,0);results.passed=true;
 }finally{
  console.log(JSON.stringify(results,null,2));
  fs.writeFileSync(path.join(out,'feedback.json'),JSON.stringify(results,null,2));
  await browser.close();
 }
})().catch(err=>{console.error(err);process.exitCode=1});
