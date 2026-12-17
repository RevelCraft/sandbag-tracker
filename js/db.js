// IndexedDB wrapper: 'workouts' (keyPath id) and 'kv' (settings).
let dbp;
function open() {
  if (!dbp) dbp = new Promise((res, rej) => {
    const r = indexedDB.open('sandbag', 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore('workouts', { keyPath: 'id' });
      r.result.createObjectStore('kv');
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  return dbp;
}
async function tx(store, mode, fn) {
  const d = await open();
  return new Promise((res, rej) => {
    const t = d.transaction(store, mode);
    const req = fn(t.objectStore(store));
    t.oncomplete = () => res(req && req.result);
    t.onerror = () => rej(t.error);
  });
}
export const db = {
  onChange: null,   // set by sync.js; fires on every user save or delete
  all: () => tx('workouts', 'readonly', s => s.getAll()),
  put: async w => { w.sync = 'pending'; const r = await tx('workouts', 'readwrite', s => s.put(w)); db.onChange?.('put', w.id); return r; },
  putQuiet: w => tx('workouts', 'readwrite', s => s.put(w)),
  del: async id => { const r = await tx('workouts', 'readwrite', s => s.delete(id)); db.onChange?.('del', id); return r; },
  get: k => tx('kv', 'readonly', s => s.get(k)),
  set: (k, v) => tx('kv', 'readwrite', s => s.put(v, k)),
};

// In-memory settings, persisted on every save().
export const S = {
  cycle: null,              // { start: 'YYYY-MM-DD', phase: 1 }
  deload: { on: false, week: null, cycleStart: null },
  defaults: {},             // { exId: { time, perMinute, holdSec } }
  lastWeight: null,
  bannerDismissedWeek: null,
  sheetUrl: '',
  selPhase: 1, selSession: 1,
};
export async function loadSettings() {
  const v = await db.get('settings');
  if (v) Object.assign(S, v);
}
export function saveSettings() { return db.set('settings', JSON.parse(JSON.stringify(S))); }
