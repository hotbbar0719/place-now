// 늘 새 것을 먼저 받고, 연결이 안 될 때만 저장해 둔 것을 쓴다.
const CACHE = 'place-now-6';
const SHELL = ['./', 'logic.js', 'explore.js', 'manifest.webmanifest', 'icons/192.png', ...['places', 'baseline', 'recent', 'holidays', 'live', 'areas', 'waits', 'lots'].map(f => `data/${f}.json`)];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('place-now-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.includes('/api/')) return;
  e.respondWith(fetch(e.request).then(res => {
    if (res.ok) { const copy = res.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request.mode === 'navigate' ? './' : e.request, copy))); }
    return res;
  }).catch(async () => (await caches.match(e.request.mode === 'navigate' ? './' : e.request, { ignoreSearch: true })) || Response.error()));
});
