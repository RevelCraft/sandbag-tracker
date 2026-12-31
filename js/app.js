import { S, db, loadSettings, saveSettings } from './db.js';
import { show, sheet, closeSheet, confirmSheet, initUI, icon, toast } from './ui.js';
import { PROGRAM, ENABLED_PHASES, LONG_BREAK_DAYS } from './program.js';
import { esc, uid, today, dayNum, niceDate, fmt, findCfg, currentWeek, weekStatus, autoDeloadOff, regularWeeks, dayOfWeek, startNextWeek, weekResolved, buildTarget, targetText } from './logic.js';
import { cue, unlockAudio } from './audio.js';
import { startWorkout, resumeActive, setHome } from './workout.js';
import { historyScreen } from './history.js';
import { APP_VERSION, APP_DATE } from './version.js';
import { importCsv } from './import.js';
import { startSync, syncAll, testConnection } from './sync.js';

export async function home() {
  const all = await db.all();
  if (autoDeloadOff(all)) await saveSettings();
  if (!S.cycle) return show(`<div class="page">
      ${topbar()}
      <div class="empty">
        <p class="eyebrow">Sandbag Program</p>
        <h1 class="hero">Start your first cycle</h1>
        <p class="muted">Week 1 begins today. Each week runs 7 days.</p>
      </div>
      <div class="sticky-foot"><button class="btn primary xl" data-a="newCycle">Start new cycle</button></div>
    </div>`, homeActions);

  const cw = currentWeek(), phase = S.cycle.phase;
  if (!ENABLED_PHASES.includes(S.selPhase)) S.selPhase = phase;
  const st = weekStatus(all, cw, phase);
  if (st[S.selSession] !== 'todo') { const t = [1, 2, 3].find(n => st[n] === 'todo'); if (t) S.selSession = t; }
  const reg = regularWeeks(all);
  const showBanner = reg >= 3 && !S.deload.on && S.bannerDismissedWeek !== `${S.cycle.start}:${cw}`;
  const day = dayOfWeek();
  const weekDone = weekResolved(st);
  const sel = S.selSession;

  show(`<div class="page">
    ${topbar()}
    <div class="cycle-line"><span>Week ${cw + 1} · Day ${day}</span><span>${weekDone ? '' : '<button class="text-btn small" data-a="nextWeek">Next week</button> · '}<button class="text-btn small" data-a="newCycle">New cycle</button></span></div>
    ${weekDone ? `<div class="banner"><div><b>Week ${cw + 1} complete</b><p>All 3 sessions are done or skipped. Start week ${cw + 2} today. It runs 7 days from today.</p></div>
</div>` : ''}
    ${showBanner ? `<div class="banner"><div><b>Deload recommended</b><p>${reg} regular weeks done. Turn on deload for this week?</p></div>
      <div class="banner-actions"><button class="btn small primary" data-a="bannerYes">Turn on</button><button class="text-btn small" data-a="bannerNo">Not now</button></div></div>` : ''}
    <div class="seg">${[1, 2].map(p => `<button class="${p === phase ? 'on' : ''}" data-a="phase" data-v="${p}">Phase ${p}</button>`).join('')}</div>
    <button class="toggle-row" data-a="deload"><span><b>Deload</b><small>${S.deload.on ? 'Times halved, reps and sets halved' : 'Off'}</small></span><span class="switch ${S.deload.on ? 'on' : ''}"></span></button>
    <p class="eyebrow mt">This week</p>
    <div class="sessions">${[1, 2, 3].map(n => {
      const sc = PROGRAM[phase][n], s = st[n];
      return `<div class="sess ${n === sel ? 'sel' : ''} ${s}" data-a="pick" data-v="${n}">
        <div class="sess-main"><span class="sess-n">Session ${n}</span><span class="sess-l">${esc(sc.label)} · ${sc.exercises.length} exercise${sc.exercises.length > 1 ? 's' : ''}</span></div>
        <div class="sess-side"><span class="pill ${s}">${s === 'done' ? 'Done' : s === 'skipped' ? 'Skipped' : 'To do'}</span>
        ${s === 'todo' ? `<button class="text-btn small" data-a="skipSess" data-v="${n}">Skip</button>` : ''}</div></div>`;
    }).join('')}</div>
    <div class="preview">${PROGRAM[phase][sel].exercises.map(c => `<div><span>${esc(c.name)}</span><span class="muted">${esc(targetText(c, buildTarget(c, S.deload.on)))}</span></div>`).join('')}</div>
    <div class="foot-space"></div>
    <div class="sticky-foot">${weekDone
      ? `<button class="btn primary xl" data-a="nextWeekNow">Start week ${cw + 2}</button>`
      : `<button class="btn primary xl" data-a="start">Start Session ${sel}${S.deload.on ? ' · Deload' : ''}</button>`}</div>
  </div>`, homeActions);
}

