import { S, db, saveSettings } from './db.js';
import { show, sheet, closeSheet, confirmSheet, icon, toast, liveTime } from './ui.js';
import { cue, unlockAudio, haptic } from './audio.js';
import { HOLD_TO_STOP_MS } from './program.js';
import { fmt, parseTime, esc, uid, today, findCfg, sessionCfg, buildTarget, targetText, totalSets, sideFor, rememberFrom } from './logic.js';

let A = null;          // active workout
let tickH = null;
let goHome = () => {};
export function setHome(fn) { goHome = fn; }

const persist = () => localStorage.setItem('active', JSON.stringify(A));
export function resumeActive() {
  const raw = localStorage.getItem('active');
  if (!raw) return false;
  try { A = JSON.parse(raw); } catch { localStorage.removeItem('active'); return false; }
  wake(true); renderWorkout('slide'); return true;
}

// ---------- wake lock ----------
let lock = null;
async function wake(on) {
  try {
    if (on && 'wakeLock' in navigator && !lock) { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); }
    if (!on && lock) { await lock.release(); lock = null; }
  } catch { /* denied or unsupported */ }
}
document.addEventListener('visibilitychange', () => { if (A && document.visibilityState === 'visible') wake(true); });

// ---------- start ----------
export function weightSheet(title, value, onDone) {
  let v = value;
  sheet(`<h3>${title}</h3>
    <div class="stepper big">
      <button class="step" data-a="d" data-v="-5">−5</button>
      <input id="wv" class="num tnum" type="number" inputmode="decimal" value="${v}">
      <button class="step" data-a="d" data-v="5">+5</button>
    </div><p class="muted center">pounds</p>
    <button class="btn primary" data-a="ok">Continue</button>`,
    { d: dv => { const i = document.getElementById('wv'); i.value = Math.max(0, (+i.value || 0) + +dv); },
      ok: () => { const n = +document.getElementById('wv').value; if (!(n > 0)) return toast('Enter a weight'); closeSheet(); onDone(n); } });
}

export function startWorkout(phase, session) {
  unlockAudio();
  const sc = sessionCfg(phase, session);
  weightSheet('Sandbag weight', S.lastWeight ?? 80, async w => {
    S.lastWeight = w; await saveSettings();
    A = { id: uid(), startedAt: Date.now(), date: today(), phase, session, deload: S.deload.on, weight: w, idx: 0, showTime: false, run: null,
      exs: sc.exercises.map(c => ({ exId: c.id, target: buildTarget(c, S.deload.on), weight: w, startSide: 'R', sets: [], skipped: false, done: false })) };
    persist(); wake(true); haptic(25); renderWorkout('slide');
  });
}

// ---------- helpers ----------
const cur = () => A.exs[A.idx];
const cfgOf = ex => findCfg(ex.exId);
const elapsed = () => A.run ? (Date.now() - A.run.start) / 1000 : 0;
const repGoal = t => t.reps || (t.repRange ? t.repRange[1] : 0);
const R = 112, C = 2 * Math.PI * R;

