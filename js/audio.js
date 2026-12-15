// Web Audio cues. No sound files.
let ctx;
export function unlockAudio() {
  if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state === 'suspended') ctx.resume();
}
export function beep(freq = 880, dur = 0.18, vol = 0.5) {
  if (!ctx) return;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = 'sine'; o.frequency.value = freq;
  const t = ctx.currentTime;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(ctx.destination);
  o.start(t); o.stop(t + dur + 0.02);
}
export const cue = {
  zero: () => { beep(988, 0.25); setTimeout(() => beep(988, 0.25), 300); setTimeout(() => beep(1318, 0.5), 600); },
  tick: () => beep(1500, 0.03, 0.25),
  count: () => beep(660, 0.15),
  go: () => beep(1320, 0.35),
};
export function haptic(ms = 12) { if (navigator.vibrate) navigator.vibrate(ms); }
