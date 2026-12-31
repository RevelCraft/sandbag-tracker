// Bump VERSION on every deploy so phones pick up the new files.
const VERSION = 'sandbag-v17';
const FILES = ['./', 'index.html', 'manifest.webmanifest', 'css/app.css', 'fonts/inter.woff2',
  'js/app.js', 'js/db.js', 'js/ui.js', 'js/audio.js', 'js/logic.js', 'js/program.js', 'js/workout.js', 'js/history.js', 'js/sync.js', 'js/version.js', 'js/import.js', 'apps-script/Code.gs',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable.png'];
self.addEventListener('install', e => { // cache: 'reload' skips the browser's HTTP cache, so a new version never stores stale files.
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))); self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k))))); self.clients.claim(); });
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request)));
});