// ---------- render ----------
function renderWorkout(dir) {
  const ex = cur(), cfg = cfgOf(ex), t = ex.target, n = totalSets(cfg, t);
  const setI = ex.sets.length, running = !!A.run;
  const side = sideFor(cfg, setI, ex.startSide);
  const next = A.exs.slice(A.idx + 1).find(e => !e.done);
  const nextCfg = next && cfgOf(next);
  const segs = A.exs.map((e, i) => `<i class="${i === A.idx ? 'c' : e.done ? 'd' : ''}"></i>`).join('');
  const isSW = cfg.timer === 'stopwatch';
  const canDur = !running && setI === 0 && t.timeRange;
  const last = ex.sets[setI - 1];

  show(`<div class="wk ${dir || ''}">
    <div class="wk-top">
      <button class="icon-btn" data-a="end" aria-label="End">${icon.close}</button>
      <span class="wk-title">Phase ${A.phase} · Session ${A.session}${A.deload ? ' · <b class="tag acc">Deload</b>' : ''}</span>
      <button class="text-btn" data-a="skip">Skip</button>
    </div>
    <div class="prog">${segs}</div>
    <div class="wk-head">
      <h1 class="ex-name">${esc(cfg.name)}</h1>
      <div class="chips">
        <button class="chip edit" data-a="adjust">${esc(targetText(cfg, t))}${icon.pencil}</button>
        <button class="chip edit" data-a="weight">${ex.weight} lb${icon.pencil}</button>
        ${n > 1 ? `<span class="chip ghost">Set ${Math.min(setI + 1, n)} of ${n}${side ? ' · ' + side : ''}</span>` : ''}
      </div>
    </div>
    <div class="clock-row">
      ${canDur ? `<button class="round" data-a="dur" data-v="-60">−</button>` : ''}
      <div id="clock" class="clock tnum">${clockText()}</div>
      ${canDur ? `<button class="round" data-a="dur" data-v="60">+</button>` : ''}
    </div>
    <div class="clock-sub" id="clocksub">${subText()}</div>
    <div class="ring-wrap">
      <svg class="ring" viewBox="0 0 248 248"><circle class="track" cx="124" cy="124" r="${R}"/><circle id="arc" class="arc" cx="124" cy="124" r="${R}" stroke-dasharray="${C}" stroke-dashoffset="${C}"/></svg>
      <button class="ring-btn ${running ? '' : 'off'}" data-a="log" ${running ? '' : 'disabled'}>
        <span id="reps" class="reps tnum">${running ? A.run.reps.length : 0}</span>
        <span class="ring-lbl">${running ? (cfg.tapToFinish ? 'Tap when done' : cfg.unit === 'carries' ? 'Tap after each carry' : 'Tap to log rep') : cfg.unit || 'reps'}</span>
      </button>
    </div>
    <div class="under">
      ${running ? `<button class="text-btn" data-a="undo" id="undo" ${A.run.reps.length ? '' : 'hidden'}>Undo last ${cfg.unit === 'carries' ? 'carry' : 'rep'}</button>`
        : last ? `<span class="muted">Set ${setI}: ${fmt(last.time)}${last.overtime ? ` (+${fmt(last.overtime)})` : ''} · ${last.reps} ${cfg.unit || 'reps'}</span>`
        : cfg.sides && setI === 0 ? `<button class="text-btn" data-a="side">Start side: ${ex.startSide === 'L' ? 'Left' : 'Right'}</button>` : ''}
    </div>
    <div class="wk-foot">
      ${running && cfg.tapToFinish
        ? `<div class="tap-hint">Tap the ring when you set the bag down</div>`
        : running
        ? `<button class="hold" id="hold"><span class="fill"></span><span class="lbl">Hold to stop</span></button>`
        : `<button class="btn primary xl" data-a="start">${setI ? `Start set ${setI + 1}` : 'Start'}</button>`}
      <div class="next">${next ? `<span>Next</span><b>${esc(nextCfg.name)} · ${esc(targetText(nextCfg, next.target))}</b>` : '<span>Last exercise</span>'}</div>
    </div>
  </div>`, actions, root => { bindHold(root); tick(); }, dir !== 'slide');

  clearInterval(tickH);
  tickH = setInterval(tick, 100);
}

