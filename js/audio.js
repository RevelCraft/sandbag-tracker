// Web Audio cues. No sound files.
let ctx;
export function unlockAudio() {
  if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state === 'suspended') ctx.resume();
}
let out;
function bus() {
  if (!out) {
    // Compressor + gain push the signal close to full scale so cues cut through gym noise.
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -20; comp.knee.value = 0; comp.ratio.value = 12; comp.attack.value = 0.001; comp.release.value = 0.05;
    out = ctx.createGain(); out.gain.value = 2.2;
    out.connect(comp).connect(ctx.destination);
  }
  return out;
}
export function beep(freq = 880, dur = 0.18, vol = 0.5, type = 'sine') {
  if (!ctx) return;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.value = freq;
  const t = ctx.currentTime;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(bus());
  o.start(t); o.stop(t + dur + 0.02);
}
// Two-tone square wave around 2.5 kHz: the range the ear hears best, like a watch alarm.
function alarmBurst(at) {
  setTimeout(() => { beep(2500, 0.12, 0.9, 'square'); beep(3150, 0.12, 0.5, 'square'); }, at);
}
export const cue = {
  zero: () => { for (let r = 0; r < 3; r++) for (let i = 0; i < 4; i++) alarmBurst(r * 700 + i * 140); },
  tick: () => beep(2000, 0.04, 0.6, 'square'),
  count: () => beep(1800, 0.15, 0.9, 'square'),
  final: () => beep(2800, 0.12, 0.9, 'square'),
  go: () => { beep(2500, 0.4, 0.9, 'square'); beep(3150, 0.4, 0.5, 'square'); },
};
export function haptic(ms = 12) { if (navigator.vibrate) navigator.vibrate(ms); }