const topbar = () => `<div class="topbar"><span class="brand">Sandbag</span><div>
  <button class="icon-btn" data-a="history" aria-label="History">${icon.history}</button>
  <button class="icon-btn" data-a="settings" aria-label="Settings">${icon.gear}</button></div></div>`;

const homeActions = {
  history: () => historyScreen(),
  settings: () => settings(),
  pick: async v => { S.selSession = +v; await saveSettings(); home(); },
  deload: async () => {
    S.deload = S.deload.on ? { on: false, week: null, cycleStart: null } : { on: true, week: currentWeek(), cycleStart: S.cycle.start };
    await saveSettings(); home();
  },
  bannerYes: () => homeActions.deload(),
  bannerNo: async () => { S.bannerDismissedWeek = `${S.cycle.start}:${currentWeek()}`; await saveSettings(); home(); },
  phase: async v => {
    v = +v; if (v === S.cycle.phase) return;
    if (!ENABLED_PHASES.includes(v)) return toast(`Phase ${v} arrives in the next build`);
    sheet(`<h3>Switch to Phase ${v}</h3><p class="muted">Start this phase with a deload week?</p>
      <button class="btn primary" data-a="y">Yes, deload this week</button>
      <button class="btn secondary" data-a="n">No</button>
      <button class="btn ghost" data-a="__close">Cancel</button>`, {
      y: async () => { closeSheet(); S.cycle.phase = v; S.deload = { on: true, week: currentWeek(), cycleStart: S.cycle.start }; await saveSettings(); home(); },
      n: async () => { closeSheet(); S.cycle.phase = v; S.deload = { on: false, week: null, cycleStart: null }; await saveSettings(); home(); },
    });
  },
  nextWeekNow: async () => { startNextWeek(await db.all()); S.selSession = 1; await saveSettings(); toast(`Week ${currentWeek() + 1} started`); home(); },
  nextWeek: async () => {
    if (!await confirmSheet({ title: `Start week ${currentWeek() + 2} today?`, body: `Week ${currentWeek() + 1} ends now. Sessions still To do stay unfinished in that week. Your history is kept.`, yes: `Start week ${currentWeek() + 2}` })) return;
    homeActions.nextWeekNow();
  },
  newCycle: async () => {
    const first = !S.cycle;
    if (!first && !await confirmSheet({ title: 'Start a new cycle?', body: 'Week 1 starts today. Week counts and the deload recommendation reset. History is kept.', yes: 'Start new cycle' })) return;
    S.cycle = { start: today(), phase: S.cycle?.phase || 1 };
    S.deload = { on: false, week: null, cycleStart: null };
    S.selSession = 1; await saveSettings(); home();
  },
  skipSess: async v => {
    sheet(`<h3>Skip Session ${v}?</h3><p class="muted">It logs as Skipped in history.</p>
      <label class="field"><span>Reason (optional)</span><input id="why" type="text" placeholder="Travel, sore, sick..."></label>
      <button class="btn primary" data-a="y">Skip session</button><button class="btn ghost" data-a="__close">Cancel</button>`, {
      y: async () => {
        const reason = document.getElementById('why').value.trim(); closeSheet();
        await db.put({ id: uid(), date: today(), startedAt: Date.now(), phase: S.cycle.phase, session: +v, status: 'skipped', deload: S.deload.on, manual: false, reason, notes: '', exercises: [], durationSec: null, sync: 'pending', updatedAt: Date.now() });
        home();
      } });
  },
  start: async () => {
    const all = await db.all();
    const last = all.filter(w => w.status === 'done').map(w => w.date).sort().pop();
    const gap = last ? dayNum(today()) - dayNum(last) : 0;
    const go = () => startWorkout(S.cycle.phase, S.selSession);
    if (gap >= LONG_BREAK_DAYS && dayNum(S.cycle.start) < dayNum(today())) {
      sheet(`<h3>It's been ${gap} days</h3><p class="muted">Start a new cycle? Week 1 begins today.</p>
        <button class="btn primary" data-a="nc">Start new cycle</button>
        <button class="btn secondary" data-a="keep">Continue current cycle</button>`, {
        nc: async () => { closeSheet(); S.cycle = { start: today(), phase: S.cycle.phase }; S.deload = { on: false, week: null, cycleStart: null }; await saveSettings(); go(); },
        keep: () => { closeSheet(); setTimeout(go, 280); } });
    } else go();
  },
};