const timed = cfg => cfg.timer !== 'stopwatch';
function clockText() {
  const ex = cur(), cfg = cfgOf(ex), t = ex.target, el = elapsed();
  if (cfg.timer === 'stopwatch') return A.run && A.showTime ? fmt(el) : (A.run ? '' : '0:00');
  if (!A.run) return fmt(t.time);
  if (el < 0) return String(Math.ceil(-el));                       // lead-in 3, 2, 1
  if (el >= t.time) return '+' + fmt(el - t.time);
  if (cfg.timer === 'emom') return fmt(Math.ceil(60 - (el % 60)));  // time left in this minute
  return fmt(Math.ceil(t.time - el));
}
function subText() {
  const cfg = cfgOf(cur()), t = cur().target, el = elapsed();
  if (cfg.timer === 'stopwatch') {
    if (!A.run) return '<span class="muted">Stopwatch</span>';
    return `<button class="text-btn small" data-a="toggleTime">${A.showTime ? 'Hide time' : 'Show time'}</button>`;
  }
  if (cfg.timer === 'emom') {
    if (!A.run) return `<span class="muted">${t.time / 60} minutes · ${t.perMinute} reps each minute</span>`;
    if (el < t.time) return `<span class="emom">Minute <b>${Math.floor(el / 60) + 1}</b> of ${t.time / 60} · ${t.perMinute} reps</span>`;
  }
  if (!A.run) return `<span class="muted">${cfg.timer === 'leadin' ? '3 second lead-in' : 'Ready'}</span>`;
  if (el < 0) return '<span class="acc-txt">Get ready</span>';
  return el >= t.time ? '<span class="ot-txt">Overtime</span>' : '<span class="muted">Remaining</span>';
}

// Fires once per whole second while running: lead-in counts, EMOM minute beeps, metronome ticks.
function onSecond(sec) {
  const cfg = cfgOf(cur()), t = cur().target;
  if (sec < 0) { cue.count(); haptic(20); return; }
  if (cfg.timer === 'leadin' && sec === 0) { cue.go(); haptic(60); return; }
  if (cfg.timer === 'emom' && sec % 60 === 0 && sec < t.time) { cue.go(); haptic(60); return; }
  if (cfg.countTicks && sec > 0 && sec < t.time) { (t.time - sec <= cfg.countTicks ? cue.final : cue.tick)(); return; }
  if (cfg.timer === 'countdown-metronome' && sec < t.time) cue.tick();
  if (cfg.timer === 'countdown-metronome' && sec > t.time) cue.tick();
}

function tick() {
  if (!A) return clearInterval(tickH);
  const clock = document.getElementById('clock');
  if (!clock) return;
  const ex = cur(), cfg = cfgOf(ex), t = ex.target, el = elapsed();
  const txt = clockText();
  if (clock.textContent !== txt) clock.textContent = txt;
  clock.classList.toggle('hidden-time', cfg.timer === 'stopwatch' && !!A.run && !A.showTime);
  clock.classList.toggle('leadin', !!A.run && el < 0);
  const over = !!A.run && timed(cfg) && el >= t.time;
  document.querySelector('.wk')?.classList.toggle('overtime', over);
  document.querySelector('.wk')?.classList.toggle('running', !!A.run);
  const sub = document.getElementById('clocksub'), st = subText();
  if (sub && sub._s !== st) { sub.innerHTML = st; sub._s = st; }
  let frac = 0;
  if (cfg.timer === 'stopwatch') { const g = repGoal(t); frac = A.run && g ? Math.min(A.run.reps.length / g, 1) : 0; }
  else if (A.run && el > 0) frac = over ? 1 : cfg.timer === 'emom' ? (el % 60) / 60 : el / t.time;
  // Rep-target exercises: yellow until the target, green from the target on.
  const goal = repGoal(t), underGoal = cfg.timer === 'stopwatch' && !!A.run && goal > 0 && A.run.reps.length < goal;
  document.querySelector('.wk')?.classList.toggle('under-goal', underGoal);
  const arc = document.getElementById('arc');
  if (arc) arc.style.strokeDashoffset = C * (1 - frac);
  if (A.run && timed(cfg)) {
    const sec = Math.floor(el);
    if (A.run.lastSec !== sec) { const first = A.run.lastSec == null; A.run.lastSec = sec; if (!(first && sec > 0)) onSecond(sec); }
  }
  if (over && !A.run.beeped) { A.run.beeped = true; persist(); cue.zero(); haptic([80, 60, 80]); }
}

