// Clean stereo render of Foil. The in-game mix also reacts to the player.
const {chromium}=require('playwright');
const fs=require('node:fs');
const source=require('esbuild').buildSync({stdin:{contents:"import {ScoreAudio} from './src/music.js';window.ScoreAudio=ScoreAudio;",resolveDir:process.cwd()},bundle:true,write:false,format:'iife'}).outputFiles[0].text;
const file=process.argv[2]||'Foil.wav', events=process.argv[3]?JSON.parse(fs.readFileSync(process.argv[3],'utf8')):[];
const duration=Number(process.argv[4]||48);
(async()=>{
 const browser=await chromium.launch({channel:process.env.BROWSER||'chrome'});
 try{
  const p=await browser.newPage();
  await p.addScriptTag({content:source});
  const size=await p.evaluate(async({duration,events})=>{
   const song=new ScoreAudio(),hz=44100;
   const ctx=song.ctx=new OfflineAudioContext(2,Math.ceil(hz*(duration+.25)),hz);
   ctx.resume=()=>Promise.resolve();
   Object.defineProperty(ctx,'currentTime',{value:0,writable:true,configurable:true});
   await song.start();clearInterval(song.timer);
   let index=0;
   for(let i=0;i<=duration*240;i++){
    ctx.currentTime=song.t0+i/240;
    if(i%60===0)song._queue();
    while(index<events.length&&events[index].t<=i/240+1e-7)song.fx(events[index++]);
   }
   delete ctx.currentTime;
   const audio=await ctx.startRendering();song.stop();
   const out=new Int16Array(duration*hz*2);
   for(let side=0;side<2;side++){
    const ch=audio.getChannelData(side);
    for(let i=0;i<duration*hz;i++)out[2*i+side]=Math.round(32767*ch[i+Math.floor(hz*song.t0)]);
   }
   window.pcm=new Uint8Array(out.buffer);return window.pcm.length;
  },{duration,events});
  const data=Buffer.alloc(44);
  data.write('RIFF');data.writeUInt32LE(36+size,4);data.write('WAVEfmt ',8);data.writeUInt32LE(16,16);
  data.writeUInt16LE(1,20);data.writeUInt16LE(2,22);data.writeUInt32LE(44100,24);data.writeUInt32LE(176400,28);
  data.writeUInt16LE(4,32);data.writeUInt16LE(16,34);data.write('data',36);data.writeUInt32LE(size,40);
  const buffers=[data];
  for(let i=0;i<size;i+=49152){
   const chunk=await p.evaluate(off=>btoa(String.fromCharCode(...pcm.subarray(off,off+49152))),i);
   buffers.push(Buffer.from(chunk,'base64'));
  }
  fs.writeFileSync(file,Buffer.concat(buffers));
 }finally{await browser.close()}
})();
