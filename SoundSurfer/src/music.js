// "Foil" · an original 24-bar score for SOUND SURFER. Times in the chart are
// sixteenth notes. No decoding, downloads, random note choices or wall-clock sync.
import {BEAT as beat, BAR as bar, DURATION, hitBeats, orbitBeat} from './tempo.js';
const tick = beat/4;
const freq = key => 440 * Math.pow(2, (key - 69) / 12);
const unit = x => Math.max(0, Math.min(1, x));
const gain = (ctx, value, dest) => {
  const node = ctx.createGain();
  node.gain.value = value;
  if (dest) node.connect(dest);
  return node;
};
const filter = (ctx, type, hz, q = 0.6) => {
  const node = ctx.createBiquadFilter();
  node.type = type;
  node.frequency.value = hz;
  node.Q.value = q;
  return node;
};
function pan(ctx, amount, dest) {
  if (!amount || !ctx.createStereoPanner) return dest;
  const n = ctx.createStereoPanner();
  n.pan.value = amount;
  n.connect(dest);
  return n;
}

// Bass, open chord voicing, upper extensions. F# minor, with a raised seventh
// before the two releases. The two airborne measures leave room for the rider.
const harmony = {
  F: [30, 54, 61, 64, 69, 73, 80],
  D: [38, 50, 57, 61, 66, 73, 76],
  A: [33, 52, 57, 61, 64, 71, 76],
  E: [28, 52, 59, 64, 68, 71, 78],
  B: [35, 54, 59, 62, 66, 73, 76],
  C: [37, 56, 59, 61, 65, 68, 73]
};
const chart = [...'FD FDAE DE FD FDAE BC DE BC FDEF'.replace(/ /g, '')].map(k => harmony[k]);
const motif = [
  // onset, pitch, gate
  [[0,61,4], [6,64,2], [9,66,4], [14,69,2]],
  [[2,68,2], [5,66,5], [12,61,3]],
  [[0,64,5], [7,61,2], [10,59,3], [14,61,1]],
  [[2,59,4], [9,56,2], [12,59,2], [15,64,1]],
  [[0,66,6], [8,64,2], [11,62,4]],
  [[0,61,3], [6,59,2], [10,56,2], [14,65,2]],
  [[0,69,6], [7,68,2], [10,66,5]],
  [[0,68,3], [6,71,4], [11,68,2], [14,64,2]],
  [[0,66,10]]
];
const song = [-1,-1,-1,-1, 2,3,4,7, 0,1,0,1, 2,3,4,5, 6,7,4,5, 0,6,7,8];
const arp = [2,4,5,3, 2,4,3,5, 4,2,5,3, 2,5,4,3];

