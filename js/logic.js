import { PROGRAM } from './program.js';
import { S } from './db.js';

// ---------- formatting ----------
export const pad = n => String(n).padStart(2, '0');
export function fmt(sec) {
  sec = Math.max(0, Math.floor(sec));
  const h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s = sec % 60;
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}
export function parseTime(str) {
  if (str == null || String(str).trim() === '') return null;
  const p = String(str).trim().split(':').map(Number);
  if (p.some(isNaN)) return null;
  return p.reduce((a, b) => a * 60 + b, 0);
}
export function today() { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
export function dayNum(iso) { const [y, m, d] = iso.split('-').map(Number); return Date.UTC(y, m - 1, d) / 864e5; }
export function niceDate(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
}
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

// ---------- program + targets ----------
export const sessionCfg = (p, s) => PROGRAM[p][s];
export const findCfg = id => {
  for (const p in PROGRAM) for (const s in PROGRAM[p]) { const e = PROGRAM[p][s].exercises.find(x => x.id === id); if (e) return e; }
};
const half = n => Math.ceil(n / 2);

// Program standard (+ remembered values when not deload), then deload halving.
export function buildTarget(cfg, deload, useRemembered = true) {
  const t = { time: cfg.time ?? null, reps: cfg.reps ?? null, repRange: cfg.repRange ? [...cfg.repRange] : null,
    sets: cfg.sets ?? 1, perMinute: cfg.perMinute ?? null, holdSec: cfg.holdSec ?? null,
    timeRange: cfg.timeRange ? [...cfg.timeRange] : null, intensity: cfg.intensity ?? null };
  const rem = S.defaults[cfg.id];
  if (useRemembered && cfg.remember && rem) for (const k of cfg.remember) if (rem[k] != null) t[k] = rem[k];
  if (deload) {
    const o = cfg.deload || {};
    if (t.time && !o.keepTime) t.time = t.time / 2;
    if (t.timeRange) t.timeRange = t.timeRange.map(x => x / 2);
    if (!o.keepReps) {
      if (t.reps) t.reps = half(t.reps);
      if (t.repRange) t.repRange = t.repRange.map(half);
      if (t.perMinute) t.perMinute = half(t.perMinute);
    }
    t.sets = o.sets ?? half(t.sets);
  }
  return t;
}
export function targetText(cfg, t) {
  const parts = [];
  if (cfg.timer === 'emom') parts.push(`EMOM ${t.time / 60} min`, `${t.perMinute}/min`);
  else if (t.time && cfg.timer !== 'stopwatch') parts.push(fmt(t.time) + (cfg.amrap ? ' AMRAP' : ''));
  if (t.reps) parts.push(`${t.reps} ${t.reps === 1 && cfg.unit === 'carries' ? 'carry' : cfg.unit || 'reps'}`);
  else if (t.repRange) parts.push(t.repRange[0] === t.repRange[1] ? `${t.repRange[0]} reps` : `${t.repRange[0]} to ${t.repRange[1]} reps`);
  const n = cfg.sides ? t.sets * cfg.sides.length : t.sets;
  if (n > 1) parts.push(cfg.sides ? `${t.sets} sets/side` : `${n} sets`);
  if (t.intensity) parts.push(`${t.intensity}/10`);
  if (t.holdSec) parts.push(`${t.holdSec}s holds`);
  return parts.join(' · ');
}
export const totalSets = (cfg, t) => cfg.sides ? t.sets * cfg.sides.length : t.sets;
export function sideFor(cfg, i, startSide) {
  if (!cfg.sides) return '';
  const order = startSide === 'L' ? ['L', 'R'] : ['R', 'L'];
  return order[i % 2];
}

// ---------- weeks, cycles, deload ----------
// Week anchors: [{ date, index, keep? }]. Weeks roll every 7 days from the latest anchor.
// "Start next week" adds an anchor today, so a week can end early.
const anchors = () => S.cycle.anchors?.length ? S.cycle.anchors : [{ date: S.cycle.start, index: 0 }];
function anchorFor(iso) {
  const d = dayNum(iso), list = anchors();
  if (d < dayNum(list[0].date)) return null;
  let a = list[0];
  for (const x of list) if (dayNum(x.date) <= d) a = x;
  return a;
}
export function weekOf(iso) {
  if (!S.cycle) return null;
  const a = anchorFor(iso);
  return a ? a.index + Math.floor((dayNum(iso) - dayNum(a.date)) / 7) : null;
}
export function dayOfWeek(iso = today()) {
  const a = anchorFor(iso);
  return a ? (dayNum(iso) - dayNum(a.date)) % 7 + 1 : null;
}
// A workout logged earlier on the day you started a new week stays in the old week.
export function weekOfWorkout(w) {
  if (!S.cycle) return null;
  const early = anchors().find(a => a.date === w.date && a.keep?.includes(w.id));
  return early ? early.index - 1 : weekOf(w.date);
}
export function startNextWeek(workouts) {
  const list = [...anchors()], t = today();
  const next = { date: t, index: currentWeek() + 1, keep: workouts.filter(w => w.date === t).map(w => w.id) };
  S.cycle.anchors = [...list, next];
}
export const weekResolved = st => Object.values(st).every(v => v !== 'todo');
export const currentWeek = () => weekOf(today());

// Status of sessions 1..3 for a given week + phase.
export function weekStatus(workouts, week, phase) {
  const st = { 1: 'todo', 2: 'todo', 3: 'todo' };
  for (const w of workouts) {
    if (w.phase !== phase || weekOfWorkout(w) !== week) continue;
    if (w.status === 'done') st[w.session] = 'done';
    else if (st[w.session] === 'todo') st[w.session] = 'skipped';
  }
  return st;
}
const resolved = st => Object.values(st).every(v => v !== 'todo');

// Turn deload off when its week is finished (all 3 resolved, or the 7 days ran out).
export function autoDeloadOff(workouts) {
  const d = S.deload;
  if (!d.on || !S.cycle) return false;
  if (d.cycleStart !== S.cycle.start) { d.week = currentWeek(); d.cycleStart = S.cycle.start; return true; }
  const cw = currentWeek();
  if (cw > d.week || resolved(weekStatus(workouts, d.week, S.cycle.phase))) {
    S.deload = { on: false, week: null, cycleStart: null };
    return true;
  }
  return false;
}

// Regular weeks since the last deload week in this cycle.
export function regularWeeks(workouts) {
  if (!S.cycle) return 0;
  const cw = currentWeek();
  const inCycle = workouts.filter(w => weekOfWorkout(w) != null);
  let lastDeload = -1;
  for (const w of inCycle) if (w.deload) lastDeload = Math.max(lastDeload, weekOfWorkout(w));
  let n = 0;
  for (let wk = lastDeload + 1; wk <= cw; wk++) {
    const ws = inCycle.filter(w => weekOfWorkout(w) === wk);
    const finished = wk < cw || resolved(weekStatus(inCycle, wk, S.cycle.phase));
    if (finished && ws.some(w => w.status === 'done' && !w.deload)) n++;
  }
  return n;
}

// ---------- remembered defaults ----------
export function rememberFrom(workout) {
  if (workout.deload || workout.status !== 'done') return;
  for (const ex of workout.exercises) {
    const cfg = findCfg(ex.exId);
    if (!cfg?.remember || ex.skipped) continue;
    const r = S.defaults[cfg.id] = { ...(S.defaults[cfg.id] || {}) };
    for (const k of cfg.remember) if (ex.target?.[k] != null) r[k] = ex.target[k];
  }
}

// ---------- CSV / sheet rows ----------
export const COLS = ['Workout ID', 'Date', 'Phase', 'Session', 'Status', 'Deload', 'Manual', 'Exercise', 'Side', 'Set', 'Weight (lb)', 'Target', 'Reps', 'Time', 'Overtime', 'Total Workout Length', 'Notes'];
export function rowsFor(w) {
  const base = [w.id, w.date, w.phase, w.session, w.status === 'done' ? 'Done' : 'Skipped', w.deload ? 'Y' : 'N', w.manual ? 'Y' : 'N'];
  const total = w.durationSec ? fmt(w.durationSec) : '';
  const notes = [w.notes, w.reason].filter(Boolean).join(' | ');
  if (w.status === 'skipped' || !w.exercises.length) return [[...base, '', '', '', '', '', '', '', '', total, notes]];
  const rows = [];
  for (const ex of w.exercises) {
    if (ex.skipped || !ex.sets.length) { rows.push([...base, ex.name + (ex.skipped ? ' (skipped)' : ''), '', '', ex.weight ?? '', ex.targetText || '', '', '', '', total, notes]); continue; }
    ex.sets.forEach((s, i) => rows.push([...base, ex.name, s.side || '', i + 1, ex.weight ?? '', ex.targetText || '', s.reps ?? '', s.time != null ? fmt(s.time) : '', s.overtime ? fmt(s.overtime) : '', total, notes]));
  }
  return rows;
}
