// Đổi VERSION mỗi lần cập nhật app.
const VERSION = 'so-thu-chi-v16';
const FILES = ['./', 'index.html', 'style.css', 'manifest.webmanifest', 'js/app.js', 'js/backup.js', 'js/book.js', 'js/budget.js', 'js/cats.js', 'js/core.js', 'js/count.js', 'js/counted.js', 'js/csv.js', 'js/db.js', 'js/debt.js', 'js/home.js', 'js/icons.js', 'js/import.js', 'js/keypad.js', 'js/limits.js', 'js/lock.js', 'js/lockstore.js', 'js/logic.js', 'js/more.js', 'js/recur.js', 'js/report.js', 'js/savings-logic.js', 'js/savings.js', 'js/settings.js', 'js/sources.js', 'js/tx.js', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))));
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('so-thu-chi-') && k !== VERSION) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('message', e => { if (e.data === 'update') self.skipWaiting(); });
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(VERSION);
    return await c.match(e.request, { ignoreSearch: true }) || (e.request.mode === 'navigate' && await c.match('./')) || fetch(e.request);
  })());
});
