// Google Sheets backup: sends pending workouts and deletions to your Apps Script web app.
import { S, db } from './db.js';
import { rowsFor } from './logic.js';

let running = false, again = false, timer = null;
const listeners = new Set();
export const onSyncChange = fn => listeners.add(fn);

async function post(body) {
  // text/plain keeps this a "simple" request, so the browser skips the CORS preflight Apps Script can't answer.
  const r = await fetch(S.sheetUrl, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) });
  const j = await r.json();
  if (!j.ok) throw new Error(j.error || 'Sheet error');
}

export async function syncAll() {
  if (!S.sheetUrl || !navigator.onLine) return;
  if (running) { again = true; return; }
  running = true;
  let changed = false;
  try {
    const dels = (await db.get('deleteQueue')) || [];
    while (dels.length) { await post({ action: 'delete', id: dels[0] }); dels.shift(); await db.set('deleteQueue', dels); }
    for (const w of await db.all()) {
      if (w.sync === 'synced') continue;
      const stamp = w.updatedAt;
      try {
        await post({ action: 'upsert', id: w.id, rows: rowsFor(w) });
        const cur = (await db.all()).find(x => x.id === w.id);
        if (cur && cur.updatedAt === stamp) { await db.putQuiet({ ...cur, sync: 'synced', syncError: '' }); changed = true; }
      } catch (e) {
        if (w.sync !== 'error') changed = true;
        await db.putQuiet({ ...w, sync: 'error', syncError: String(e.message || e) });
      }
    }
  } catch { /* offline or bad URL: everything stays queued */ }
  running = false;
  if (changed) listeners.forEach(fn => fn());
  if (again) { again = false; syncAll(); }
}

export function queueSync() { clearTimeout(timer); timer = setTimeout(syncAll, 400); }

export async function queueDelete(id) {
  const dels = (await db.get('deleteQueue')) || [];
  if (!dels.includes(id)) dels.push(id);
  await db.set('deleteQueue', dels);
  queueSync();
}

export async function testConnection(url) {
  const r = await fetch(url);
  const j = await r.json();
  if (!j.ok) throw new Error(j.error || 'No reply');
  return j;
}

export function startSync() {
  db.onChange = (kind, id) => kind === 'del' ? queueDelete(id) : queueSync();
  window.addEventListener('online', syncAll);
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && syncAll());
  setInterval(syncAll, 60000);
  syncAll();
}
