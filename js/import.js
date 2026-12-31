// Rebuild history from a CSV of the Google Sheet "Workouts" tab (or the app's own CSV export).
import { S, db, saveSettings } from './db.js';
import { sessionCfg, buildTarget, parseTime, rememberFrom, today, COLS } from './logic.js';
import { PROGRAM } from './program.js';

export function parseCsv(text) {
  const rows = []; let row = [], cell = '', q = false;
  text = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (c !== '\r') cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

// Google Sheets may rewrite dates in your locale (12/27/2026).
function isoDate(v) {
  let m = v.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/), y, mo, d;
  if (m) [, y, mo, d] = m;
  else if ((m = v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/))) [, mo, d, y] = m;
  else return null;
  return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}
const num = v => v === '' || isNaN(+v) ? null : +v;

// Names used before exercises were renamed.
const OLD_NAMES = { 'Sandbag Rows': ['p1s1-rows'], 'Static Rows': ['p2s2-srows'], 'Sandbag Box Squats': ['p1s2-bsq'], 'EMOM Box Squats': ['p2s2-emom'] };

function targetFrom(cfg, deload, text) {
  const t = buildTarget(cfg, deload, false);
  delete t.timeRange;
  let m;
  if (cfg.timer === 'emom') {
    if ((m = text.match(/([\d.]+) min/))) t.time = +m[1] * 60;
    if ((m = text.match(/(\d+)\/min/))) t.perMinute = +m[1];
  } else if (cfg.remember?.includes('time') && (m = text.match(/^(\d+:\d\d)/))) t.time = parseTime(m[1]);
  if ((m = text.match(/(\d+)s holds/))) t.holdSec = +m[1];
  return t;
}

export function workoutsFromCsv(text) {
  const [head, ...rows] = parseCsv(text);
  const col = Object.fromEntries((head || []).map((h, i) => [h.trim(), i]));
  if (COLS.some(c => col[c] == null)) throw new Error('This is not a Workouts file. Download the Workouts tab as CSV.');
  const groups = new Map();
  for (const r of rows) {
    const get = c => (r[col[c]] ?? '').trim();
    const id = get('Workout ID');
    if (!id) continue;
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id).push(get);
  }
  const out = []; let bad = 0, n = 0;
  for (const [id, lines] of groups) {
    const g = lines[0], date = isoDate(g('Date')), phase = +g('Phase'), session = +g('Session');
    if (!date || !PROGRAM[phase]?.[session]) { bad++; continue; }
    const deload = g('Deload') === 'Y', skipped = g('Status') === 'Skipped';
    const w = { id, date, phase, session, status: skipped ? 'skipped' : 'done', deload, manual: g('Manual') === 'Y',
      startedAt: new Date(date + 'T12:00').getTime() + (n++), durationSec: parseTime(g('Total Workout Length')),
      notes: skipped ? '' : g('Notes'), reason: skipped ? g('Notes') : '', exercises: [], sync: 'synced', updatedAt: Date.now() };
    if (!skipped) {
      let ex = null, last = '';
      const used = new Set();
      for (const get of lines) {
        const raw = get('Exercise'); if (!raw) continue;
        const name = raw.replace(/ \(skipped\)$/, ''), set = get('Set');
        if (!ex || raw !== last || set === '1') {
          const list = sessionCfg(phase, session).exercises;
          const cfg = list.find(c => !used.has(c.id) && (OLD_NAMES[name] ? OLD_NAMES[name].includes(c.id) : c.name === name));
          if (cfg) used.add(cfg.id);
          const targetText = get('Target');
          ex = { exId: cfg?.id || 'old', name: cfg?.name || name, weight: num(get('Weight (lb)')),
            target: cfg ? targetFrom(cfg, deload, targetText) : {}, targetText, skipped: raw !== name, sets: [] };
          w.exercises.push(ex); last = raw;
        }
        if (set) ex.sets.push({ side: get('Side'), reps: num(get('Reps')), time: parseTime(get('Time')), overtime: parseTime(get('Overtime')) || 0 });
      }
    }
    out.push(w);
  }
  return { workouts: out, bad };
}

// Adds only workouts the app does not already have. Nothing is re-sent to the sheet.
export async function importCsv(text) {
  const { workouts, bad } = workoutsFromCsv(text);
  const have = new Set((await db.all()).map(w => w.id));
  const fresh = workouts.filter(w => !have.has(w.id));
  for (const w of fresh) await db.putQuiet(w);
  const all = (await db.all()).sort((a, b) => a.date.localeCompare(b.date) || a.startedAt - b.startedAt);
  for (const w of all) rememberFrom(w);
  const weights = all.flatMap(w => w.exercises.map(e => e.weight)).filter(Boolean);
  if (weights.length) S.lastWeight = weights.at(-1);
  await saveSettings();
  return { added: fresh.length, existing: workouts.length - fresh.length, bad, first: all[0]?.date || today(), phase: all.at(-1)?.phase || 1 };
}