// ---------- settings ----------
export function settings() {
  const remembered = [];
  for (const p in PROGRAM) for (const s in PROGRAM[p]) for (const c of PROGRAM[p][s].exercises)
    if (c.remember && !remembered.find(r => r.c.id === c.id)) remembered.push({ c, p, s });
  show(`<div class="page">
    <div class="topbar"><button class="icon-btn" data-a="back">${icon.back}</button><span class="brand">Settings</span><span style="width:44px"></span></div>
    <p class="eyebrow mt">Remembered defaults</p>
    <div class="list">${remembered.map(({ c, p, s }) => {
      const t = buildTarget(c, false), r = S.defaults[c.id];
      return `<div class="set-row"><div><b>${esc(c.name)}</b><small>Phase ${p} · Session ${s} · ${esc(targetText(c, t))}${r ? '' : ' (standard)'}</small></div>
        <button class="btn small secondary" data-a="reset" data-v="${c.id}" ${r ? '' : 'disabled'}>Reset</button></div>`;
    }).join('')}</div>
    <p class="eyebrow mt">Sound</p>
    <button class="btn secondary" data-a="testSound">Test timer alarm</button>
    <p class="muted small">Uses your phone's media volume. Turn it up before training.</p>
    <p class="eyebrow mt">Google Sheets backup</p>
    <label class="field"><span>Apps Script URL</span><input id="url" type="url" placeholder="https://script.google.com/macros/s/.../exec" value="${esc(S.sheetUrl)}"></label>
    <div class="row-2"><button class="btn secondary" data-a="saveUrl">Save</button><button class="btn secondary" data-a="test">Test connection</button></div>
    <p class="muted small" id="syncmsg">${S.sheetUrl ? 'Workouts sync automatically. Offline workouts wait and retry.' : 'Not set up. Workouts stay on this phone until you add the URL.'}</p>
    <button class="btn ghost" data-a="copyCode">Copy Apps Script code</button>
    <p class="eyebrow mt">Restore</p>
    <button class="btn secondary" data-a="pickCsv">Import history</button>
    <p class="muted small">Choose the CSV download of your sheet's Workouts tab.</p>
    <input id="csvfile" type="file" accept=".csv,text/csv,text/comma-separated-values" hidden>
    <p class="eyebrow mt">App version</p>
    <div class="set-row"><div><b>Version ${APP_VERSION}</b><small id="vstat">Checking...</small></div>
      <button class="btn small secondary" data-a="checkUpdate">Check for update</button></div>
    <div class="foot-space"></div>
  </div>`, {
    back: () => home(),
    pickCsv: () => document.getElementById('csvfile').click(),
    checkUpdate: async () => {
      const el = document.getElementById('vstat'); el.textContent = 'Checking...';
      try { const r = await navigator.serviceWorker.getRegistration(); await r?.update(); } catch {}
      setTimeout(versionStatus, 1500);
    },
    reset: async id => { delete S.defaults[id]; await saveSettings(); toast('Reset to program standard'); settings(); },
    saveUrl: async () => {
      const u = document.getElementById('url').value.trim();
      if (u && !/^https:\/\/script\.google\.com\/.+\/exec$/.test(u)) return toast('URL should start with https://script.google.com and end with /exec');
      S.sheetUrl = u; await saveSettings(); toast('Saved'); syncAll();
    },
    test: async () => {
      const u = document.getElementById('url').value.trim(), m = document.getElementById('syncmsg');
      if (!u) return toast('Paste the URL first');
      m.textContent = 'Testing...';
      try { const j = await testConnection(u); m.textContent = `Connected to "${j.sheet}". ${j.rows} rows in the sheet.`; }
      catch { m.textContent = 'Could not connect. Check the URL, and that the deployment is set to "Anyone".'; }
    },
    copyCode: async () => {
      try { const code = await (await fetch('apps-script/Code.gs')).text(); await navigator.clipboard.writeText(code); toast('Code copied'); }
      catch { toast('Copy failed. Open apps-script/Code.gs on GitHub instead.'); }
    },
    testSound: () => { unlockAudio(); cue.zero(); },
  }, root => {
    versionStatus();
    root.querySelector('#csvfile').onchange = async e => {
      const file = e.target.files[0]; e.target.value = '';
      if (!file) return;
      try { const r = await importCsv(await file.text()); cycleSheet(r); }
      catch (err) { toast(err.message || 'Import failed'); }
    };
  });
}