// Short physical drum models, rendered once at first interaction. The kick's
// resonator settles onto F#1. Clap is a cascade of four damped noise bursts.
function makeKit(ctx) {
  let seed = 1983;
  const noise = () => {
    seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5;
    return seed / 2147483648;
  };
  const hz = Math.min(ctx.sampleRate, 48000);
  const sample = (sec, fn, channels = 1) => {
    const b = ctx.createBuffer(channels, Math.ceil(hz * sec), hz);
    for (let c = 0; c < channels; c++) {
      const data = b.getChannelData(c);
      for (let i = 0; i < data.length; ++i) data[i] = fn(i / hz, c);
    }
    return b;
  };
  const kick = sample(.52, t => {
    const phase = 46.25*t + 3.33*(1-Math.exp(-33*t)) + .73*(1-Math.exp(-410*t));
    const wave = Math.sin(2*Math.PI*phase);
    const body = Math.tanh(1.45*wave + .17*Math.sin(4*Math.PI*phase));
    // A beater and a short harmonic knock carry the pulse on small speakers.
    const tap = .28*Math.sin(8*Math.PI*phase)*Math.exp(-22*t)
              + .21*Math.sin(2*Math.PI*(830*t+4.8*(1-Math.exp(-535*t))))*Math.exp(-117*t);
    return unit(3700*t)*unit((.52-t)*16) *
      (body*Math.exp(-7.6*t)+tap+noise()*.18*Math.exp(-248*t));
  });
  let dark = 0, bright = 0;
  const clap = sample(.32, t => {
    const v = noise();
    dark += .105*(v-dark);
    bright += .56*(v-bright);
    const pulse = t < .032 ? Math.exp(-(t % .0108)*268) : Math.exp(-21*(t-.032));
    return (bright-dark)*pulse + .13*Math.sin(1220*t)*Math.exp(-28*t);
  });
  let slow = 0;
  const hat = sample(.32, t => {
    const v = noise();
    slow += .74*(v-slow);
    return (v-slow)*Math.exp(-15*t)*unit(1700*t);
  });
  const air = sample(2.5, () => noise(), 2);
  const room = sample(1.65, t => noise()*Math.exp(-4.4*t)*unit((t-.014)*49), 2);
  // The two lead-in notes have a hollow, short attack. The player plays
  // the longer, harmonically bright answer on a separate instrument.
  const guide = sample(.32,t=>{
    const u=2*Math.PI*440*t;
    return unit(1300*t)*(.68*Math.sin(u+.8*Math.exp(-65*t)*Math.sin(2*u))*Math.exp(-20*t)
      +.23*Math.sin(2.89*u)*Math.exp(-35*t)+.19*Math.sin(4*u)*Math.exp(-69*t));
  });
  const mallet = sample(.94,t=>{
    const u=2*Math.PI*440*t;
    const bell=Math.sin(u+1.75*Math.sin(2*u)*Math.exp(-39*t))
       +.41*Math.sin(u*1.998)*Math.exp(-6*t)+.33*Math.sin(u*3.01)*Math.exp(-17*t)
       +.14*Math.sin(u*5.012)*Math.exp(-31*t);
    return unit(2000*t)*Math.tanh(.93*bell)*Math.exp(-6.5*t);
  });
  const palm = sample(.37,t=>{
    const f=2*Math.PI*(171*t+1.26*(1-Math.exp(-89*t)));
    return unit(2800*t)*(.65*Math.sin(f)+.23*Math.sin(2*f)+.21*noise()*Math.exp(-92*t))*Math.exp(-17*t);
  });
  const crack = sample(.34,t=>{
    const f=2*Math.PI*(206*t+.94*(1-Math.exp(-71*t)));
    return unit(1800*t)*(.71*Math.sin(f)*Math.exp(-25*t)
      +.79*noise()*Math.exp(-27*t)+.14*Math.sin(3*f)*Math.exp(-54*t));
  });
  const fall = sample(.29,t=>{
    const f=2*Math.PI*(74*t+29*(1-Math.exp(-14*t)));
    return unit(900*t)*unit((.29-t)*28)*Math.tanh(1.24*Math.sin(f)+.5*Math.sin(2*f)+.12*noise())*Math.exp(-8*t);
  });
  return {kick, clap, hat, air, room, guide, mallet, palm, crack, fall};
}

export class ScoreAudio {
  constructor() {
    this.muted = false;
    this.t0 = 0;
    this.bands = {low: 0, mid: 0, high: 0};
    this.run = 0;
  }