// ---------- hold to stop ----------
function bindHold(root) {
  const b = root.querySelector('#hold');
  if (!b) return;
  let h = null, stopAt = 0;
  const cancel = () => { clearTimeout(h); h = null; b.classList.remove('holding'); };
  b.addEventListener('pointerdown', e => {
    e.preventDefault(); stopAt = Date.now(); b.classList.add('holding'); haptic(8);
    h = setTimeout(() => { h = null; commitStop(stopAt); }, HOLD_TO_STOP_MS);
  });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => b.addEventListener(ev, () => h && cancel()));
  b.addEventListener('contextmenu', e => e.preventDefault());
}

function commitStop(stopAt) {
  const ex = cur(), cfg = cfgOf(ex), t = ex.target;
  const el = Math.max(0, (stopAt - A.run.start) / 1000);
  let time = el, overtime = 0;
  if (timed(cfg) && el >= t.time) {
    if (el <= t.time + (cfg.grace ?? 10)) time = t.time;
    else overtime = el - t.time;
  }
  ex.sets.push({ side: sideFor(cfg, ex.sets.length, ex.startSide), reps: A.run.reps.length, time: Math.round(time), overtime: Math.round(overtime) });
  A.run = null; haptic(30);
  if (ex.sets.length >= totalSets(cfg, t)) { ex.done = true; advance(); }
  else { persist(); renderWorkout(); }
}

function advance() {
  const nextI = A.exs.findIndex((e, i) => i > A.idx && !e.done);
  if (nextI === -1) return finish();
  A.idx = nextI; A.showTime = false; persist(); renderWorkout('slide');
}

// ---------- actions ----------
const actions = {
  start: () => {
    unlockAudio();
    A.run = { start: Date.now() + (cfgOf(cur()).timer === 'leadin' ? 3000 : 0), reps: [], beeped: false, lastSec: null };
    persist(); haptic(25); renderWorkout();
  },
  log: () => {
    if (!A.run) return;
    if (cfgOf(cur()).tapToFinish) {
      if (elapsed() < 0) return;                      // ignore taps during the 3-2-1 lead-in
      A.run.reps.push(Date.now()); return commitStop(Date.now());
    }
    A.run.reps.push(Date.now()); persist(); haptic(12);
    const r = document.getElementById('reps'); r.textContent = A.run.reps.length;
    r.classList.remove('pop'); void r.offsetWidth; r.classList.add('pop');
    document.getElementById('undo')?.removeAttribute('hidden');
    tick();
  },
  undo: () => {
    if (!A.run?.reps.length) return;
    A.run.reps.pop(); persist();
    document.getElementById('reps').textContent = A.run.reps.length;
    if (!A.run.reps.length) document.getElementById('undo')?.setAttribute('hidden', '');
    tick();
  },
  toggleTime: () => { A.showTime = !A.showTime; persist(); tick(); },
  dur: dv => {
    const t = cur().target, [lo, hi] = t.timeRange;
    t.time = Math.min(hi, Math.max(lo, t.time + +dv)); persist(); renderWorkoutQuiet();
  },
  side: () => { const ex = cur(); ex.startSide = ex.startSide === 'L' ? 'R' : 'L'; persist(); renderWorkoutQuiet(); },
  weight: () => weightSheet(`Weight for ${cfgOf(cur()).name}`, cur().weight, w => { cur().weight = w; persist(); renderWorkoutQuiet(); }),
  adjust: () => adjustSheet(),
  skip: async () => {
    const cfg = cfgOf(cur());
    if (!await confirmSheet({ title: `Skip ${esc(cfg.name)}?`, body: 'It logs as skipped and moves to the next exercise.', yes: 'Skip exercise' })) return;
    const ex = cur(); ex.skipped = true; ex.done = true; A.run = null; advance();
  },
  end: () => {
    sheet(`<h3>End workout?</h3><p class="muted">Finish now logs the remaining exercises as skipped.</p>
      <button class="btn primary" data-a="fin">Finish now</button>
      <button class="btn danger-ghost" data-a="discard">Discard workout</button>
      <button class="btn ghost" data-a="__close">Keep going</button>`,
      { fin: () => { closeSheet(); A.run = null; A.exs.forEach(e => { if (!e.done) { e.skipped = !e.sets.length; e.done = true; } }); finish(); },
        discard: async () => { closeSheet(); if (await confirmSheet({ title: 'Discard this workout?', body: 'Nothing will be saved.', yes: 'Discard', danger: true })) { clearActive(); goHome(); } } });
  },
};
// Re-render without the exercise transition.
function renderWorkoutQuiet() { renderWorkout('quiet'); }