// The sheet does not store your cycle, so ask for it after an import.
function cycleSheet(r) {
  const t = today();
  sheet(`<h3>${r.added} workout${r.added === 1 ? '' : 's'} restored</h3>
    <p class="muted">${r.existing ? `${r.existing} already in the app. ` : ''}${r.bad ? `${r.bad} could not be read. ` : ''}Now set your cycle.</p>
    <label class="field"><span>This cycle started</span><input id="c-start" type="date" value="${S.cycle?.start || r.first}" max="${t}"></label>
    <label class="field"><span>Week you are on</span><input id="c-week" type="number" inputmode="numeric" min="1" value="${S.cycle ? currentWeek() + 1 : Math.floor((dayNum(t) - dayNum(r.first)) / 7) + 1}"></label>
    <label class="field"><span>This week started</span><input id="c-now" type="date" max="${t}"></label>
    <button class="btn primary" data-a="ok">Save cycle</button><button class="btn ghost" data-a="__close">Keep current settings</button>`, {
    ok: async () => {
      const start = document.getElementById('c-start').value, now = document.getElementById('c-now').value;
      const week = Math.max(1, Math.round(+document.getElementById('c-week').value || 1));
      if (!now) return toast('Pick the day this week started');
      if (!start || now < start) return toast('This week cannot start before the cycle');
      const anchors = week === 1 || now === start ? [{ date: now === start ? start : now, index: week - 1 }] : [{ date: start, index: 0 }, { date: now, index: week - 1 }];
      S.cycle = { start: anchors[0].date, phase: r.phase, anchors }; S.selPhase = r.phase;
      await saveSettings(); closeSheet(); toast('Cycle saved'); home();
    },
  });
}

async function versionStatus() {
  const el = document.getElementById('vstat'); if (!el) return;
  const want = `sandbag-v${APP_VERSION}`;
  let keys = []; try { keys = await caches.keys(); } catch {}
  const reg = await navigator.serviceWorker?.getRegistration().catch(() => null);
  const newer = keys.some(k => k.startsWith('sandbag-v') && +k.slice(9) > APP_VERSION) || !!reg?.waiting || !!reg?.installing;
  el.textContent = newer ? 'Update downloaded. Close the app fully and reopen it.'
    : keys.includes(want) ? `Up to date. Released ${APP_DATE}. Works offline.`
    : 'Offline copy not saved yet. Reopen the app while online.';
}

// ---------- boot ----------
async function boot() {
  initUI();
  setHome(home);
  await loadSettings();
  startSync();
  if (!resumeActive()) home();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => {});
}
boot();
