// Read the stereo WAV produced by score.cjs, in the same PCM format.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {BAR,BEAT,BPM,DURATION} from '../src/tempo.js';
const wav=fs.readFileSync(process.argv[2]||'Foil.wav');
const hz=wav.readUInt32LE(24);
assert.equal(wav.readUInt16LE(22),2);
assert.equal(wav.readUInt16LE(34),16);
assert.equal((wav.length-44)/(hz*4),DURATION);
const rms=(time,duration)=>{
 let energy=0, n=Math.round(duration*hz)*2, pos=44+4*Math.round(time*hz);
 for(let i=0;i<n;i++)energy+=(wav.readInt16LE(pos+2*i)/32768)**2;
 return Math.sqrt(energy/n);
};
const db=x=>Number((20*Math.log10(x)).toFixed(2));
const bars=Array.from({length:DURATION/BAR},(_,k)=>db(rms(k*BAR,BAR)));
const ratios=[];
for(let t=BEAT;t<=DURATION-BAR;t+=BEAT)ratios.push(rms(t,.08)/rms(t-.1,.08));
const sorted=[...ratios].sort((a,b)=>a-b),m=ratios.length/2;
const report={BPM,hz,duration:DURATION,barRmsDbFS:bars,pulseDb:ratios.map(db),
 examined:ratios.length,positive:ratios.filter(r=>r>1).length,medianDb:db((sorted[m]+sorted[m-1])/2),
 loopGainDb:Number((bars[20]-bars[19]).toFixed(2))};
console.log(JSON.stringify(report,null,2));
assert.ok(report.positive>=85&&report.medianDb>6&&report.loopGainDb>3);
