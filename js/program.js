// ============================================================
// PROGRAM CONFIG. Edit exercises here. No logic lives in this file.
//
// Exercise fields:
//   id         unique, stable key (used for history + remembered defaults)
//   name       display name
//   timer      'countdown' | 'leadin' | 'stopwatch' | 'emom' | 'countdown-metronome'
//   time       seconds (countdown target, EMOM total, session duration)
//   timeRange  [min, max] seconds, when you choose the duration
//   reps       rep target          repRange  [lo, hi] rep range
//   sets       number of sets (default 1)
//   unit       what one tap counts, if not reps (e.g. 'carries')
//   sides      ['R','L'] = alternate sides each set; sets = sets PER SIDE
//   intensity  target intensity out of 10 (display only)
//   amrap      true = show "AMRAP"
//   perMinute  EMOM reps per minute
//   holdSec    Box Squat Hold seconds prompt
//   countTicks tick every second of the countdown; the last N ticks use a higher pitch
//   tapToFinish one tap on the ring logs the rep AND ends the set (no hold-to-stop)
//   grace      seconds after zero where Stop logs exactly the target
//   remember   fields that keep your last used value as the new default
//   deload     overrides: { sets: n } fixed deload sets, { keepReps: true }, { keepTime: true }
// ============================================================

export const PROGRAM = {
  1: {
    1: { label: 'AMRAP', exercises: [
      { id: 'p1s1-rows', name: 'Rows', timer: 'countdown', time: 300, amrap: true, grace: 10 },
      { id: 'p1s1-lts', name: 'Lap to Stand', timer: 'countdown', time: 300, amrap: true, grace: 10 },
      { id: 'p1s1-gts', name: 'Ground to Stand', timer: 'countdown', time: 600, amrap: true, grace: 10 },
      { id: 'p1s1-php', name: 'Power High Pulls', timer: 'countdown', time: 300, amrap: true, grace: 10 },
    ]},
    2: { label: 'Rep targets', exercises: [
      { id: 'p1s2-rows', name: 'Rows', timer: 'stopwatch', reps: 15 },
      { id: 'p1s2-gts', name: 'Ground to Stand', timer: 'stopwatch', reps: 15 },
      { id: 'p1s2-bsq', name: 'Box Squats', timer: 'stopwatch', reps: 30 },
      { id: 'p1s2-bhc', name: 'Bear Hug Carries', timer: 'stopwatch', reps: 2, unit: 'carries', intensity: 8 },
    ]},
    3: { label: 'Long carry', exercises: [
      { id: 'p1s3-bhc', name: 'Bear Hug Carries', timer: 'countdown', time: 600, timeRange: [600, 1200], intensity: 5, unit: 'carries', grace: 10, remember: ['time'] },
    ]},
  },
  2: {
    1: { label: 'Power', exercises: [
      { id: 'p2-rows', name: 'Rows', timer: 'stopwatch', repRange: [5, 10] },
      { id: 'p2-gts', name: 'Ground to Stand', timer: 'stopwatch', repRange: [5, 10] },
      { id: 'p2-php', name: 'Power High Pulls', timer: 'stopwatch', repRange: [5, 10] },
      { id: 'p2s1-shld', name: 'Shouldering', timer: 'countdown', time: 900, amrap: true, grace: 10 },
      { id: 'p2s1-pbsq', name: 'Power Box Squats', timer: 'stopwatch', sets: 3, repRange: [1, 2], deload: { keepReps: true } },
      { id: 'p2s1-prows', name: 'Power Rows', timer: 'stopwatch', reps: 15 },
    ]},
    2: { label: 'Carries + EMOM', exercises: [
      { id: 'p2-rows', name: 'Rows', timer: 'stopwatch', repRange: [5, 10] },
      { id: 'p2-gts', name: 'Ground to Stand', timer: 'stopwatch', repRange: [5, 10] },
      { id: 'p2-php', name: 'Power High Pulls', timer: 'stopwatch', repRange: [5, 10] },
      { id: 'p2s2-shc', name: 'Shoulder Carries', timer: 'leadin', time: 10, sets: 3, sides: ['R', 'L'], grace: 2, countTicks: 4, tapToFinish: true, deload: { sets: 2, keepTime: true } },
      { id: 'p2s2-emom', name: 'Box Squats', timer: 'emom', time: 360, perMinute: 4, remember: ['time', 'perMinute'] },
      { id: 'p2s2-srows', name: 'Rows', timer: 'stopwatch', reps: 15 },
    ]},
    3: { label: 'Holds', exercises: [
      { id: 'p2s3-bsh', name: 'Box Squat Holds', timer: 'countdown-metronome', time: 600, timeRange: [600, 1200], holdSec: 3, grace: 10, remember: ['time', 'holdSec'] },
    ]},
  },
};

// Phases enabled in this build.
export const ENABLED_PHASES = [1, 2];
export const DEFAULT_WEIGHT = 80;
export const HOLD_TO_STOP_MS = 600;
export const LONG_BREAK_DAYS = 14;
