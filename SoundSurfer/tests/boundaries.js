import {Ride} from '../src/game.js';
import assert from 'node:assert/strict';
for (const mode of ['mouse-up','space-down','space-up']) {
const scores=[];
for(const ms of [-165.1,-165,-164.9,-75.1,-75,-74.9,74.9,75,75.1,164.9,165,165.1]){
 const r=new Ride();r.press();r.drag(.1,0);
 if(mode==='space-up')r.key(0,true)
 r.advance(4+ms*.001);if(mode==='mouse-up')r.release();else r.key(0,mode==='space-down')
 r.advance(4.4);assert.equal(r.score,Math.abs(ms)>165?0:Math.abs(ms)>75?100:150);scores.push(r.score)
}
console.log(mode,scores)}
