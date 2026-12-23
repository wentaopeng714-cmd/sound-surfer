// Compare the same physical contact with three different release times.
// Synthesize each mix with the shipping ScoreAudio and keep the same gain.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {Ride} from '../src/game.js';
const out=process.env.OUT||'captures';
fs.mkdirSync(out,{recursive:true});
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'sound-surfer-'));
const hz=44100,samples=t=>Math.round(t*hz);
const report={rate:hz,channels:2,events:[],difference:[]};
const mixes=[];
const preview=Buffer.alloc(44+samples(8.8)*4);
try{
 for(const [name,release] of [['miss',null],['good',4.1],['perfect',4]]){
  const g=new Ride();
  g.advance(.5);g.press();g.drag(.10,0);
  if(release!==null){g.advance(release);g.release()}
  g.advance(5.5);
  const hit=g.log.find(e=>e.beat===8&&['perfect','good','miss'].includes(e.type));
  assert.equal(hit.type,name);
  assert.ok(Math.abs(hit.ms)<.05);
  report.events.push(hit);
  const json=path.join(tmp,name+'.json'),wav=path.join(tmp,name+'.wav');
  fs.writeFileSync(json,JSON.stringify(g.log));
  execFileSync(process.execPath,['tests/score.cjs',wav,json,'6'],{stdio:'inherit'});
  const file=fs.readFileSync(wav);
  if(!mixes.length){
   file.copy(preview,0,0,44);preview.writeUInt32LE(preview.length-8,4);preview.writeUInt32LE(preview.length-44,40);
  }
  const data=file.subarray(44),len=samples(2.8);
  mixes.push(data);
  for(let i=0;i<len;i++){
   const fade=Math.min(1,i/samples(.02),(len-i-1)/samples(.07));
   for(let side=0;side<2;side++){
    const pcm=data.readInt16LE(4*(i+samples(2.68))+side*2);
    preview.writeInt16LE(Math.round(pcm*fade),44+4*(i+samples(3*(mixes.length-1)))+side*2);
   }
  }
 }
 const diff=(a,b,start,end)=>{
  let energy=0;
  for(let i=samples(start)*4;i<samples(end)*4;i+=2){
   const d=(a.readInt16LE(i)-b.readInt16LE(i))/32768;
   energy+=d*d;
  }
  return Math.sqrt(energy/((samples(end)-samples(start))*2));
 };
 for(const [i,j] of [[0,1],[0,2],[1,2]]){
  const before=diff(mixes[i],mixes[j],2.7,3.95),after=diff(mixes[i],mixes[j],4,4.5);
  const pair=[report.events[i].type,report.events[j].type];
  report.difference.push({pair,beforeRms:before,afterRms:after});
  assert.ok(before<.001&&after>.02,JSON.stringify(report.difference));
 }
 fs.writeFileSync(path.join(out,'BeatFeedback.wav'),preview);
 fs.writeFileSync(path.join(out,'contrast.json'),JSON.stringify(report,null,2));
 console.log(JSON.stringify(report,null,2));
}finally{fs.rmSync(tmp,{recursive:true,force:true})}
