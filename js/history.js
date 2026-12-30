import { S, db, saveSettings } from './db.js';
import { show, confirmSheet, icon, toast, liveTime } from './ui.js';
import { PROGRAM } from './program.js';
import { esc, uid, today, niceDate, fmt, parseTime, findCfg, buildTarget, targetText, totalSets, sideFor, rememberFrom, COLS, rowsFor } from './logic.js';
import { exList } from './workout.js';
import { home } from './app.js';
import { onSyncChange } from './sync.js';

const syncLabel = w => !S.sheetUrl ? 'Sync not set up' : w.sync === 'synced' ? 'Synced' : w.sync === 'error' ? 'Sync failed, retrying' : 'Sync pending';
const syncDot = w => S.sheetUrl ? `<i class="sync ${w.sync}" title="${syncLabel(w)}"></i>` : '';
const exName = e => findCfg(e.exId)?.name || e.name;   // current config name, so renames merge history
const sortW = ws => ws.sort((a, b) => b.date.localeCompare(a.date) || (b.startedAt || 0) - (a.startedAt || 0));
let tab = 'workouts';
onSyncChange(() => { if (document.querySelector('.hist-row') && !document.querySelector('.field')) historyScreen(); });

export async function historyScreen() {
  const all = sortW(await db.all());
  const tags = w => [w.status === 'skipped' && '<span class="tag">Skipped</span>', w.deload && '<span class="tag acc">Deload</span>', w.manual && '<span class="tag">Manual</span>'].filter(Boolean).join('');
  const names = [...new Set(all.flatMap(w => w.exercises.filter(e => !e.skipped).map(exName)))].sort();
  show(`<div class="page">
    <div class="topbar"><button class="icon-btn" data-a="back">${icon.back}</button><span class="brand">History</span><button class="icon-btn" data-a="add" aria-label="Add past workout">${icon.plus}</button></div>
    <div class="seg"><button class="${tab === 'workouts' ? 'on' : ''}" data-a="tab" data-v="workouts">Workouts</button><button class="${tab === 'ex' ? 'on' : ''}" data-a="tab" data-v="ex">Exercises</button></div>
    ${tab === 'workouts' ? (all.length ? `<div class="list">${all.map(w => `<button class="hist-row" data-a="open" data-v="${w.id}">
        <div><b>Phase ${w.phase} · Session ${w.session}</b><small>${niceDate(w.date)}</small></div>
        <div class="hist-side">${tags(w)}${syncDot(w)}<span class="muted tnum">${w.durationSec ? fmt(w.durationSec) : ''}</span></div></button>`).join('')}</div>`
      : '<p class="muted center mt">No workouts yet.</p>')
    : (names.length ? `<div class="list">${names.map(n => `<button class="hist-row" data-a="ex" data-v="${esc(n)}"><b>${esc(n)}</b><span class="muted">›</span></button>`).join('')}</div>` : '<p class="muted center mt">No exercises logged yet.</p>')}
    <div class="foot-space"></div>
    <div class="sticky-foot row-2"><button class="btn secondary" data-a="add">Add past workout</button><button class="btn secondary" data-a="csv">Export CSV</button></div>
  </div>`, {
    back: () => home(),
    tab: v => { tab = v; historyScreen(); },
    open: id => detail(all.find(w => w.id === id)),
    ex: n => exerciseView(n, all),
    add: () => manualForm(),
    csv: () => exportCsv(all),
  });
}

function detail(w) {
  show(`<div class="page">
    <div class="topbar"><button class="icon-btn" data-a="back">${icon.back}</button><span class="brand">Workout</span><span style="width:44px"></span></div>
    <div class="sum-head left">
      <p class="eyebrow">${niceDate(w.date)}</p>
      <h1 class="hero sm">Phase ${w.phase} · Session ${w.session}</h1>
      <div class="chips">${w.status === 'skipped' ? '<span class="tag">Skipped</span>' : ''}${w.deload ? '<span class="tag acc">Deload</span>' : ''}${w.manual ? '<span class="tag">Manual</span>' : ''}
        ${w.durationSec ? `<span class="tag">${fmt(w.durationSec)} total</span>` : ''}<span class="tag ${w.sync === 'error' ? 'warn' : ''}">${syncLabel(w)}</span></div>
    </div>
    ${w.status === 'skipped' ? `<p class="muted">${w.reason ? 'Reason: ' + esc(w.reason) : 'No reason given.'}</p>` : exList(w)}
    ${w.notes ? `<p class="eyebrow mt">Notes</p><p>${esc(w.notes)}</p>` : ''}
    <div class="foot-space"></div>
    <div class="sticky-foot row-2">${w.status === 'done' ? '<button class="btn secondary" data-a="edit">Edit</button>' : ''}<button class="btn danger-ghost" data-a="del">Delete</button></div>
  </div>`, {
    back: () => historyScreen(),
    edit: () => manualForm(w),
    del: async () => {
      if (!await confirmSheet({ title: 'Delete this workout?', body: 'This cannot be undone.', yes: 'Delete', danger: true })) return;
      await db.del(w.id); toast('Deleted'); historyScreen();
    },
  });
}