function adjustSheet() {
  const ex = cur(), cfg = cfgOf(ex), t = ex.target;
  const minSets = Math.max(1, Math.ceil((ex.sets.length + (A.run ? 1 : 0)) / (cfg.sides ? cfg.sides.length : 1)));
  const rows = [];
  if (cfg.timer === 'emom') rows.push(['min', 'Minutes'], ['pm', 'Reps per minute']);
  else if (t.time && cfg.timer !== 'stopwatch') rows.push(['time', cfg.timer === 'leadin' ? 'Target' : 'Time', fmt(t.time)]);
  if (t.holdSec) rows.push(['hold', 'Hold seconds']);
  if (t.reps) rows.push(['reps', cfg.unit === 'carries' ? 'Carries' : 'Reps', t.reps]);
  if (t.repRange) rows.push(['range', 'Rep target', t.repRange[0] === t.repRange[1] ? t.repRange[0] : `${t.repRange[0]} to ${t.repRange[1]}`]);
  if (cfg.timer !== 'emom' && !(cfg.unit && t.reps)) rows.push(['sets', cfg.sides ? 'Sets per side' : 'Sets', t.sets]);
  const step = k => k === 'time' ? (t.timeRange ? 60 : t.time > 120 ? 30 : t.time > 20 ? 5 : 1) : 1;
  const render = () => `<h3>Adjust ${esc(cfg.name)}</h3><p class="muted">This workout only.${rows.some(r => r[0] === 'time') ? ' Tap the time to type it.' : ''}${t.repRange ? ' Tap + or − on the rep target to set one number.' : ''}</p>
    ${rows.map(([k, l]) => `<div class="adj"><span>${l}</span><div class="stepper">
      <button class="step" data-a="s" data-v="${k}:-1">−</button>${k === 'time' ? `<input id="v-time" class="tval tnum" inputmode="numeric" value="${val(k)}">` : `<b class="tnum" id="v-${k}">${val(k)}</b>`}
      <button class="step" data-a="s" data-v="${k}:1">+</button></div></div>`).join('')}
    <button class="btn primary" data-a="__close">Done</button>`;
  const val = k => k === 'min' ? t.time / 60 : k === 'pm' ? t.perMinute : k === 'hold' ? t.holdSec + 's' : k === 'time' ? fmt(t.time) : k === 'reps' ? t.reps : k === 'sets' ? t.sets
    : (t.repRange[0] === t.repRange[1] ? t.repRange[0] : `${t.repRange[0]} to ${t.repRange[1]}`);
  sheet(render(), { s: v => {
    const [k, d] = v.split(':'), dir = +d;
    if (k === 'time') { let n = t.time + dir * step('time'); if (t.timeRange) n = Math.min(t.timeRange[1], Math.max(t.timeRange[0], n)); t.time = Math.max(5, n); }
    if (k === 'reps') t.reps = Math.max(1, t.reps + dir);
    if (k === 'min') t.time = Math.max(60, t.time + dir * 60);
    if (k === 'pm') t.perMinute = Math.max(1, t.perMinute + dir);
    if (k === 'hold') t.holdSec = Math.max(1, t.holdSec + dir);
    if (k === 'sets') t.sets = Math.max(minSets, t.sets + dir);
    if (k === 'range') { const x = Math.max(1, t.repRange[0] === t.repRange[1] ? t.repRange[0] + dir : (dir > 0 ? t.repRange[1] : t.repRange[0])); t.repRange = [x, x]; }
    const el = document.getElementById('v-' + k); if (el.tagName === 'INPUT') el.value = val(k); else el.textContent = val(k);
    persist(); renderWorkoutQuiet();
  } }, panel => {
    const ti = panel.querySelector('#v-time');
    if (ti) liveTime(ti);
    if (ti) ti.addEventListener('change', () => {
      let n = parseTime(ti.value.includes(':') ? ti.value : '0:' + ti.value);
      if (n == null || n < 5) n = 5;
      if (t.timeRange) n = Math.min(t.timeRange[1], Math.max(t.timeRange[0], n));
      t.time = n; ti.value = fmt(n); persist(); renderWorkoutQuiet();
    });
  });
}

