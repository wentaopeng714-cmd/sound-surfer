// One chart for the music sequencer, the surface and the player. Beat zero
// is the very first kick. The two blank measures are the flight/landing bars.
export const BPM = 120;
export const BEAT = 60/BPM;
export const BAR = BEAT*4;
export const DURATION = BAR*24;
export const PERFECT = .075;
export const GOOD = .165;
export const TARGETS = [
 [8,25],[12,65],[16,30],[20,75],
 [24,32,81],[28,12,72],[32,28,88],
 [40,58],[44,14],[48,76],[52,29],
 [56,16,70],[60,38,90],[64,13,86],
 [72,48],[76,14],
 [80,0],[82,90],[84,180],[86,270],[88,360],[92,34]
];
export const hitBeats = new Set(TARGETS.map(([beat])=>beat));
export const orbitBeat = beat => beat>=80 && beat<=88;
export const precision = (sec) => Math.abs(sec)<=PERFECT+1e-8?'perfect':Math.abs(sec)<=GOOD+1e-8?'good':'miss';