const exFilter = {};   // remembered session filter per exercise
function exerciseView(name, all) {
  const every = [];
  for (const w of all) for (const e of w.exercises) if (exName(e) === name && !e.skipped)
    every.push({ w, e, key: `${w.phase}-${w.session}`, reps: e.sets.reduce((a, s) => a + (s.reps || 0), 0), time: e.sets.some(s => s.time != null) ? e.sets.reduce((a, s) => a + (s.time || 0), 0) : null });
  const keys = [...new Set(every.map(r => r.key))].sort();
  // Default: the session of your most recent entry, so you compare like with like.
  if (!exFilter[name] || (exFilter[name] !== 'all' && !keys.includes(exFilter[name]))) exFilter[name] = keys.length > 1 ? every[0].key : 'all';
  const f = exFilter[name];
  const rows = f === 'all' ? every : every.filter(r => r.key === f);
  const maxR = Math.max(1, ...rows.map(r => r.reps));
  const label = k => { const [p, s] = k.split('-'); return `P${p} · S${s}`; };
  const fmtNote = f === 'all' ? '' : esc(rows[0]?.e.targetText || '');
  show(`<div class="page">
    <div class="topbar"><button class="icon-btn" data-a="back">${icon.back}</button><span class="brand">${esc(name)}</span><span style="width:44px"></span></div>
    ${keys.length > 1 ? `<div class="filter">${keys.map(k => `<button class="fchip ${k === f ? 'on' : ''}" data-a="f" data-v="${k}">${label(k)}</button>`).join('')}
      <button class="fchip ${f === 'all' ? 'on' : ''}" data-a="f" data-v="all">All</button></div>` : ''}
    ${fmtNote ? `<p class="muted small fnote">Format: ${fmtNote}</p>` : f === 'all' && keys.length > 1 ? '<p class="muted small fnote">Mixed formats. Reps and time are not comparable across sessions.</p>' : ''}
    <div class="table">
      <div class="tr th"><span>Date</span><span>Weight</span><span>Reps</span><span>Time</span></div>
      ${rows.map(r => `<div class="tr tnum"><span>${r.w.date.slice(5).replace('-', '/')}${r.w.deload ? ' <i class="dot"></i>' : ''}${f === 'all' && keys.length > 1 ? `<small class="muted"> ${label(r.key)}</small>` : ''}</span><span>${r.e.weight ?? ''}</span>
        <span><i class="bar" style="width:${Math.round(r.reps / maxR * 40)}px"></i>${r.reps}</span><span>${r.time == null ? '<span class="muted">n/a</span>' : fmt(r.time)}</span></div>`).join('')}
    </div>
    <p class="muted small mt"><i class="dot"></i> Deload workout. Reps and time are totals across sets.</p>
  </div>`, { back: () => { tab = 'ex'; historyScreen(); }, f: v => { exFilter[name] = v; exerciseView(name, all); } }, null, true);
}