// ---------- finish + summary ----------
function clearActive() { A = null; clearInterval(tickH); localStorage.removeItem('active'); wake(false); }

async function finish() {
  clearInterval(tickH);
  const w = {
    id: A.id, date: A.date, startedAt: A.startedAt, phase: A.phase, session: A.session,
    status: 'done', deload: A.deload, manual: false, notes: '',
    durationSec: Math.round((Date.now() - A.startedAt) / 1000),
    exercises: A.exs.map(e => { const c = cfgOf(e); const { timeRange, ...target } = e.target;
      return { exId: e.exId, name: c.name, weight: e.weight, target, targetText: targetText(c, e.target), skipped: e.skipped, sets: e.sets }; }),
    sync: 'pending', updatedAt: Date.now(),
  };
  await db.put(w);
  rememberFrom(w); await saveSettings();
  clearActive();
  summary(w);
}

function summary(w) {
  show(`<div class="page">
    <div class="sum-head">
      <div class="done-mark">${icon.check}</div>
      <p class="eyebrow">Workout complete</p>
      <div class="sum-time tnum">${fmt(w.durationSec)}</div>
      <p class="muted">${new Date(w.startedAt).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })} · Phase ${w.phase} · Session ${w.session}${w.deload ? ' · Deload' : ''}</p>
    </div>
    ${exList(w)}
    <label class="field"><span>Notes</span><textarea id="notes" rows="3" placeholder="Optional"></textarea></label>
    <div class="foot-space"></div>
    <div class="sticky-foot"><button class="btn primary xl" data-a="done">Done</button></div>
  </div>`, { done: async () => { w.notes = document.getElementById('notes').value.trim(); w.updatedAt = Date.now(); await db.put(w); goHome(); } });
}

export function exList(w) {
  return `<div class="list">${w.exercises.map(e => `<div class="ex-row ${e.skipped ? 'skipped' : ''}">
    <div class="ex-row-top"><b>${esc(e.name)}</b><span class="muted">${e.skipped ? 'Skipped' : (e.weight ?? '') + (e.weight != null ? ' lb' : '')}</span></div>
    ${e.skipped ? '' : e.sets.map((s, i) => `<div class="set-line tnum"><span>${e.sets.length > 1 ? `Set ${i + 1}${s.side ? ' · ' + s.side : ''}` : esc(e.targetText || '')}</span>
      <span>${s.reps ?? 0} ${findCfg(e.exId)?.unit || 'reps'} · ${s.time != null ? fmt(s.time) : 'n/a'}${s.overtime ? ` <em class="ot-txt">+${fmt(s.overtime)}</em>` : ''}</span></div>`).join('')}
  </div>`).join('')}</div>`;
}