  async start() {
    this.stop();
    const token = this.run;
    if (!this.ctx || this.ctx.state === 'closed') {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)({latencyHint: 'interactive'});
      this.kit = null;
    }
    const c = this.ctx;
    // Resume in the original gesture, including on Safari. Create the kit while
    // the device spins up, then take the origin from the actual audio clock.
    const ready = c.resume();
    if (!this.kit) this.kit = makeKit(c);
    await ready;
    if (token !== this.run) return;
    this._patch(c);
    this.t0 = c.currentTime + .055;
    // Match the visual crossing and the input clock to the audible beat.
    this.outputLag = Math.max(0,Math.min(.11,(c.outputLatency||0)+(c.baseLatency||0)));
    this.next = 0;
    this._queue();
    this.timer = setInterval(() => this._queue(), 120);
    this.master.gain.setValueAtTime(.82, this.t0 + 46.6);
    this.master.gain.linearRampToValueAtTime(0, this.t0 + DURATION);
  }

  _patch(c) {
    this.out = gain(c, this.muted ? 0 : 1, c.destination);
    this.scope = c.createAnalyser();
    this.scope.fftSize = 2048;
    this.scope.smoothingTimeConstant = .55;
    this.scope.minDecibels = -90;
    this.scope.maxDecibels = -12;
    this.spectrum = new Uint8Array(this.scope.frequencyBinCount);
    this.scope.connect(this.out);
    const ceiling = c.createWaveShaper();
    // Soft knee before the output, symmetrical to avoid a DC bias.
    ceiling.curve = Float32Array.from({length: 2049}, (_, i) => {
      const x = i / 1024 - 1;
      const a = Math.abs(x);
      return a < .72 ? x : Math.sign(x)*(.72 + .235*Math.tanh((a-.72)/.235));
    });
    ceiling.connect(this.scope);
    this.master = gain(c, .82, ceiling);
    this.backing = gain(c, 1, this.master);
    this.rhythm = gain(c, 1, this.backing);
    this.guides = gain(c, 1, this.master);
    this.bed = gain(c, 1, this.backing);
    this.swells = gain(c, 1, this.bed);
    this.synth = gain(c, .85, this.swells);
    this.top = gain(c, .76, this.synth);
    this.hit = gain(c, 1, this.master);

    const reverb = c.createConvolver();
    reverb.buffer = this.kit.room;
    const roomIn = filter(c, 'highpass', 225);
    roomIn.connect(reverb);
    reverb.connect(gain(c, .41, this.backing));
    this.synth.connect(roomIn);
    this.hit.connect(gain(c, .51, roomIn));
    this.guides.connect(gain(c,.29,roomIn));
    this.rhythm.connect(gain(c, .08, roomIn));
    this.echoes = [];
    for (const sign of [-1, 1]) {
      const delay = c.createDelay(1);
      delay.delayTime.value = sign < 0 ? .375 : .5625;
      const returnBus = gain(c, 1, pan(c, .72*sign, this.backing));
      const hp = filter(c, 'highpass', 340);
      hp.connect(filter(c, 'lowpass', 3200)).connect(delay);
      delay.connect(returnBus);
      returnBus.connect(gain(c, .3, hp));
      returnBus.connect(gain(c, .42, roomIn));
      this.synth.connect(gain(c, .19, hp));
      this.hit.connect(gain(c, .14, hp));
      this.echoes.push(delay);
    }
  }

  // Schedule entire measures ahead. A long render frame does not move any note.
  _queue() {
    const now = this.ctx.currentTime;
    while (this.next < chart.length && this.t0 + this.next*bar < now + 1.35) {
      const n = this.next++;
      this._measure(n, this.t0 + n*bar);
    }
    if (this.next === chart.length) clearInterval(this.timer);
  }

  _sample(which, t, level, length, rate = 1, p = 0, bus = this.rhythm) {
    const c = this.ctx;
    const src = c.createBufferSource();
    src.buffer = this.kit[which];
    src.playbackRate.value = rate;
    // The player can thin the accompaniment, never the timekeeping kick.
    const v = gain(c, level, pan(c, p, which==='kick'?this.master:bus));
    if (length) {
      v.gain.setValueAtTime(level, t);
      v.gain.exponentialRampToValueAtTime(.00001, t+length);
    }
    src.connect(v);
    src.start(t);
    src.stop(t+(length || src.buffer.duration/rate));
  }

  _wind(t, d, strength, lo, hi, peak, bus = this.synth) {
    const c = this.ctx;
    const noise = c.createBufferSource();
    noise.buffer = this.kit.air;
    const f = filter(c, 'bandpass', lo, 1.35);
    f.frequency.setValueAtTime(lo, t);
    f.frequency.exponentialRampToValueAtTime(hi, t+d);
    const v = gain(c, 0, bus);
    const a = v.gain;
    a.setValueAtTime(0, t);
    a.linearRampToValueAtTime(strength, t+peak*d);
    a.linearRampToValueAtTime(0, t+d);
    noise.connect(f);
    f.connect(v);
    noise.start(t);
    noise.stop(t+d);
  }

  // Two oscillators share the moving filter of each voice. Note envelopes
  // include a release after the gate; all nodes have a finite source duration.
  _voice(kind, t, key, gate, level, p, color = 1) {
    const c = this.ctx;
    const bass = kind === 'bass', pad = kind === 'pad', lead = kind === 'lead', chord = kind === 'chord';
    const bus = bass ? this.swells : lead ? this.top : this.synth;
    const f = freq(key);
    const attack = pad ? .29 : lead ? .009 : .003;
    const release = pad ? .73 : bass ? .035 : lead ? .24 : .29;
    const end = t + gate + release;
    const v = gain(c, 0, pan(c, p, bus));
    const a = v.gain;
    a.setValueAtTime(0, t);
    a.linearRampToValueAtTime(level, t+attack);
    a.exponentialRampToValueAtTime(level*(pad ? .8 : bass ? .64 : lead ? .52 : .17), t+gate);
    a.exponentialRampToValueAtTime(.00001, end);
    const lp = filter(c, 'lowpass', (bass ? 570 : pad ? 430 : lead ? 3850 : 4600)*color, pad ? .48 : .92);
    const cut = lp.frequency;
    cut.setValueAtTime(cut.value, t);
    if (pad) cut.exponentialRampToValueAtTime(1800*color, t+.99);
    cut.exponentialRampToValueAtTime(f*(bass ? 2 : pad ? 1.95 : lead ? 2.2 : 1.05), t+(bass ? gate*.8 : gate));
    lp.connect(v);
    for (const side of [-1,1]) {
      const osc = c.createOscillator();
      osc.type = bass && side < 0 ? 'sine' : chord && side>0 ? 'square' : 'sawtooth';
      osc.frequency.value = f;
      osc.detune.value = side*(bass ? 0 : chord ? 11 : pad ? 7 : lead ? 5 : 2.5);
      if (!pad) {
        osc.frequency.setValueAtTime(f*(bass ? 1.14 : 1.017), t);
        osc.frequency.exponentialRampToValueAtTime(f, t+.021);
      }
      if ((bass||chord) && side > 0) osc.connect(gain(c, chord?.41:.68, lp));
      else osc.connect(lp);
      osc.start(t);
      osc.stop(end+.005);
    }
  }

  // Glass transients follow the current chord. The slightly stretched partials
  // decay sooner than the fundamental, like a struck piece of metal.
  _chime(t, key, vol, duration, p, dest = this.hit) {
    const c = this.ctx;
    const output = pan(c, p, dest);
    for (const [ratio, level, decay] of [[1,1,1],[2.004,.3,.62],[3.022,.11,.35]]) {
      const o = c.createOscillator();
      o.frequency.value = freq(key)*ratio;
      const v = gain(c, 0, output);
      const end = t+duration*decay;
      v.gain.setValueAtTime(0, t);
      v.gain.linearRampToValueAtTime(vol*level, t+.004);
      v.gain.exponentialRampToValueAtTime(.00001, end);
      o.connect(v);
      o.start(t);
      o.stop(end+.005);
    }
  }

  _measure(n, t) {
    const keys = chart[n];
    const air=n===8||n===16, drop=n>=20&&n<=22;
    const intro=n<2, end=n===23, breakdown=n===18||n===19;
    const rise=n===7||n===15||n===19;
    const time=i=>t+i*tick+(i%2?.008:0);
    const energy=drop?1.18:n>=10?1:n>=6?.92:.78;

    // F# minor: the four-on-the-floor stays dry and in front. Every two
    // bars the bass changes register. Air bars move the pulse to a floor tom.
    for(let b=0;b<4;b++) {
      const i=4*b, at=time(i), count=n*4+b;
      const cut=hitBeats.has(count);
      if(end&&b>0) break;
      const force=intro?(n===0?.39:.5):drop?.72:breakdown?.46:.62;
      const duck=this.swells.gain;
      duck.setValueAtTime(1,at-.006);
      duck.linearRampToValueAtTime(cut?.17:.32,at+.003);
      duck.exponentialRampToValueAtTime(1,at+(cut?.189:.146));
      if(air&&b>0){
        this._sample('palm',at,.245,0,b%2?.96:1.28);
        this._sample('hat',at+beat/2,.18,.155,1.17,.23);
      }else if(n===19&&b===3){
        // One beat of negative space before the loop, with an audible upbeat.
        this._sample('palm',at,.41,0,1.32);
      }else{
        const scale=b===0?1.13:b===2?1.01:.87;
        this._sample('kick',at,force*scale);
        this._sample('palm',at,(cut?.28:b===0?.21:.09),0,cut?1.12:1);
        if(cut)this._sample('hat',at,.30,0,.72,-.09);
      }
      if(air||end){
        if(!b)this._voice('bass',at+.042,keys[0],.76,.168,0,.51);
        continue;
      }
      if(n===0)continue;
      if(b%2&&!breakdown||n===19&&b===1){
        this._sample('crack',at,n<4?.168:.231,0,.965,.09);
        this._sample('clap',at+.01,drop?.45:.37,0,b===1?1:.93,-.098);
      }
      if(!(n===19&&b===3)){
        this._sample('hat',time(i+2),(intro?.225:.49)*energy,b===3?0:.237,.89,.26);
        if(n>=6&&!breakdown)this._sample('hat',time(i+1),.19,.09,1.2,-.33);
        if(n>=10&&!breakdown)this._sample('hat',time(i+3),.22,.14,1.06,-.25);
        if(n>=12&&n<=15&&b%2===0)this._sample('palm',time(i+3),.13,0,1.62,-.3);
      }
      if(intro||breakdown)continue;
      const rolling=n>=6, up=b===3||drop&&b===1;
      if(rolling)this._voice('bass',time(i+1),keys[0],.092,.121*energy,0,.81);
      this._voice('bass',time(i+2),keys[0]+(n>=12&&b===2?7:0),rolling?.099:.192,.211*energy,0,1.26);
      if(rolling)this._voice('bass',time(i+3),keys[0]+(up?12:0),.092,.139*energy,0,1.52);
    }

    for(let j=1;j<=4;j++){
      this._voice('pad',t,keys[j],1.94,(air||end||breakdown?.042:.028),
        [0,-.42,.28,.62,-.7][j],intro?.49:energy);
    }
    if(intro||air||end||breakdown){
      this._chime(t+.24,keys[4],.087,1.92,-.17,this.synth);
      this._chime(t+.75,keys[5],.059,1.47,.49,this.synth);
    }
    if(rise||n===1)this._wind(t,1.9,n===19?.21:.094,320,6920,.82);
    if(n===20||air||end||n===9||n===17)this._wind(t,1.69,.139,8200,590,.024);
    if(rise){
      const steps=n===19?[0,2,4,6,8,9,10,11,12,12.5,13,13.5]:[8,10,12,13,14,15];
      steps.forEach((j,k)=>{
        this._sample('crack',time(j),.065+.009*k,.11,.73+.044*k,.16);
        this._sample('clap',time(j)+.007,.06+.013*k,.13,.8+.055*k,-.17);
      });
    }
    if(n>0&&!end&&n!==19){
      for(let i=0;i<16;i++){
        if((intro||air||breakdown)&&![2,6,11,14].includes(i))continue;
        if((n<6&&i%2===0)||i%4===0)continue;
        const step=arp[i];
        this._voice('pluck',time(i),keys[step]+(n===16?12:0),.129,
          (i%4===2?.082:.049)*energy,.46*Math.sin(.93*i+n),.47+.029*i);
      }
    }
    if(song[n]>=0&&!breakdown){
      for(const [step,key,len]of motif[song[n]]){
        if(step===0&&hitBeats.has(n*4))continue; // lead slot belongs to the player
        this._voice('lead',time(step),key,len*tick,drop?.119:.081,.11,drop?1.16:.76);
      }
    }
    // An off-beat synth answer enters during the S wall, then opens up into
    // a wide, syncopated chord on the drop. Four quadrants, four additions.
    if((n>=10&&n<16)||drop){
      for(const i of (drop?[2,5,10,14]:[2,10])){
        for(const j of [1,2,3]){
          this._voice('chord',time(i),keys[j]+(drop?12:0),drop?.173:.119,
            drop?.052:.037,(j-2)*.65,drop?1.16:.57);
        }
      }
    }
    if(drop){
      for(let i=n===20?10:2;i<16;i+=4)
        this._chime(time(i),keys[4+(i%8>2?0:1)]+12,.067,.78,i%8>2?.4:-.4,this.top);
      if(n>=21){
        for(const j of [1,3,6,10,12,15])
          this._voice('lead',time(j),keys[j%2?1:2],.14,.074,-.32,.93);
        for(let j=n===21?8:0;j<16;j+=2)
          this._sample('hat',time(j),.21,0,.73,-.49);
      }
    }

    // Exact score-clock cues, not triggered by requestAnimationFrame.
    // Two rising wooden strikes, then the open accent for the player to fill.
    for(let b=0;b<4;b++){
      const at=t+b*beat, count=4*n+b;
      const next=hitBeats.has(count+1)?count+1:hitBeats.has(count+2)?count+2:null;
      if(next===null||orbitBeat(next))continue;
      const second=next-count===1;
      const root=chart[Math.floor(next/4)][1];
      const pitch=root+(second?(root===54||root===59?15:16):12);
      this._sample('guide',at,second?.41:.316,0,freq(pitch)/440,
        second?.085:-.085,this.guides);
      this._chime(at+.004,pitch+12,second?.096:.069,.38,second?.13:-.13,this.guides);
      // Leave a little air at the end of the rising pair.
      if(second){
        this._wind(at+.23,.249,.076,950,5600,.79,this.guides);
        const a=this.bed.gain;
        a.setValueAtTime(1,at+.31);a.linearRampToValueAtTime(.32,at+.475);
        a.setValueAtTime(.32,at+.522);a.linearRampToValueAtTime(1,at+.67);
      }
    }
  }

  // All action sounds bypass the music duck, and only the picked response
  // is scheduled. Even when the finger arrives late, the reply lands on an
  // exact eighth note of the performance.
  fx(e) {
    if(!this.out||e.type==='finish')return;
    const {type,combo=0,high=false}=e;
    const t=this.ctx.currentTime+.003;
    const position=e.beat??Math.max(0,Math.round((t-this.t0)/beat));
    const keys=chart[Math.min(23,Math.floor(position/4))];
    const down=this.t0+position*beat;
    const top=this.top.gain, backing=this.backing.gain;
    const note=(at,key,strength,pan=0,len=0)=>this._sample('mallet',at,strength,len,freq(key)/440,pan,this.hit);
    const duck=(level,hold,release)=>{
      backing.cancelScheduledValues(t);
      backing.setTargetAtTime(level,t,.007);
      backing.setTargetAtTime(1,t+hold,release);
    };
    if(type==='align'){
      // The line tuning up under the board, not a scoring chord.
      this._sample('guide',t,high?.20:.16,0,freq(keys[high?5:3])/440,high?.25:-.19,this.hit);
      this._chime(t,keys[high?4:2]+12,high?.114:.094,.38,high?.31:-.22);
      return;
    }
    if(type==='touch'){
      this._sample('palm',t,.202,0,1.42,0,this.hit);return;
    }
    if(type==='early'){
      this._sample('palm',t,.255,0,.64,0,this.hit);return;
    }
    if(type==='miss'||type==='slip'||type==='drain'){
      top.cancelScheduledValues(t);top.setTargetAtTime(.12,t,.024);
      top.setTargetAtTime(.57,t+.61,.24);
      duck(.58,.165,.115);
      // A clipped falling tone and filtered white noise. No reward notes.
      this._sample('fall',t,.39,0,type==='miss'?1:.73,0,this.hit);
      this._wind(t,type==='slip'?.61:type==='drain'?.92:.27,
        .32,type==='slip'?6800:2050,170,.11,this.hit);
      return;
    }
    if(type==='jump'){
      this._wind(t,1.23,.23,730,7900,.26,this.hit);
      for(let j=1;j<=4;j++)note(t+tick*j,keys[j+2]+12,.148,-.57+.24*j);
      return;
    }
    if(type==='orbit'){
      for(let j=0;j<4;j++)this._chime(t+tick*(j+1),keys[3+j]+12,.13-.015*j,1.35,.72-.48*j);
      this._wind(t,.67,.18,740,6350,.46,this.hit);
      return;
    }
    if(type==='land'){
      duck(.60,.11,.056);
      this._sample('palm',t,.44,0,.76,0,this.hit);
      note(t,keys[2],.40,-.1);note(t+.016,keys[4],.32,.2);
      this._chime(t+.082,keys[5]+12,.186,1.35,.38);
      this._wind(t,.45,.2,4800,830,.088,this.hit);
      return;
    }
    if(type!=='perfect'&&type!=='good')return;
    const perfect=type==='perfect',strength=unit(combo/8);
    top.cancelScheduledValues(t);
    top.setTargetAtTime((perfect?.94:.72)+.46*strength,t,.083);
    duck(perfect?.43:.59,perfect?.125:.089,.064);

    // One low bell for GOOD. A bright, wide chord with a distinct attack,
    // an octave and a syncopated reply for PERFECT. High lines add a fifth.
    const voice=keys[1]+(e.orbit?[12,15,19,22,24][(position-80)/2]:19);
    if(perfect){
      note(t,voice,.50,-.16);
      note(t+.004,keys[2],.27,.19);
      this._chime(t+.009,keys[4]+12,.173,1.11,.34);
      this._sample('crack',t,.19,.137,1.56,0,this.hit);
      this._wind(t,.178,.132,3270,9100,.106,this.hit);
      const reply=down+beat/2;
      if(!e.launch&&reply>t+.033){
        note(reply,keys[5]+12,.225+.055*strength,.31);
        if(combo>=3)note(reply+tick,keys[4]+12,.175,-.39);
        if(combo>=6&&!e.orbit)note(down+beat*.5+beat,keys[3]+12,.166,.25);
      }
    }else{
      note(t,keys[3],.43,0);
      this._sample('palm',t,.26,0,1.17,-.08,this.hit);
    }
    if(high)this._chime(t+.043,keys[6]+12,.158,.97,-.38);
    this._chime(t,keys[0]+12,perfect?.218:.148,.51,0);
  }

  update(elapsedSeconds) {
    const bands = this.bands;
    if (!this.scope) return bands;
    const bins = this.spectrum;
    this.scope.getByteFrequencyData(bins);
    const scale = this.scope.fftSize / this.ctx.sampleRate;
    const energy = (from, to) => {
      let sum = 0;
      const first = Math.ceil(from*scale), end = Math.min(Math.ceil(to*scale), bins.length);
      for (let i=first; i<end; i++) sum += bins[i]*bins[i];
      return Math.sqrt(sum / Math.max(1, end-first)) / 255;
    };
    const age = Math.max(0, elapsedSeconds) % beat;
    const pulse = Math.exp(-age*13)*unit((DURATION-elapsedSeconds)*1.6);
    bands.low = unit((energy(24,155)-.18)*1.22 + .25*pulse);
    bands.mid = unit((energy(180,1350)-.12)*1.93);
    bands.high = unit((energy(3400,10700)-.038)*4.1);
    return bands;
  }

  mute(flag) {
    this.muted = Boolean(flag);
    if (this.out) this.out.gain.setTargetAtTime(this.muted ? 0 : 1, this.ctx.currentTime, .007);
  }

  stop() {
    this.run++;
    clearInterval(this.timer);
    if (!this.out) return;
    for (const e of this.echoes) e.disconnect();
    this.out.disconnect();
    this.out = this.scope = null;
    this.bands.low = this.bands.mid = this.bands.high = 0;
  }
}