function exportCsv(all) {
  if (!all.length) return toast('Nothing to export');
  const q = v => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const lines = [COLS, ...[...all].reverse().flatMap(rowsFor)].map(r => r.map(q).join(','));
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv' }));
  a.download = `${today()}-sandbag-workouts.csv`; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

// ---------- manual entry / edit ----------
function manualForm(existing) {
  const f = existing ? JSON.parse(JSON.stringify(existing)) : { date: today(), phase: S.cycle?.phase || 1, session: 1, deload: false };
  let exs = existing ? f.exercises : null;
  const build = () => PROGRAM[f.phase][f.session].exercises.map(c => {
    const t = buildTarget(c, f.deload, false), n = totalSets(c, t);
    return { exId: c.id, name: c.name, weight: S.lastWeight ?? 80, target: t, targetText: targetText(c, t), skipped: false,
      sets: Array.from({ length: n }, (_, i) => ({ side: sideFor(c, i, 'R'), reps: t.reps ?? null, time: c.timer === 'stopwatch' ? null : t.time, overtime: 0 })) };
  });
  if (!exs) exs = build();

  const render = () => show(`<div class="page">
    <div class="topbar"><button class="icon-btn" data-a="back">${icon.back}</button><span class="brand">${existing ? 'Edit workout' : 'Add past workout'}</span><span style="width:44px"></span></div>
    <label class="field"><span>Date</span><input id="f-date" type="date" value="${f.date}" max="${today()}"></label>
    <div class="row-2">
      <label class="field"><span>Phase</span><select id="f-phase">${[1, 2].map(p => `<option ${p === f.phase ? 'selected' : ''}>${p}</option>`).join('')}</select></label>
      <label class="field"><span>Session</span><select id="f-sess">${[1, 2, 3].map(p => `<option ${p === f.session ? 'selected' : ''}>${p}</option>`).join('')}</select></label>
    </div>
    <button class="toggle-row" data-a="dl"><span><b>Deload</b><small>${f.deload ? 'On' : 'Off'}</small></span><span class="switch ${f.deload ? 'on' : ''}"></span></button>
    ${exs.map((e, i) => `<div class="card ${e.skipped ? 'skipped' : ''}">
      <div class="card-head"><b>${esc(e.name)}</b><button class="text-btn small" data-a="skipEx" data-v="${i}">${e.skipped ? 'Include' : 'Mark skipped'}</button></div>
      ${e.skipped ? '' : `<p class="muted small">${esc(e.targetText || '')}</p>
      <label class="field inline"><span>Weight (lb)</span><input data-f="${i}:w" type="number" inputmode="decimal" value="${e.weight ?? ''}"></label>
      ${e.sets.map((s, j) => `<div class="set-edit"><span class="muted small">Set ${j + 1}</span>
        ${findCfg(e.exId)?.sides ? `<select data-f="${i}:${j}:side"><option ${s.side === 'R' ? 'selected' : ''}>R</option><option ${s.side === 'L' ? 'selected' : ''}>L</option></select>` : ''}
        <input data-f="${i}:${j}:reps" type="number" inputmode="numeric" placeholder="${findCfg(e.exId)?.unit === 'carries' ? 'Carries' : 'Reps'}" value="${s.reps ?? ''}">
        <input data-f="${i}:${j}:time" type="text" inputmode="numeric" placeholder="m:ss" value="${s.time != null ? fmt(s.time) : ''}"></div>`).join('')}
      <div class="row-2 tight"><button class="text-btn small" data-a="addSet" data-v="${i}">+ Add set</button>${e.sets.length > 1 ? `<button class="text-btn small" data-a="rmSet" data-v="${i}">Remove set</button>` : ''}</div>`}
    </div>`).join('')}
    <label class="field"><span>Total workout length (minutes, optional)</span><input id="f-len" type="number" inputmode="decimal" value="${f.durationSec ? Math.round(f.durationSec / 60) : ''}"></label>
    <label class="field"><span>Notes (optional)</span><textarea id="f-notes" rows="3">${esc(f.notes || '')}</textarea></label>
    <div class="foot-space"></div>
    <div class="sticky-foot"><button class="btn primary xl" data-a="save">Save workout</button></div>
  </div>`, actions, root => {
    root.querySelectorAll('[data-f$=":time"]').forEach(liveTime);
    root.querySelector('#f-phase').onchange = e => { read(); f.phase = +e.target.value; exs = build(); render(); };
    root.querySelector('#f-sess').onchange = e => { read(); f.session = +e.target.value; exs = build(); render(); };
  }, true);

  const read = () => {
    f.date = document.getElementById('f-date').value || today();
    const len = document.getElementById('f-len').value; f.durationSec = len ? Math.round(+len * 60) : null;
    f.notes = document.getElementById('f-notes').value.trim();
    document.querySelectorAll('[data-f]').forEach(el => {
      const [i, j, k] = el.dataset.f.split(':');
      if (j === 'w') { exs[i].weight = el.value === '' ? null : +el.value; return; }
      const s = exs[i].sets[j];
      if (k === 'reps') s.reps = el.value === '' ? null : +el.value;
      if (k === 'time') s.time = parseTime(el.value);
      if (k === 'side') s.side = el.value;
    });
  };
  const actions = {
    back: () => existing ? historyScreen() : historyScreen(),
    dl: () => { read(); f.deload = !f.deload; if (!existing) exs = build(); render(); },
    skipEx: i => { read(); exs[i].skipped = !exs[i].skipped; render(); },
    addSet: i => { read(); const e = exs[i], c = findCfg(e.exId); e.sets.push({ side: sideFor(c, e.sets.length, e.sets[0]?.side || 'R'), reps: null, time: null, overtime: 0 }); render(); },
    rmSet: i => { read(); exs[i].sets.pop(); render(); },
    save: async () => {
      read();
      const w = { ...(existing || {}), id: existing?.id || uid(), date: f.date, startedAt: existing?.startedAt || new Date(f.date + 'T12:00').getTime(),
        phase: f.phase, session: f.session, status: 'done', deload: f.deload, manual: existing ? existing.manual : true,
        durationSec: f.durationSec, notes: f.notes, exercises: exs, sync: 'pending', updatedAt: Date.now() };
      if (w.manual) {
        for (const e of w.exercises) { const c = findCfg(e.exId); if (c?.remember?.includes('time') && e.sets[0]?.time) { const [lo, hi] = c.timeRange || [0, 1e9]; e.target = { ...e.target, time: Math.min(hi, Math.max(lo, Math.round(e.sets[0].time / 60) * 60)) }; } }
      }
      await db.put(w);
      const all = await db.all();
      const latest = all.every(o => o.id === w.id || o.date <= w.date);
      if (w.manual && latest) { rememberFrom(w); await saveSettings(); }
      toast('Saved'); historyScreen();
    },
  };
  render();
}
