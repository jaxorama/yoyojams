// Offline support: use the network when there is one, otherwise the saved copy.
const CACHE = 'yoyojams-3';
const FILES = ['./', 'css/style.css', 'manifest.webmanifest', 'icon-180.png', 'avatar.svg',
  ...['app', 'draw', 'engine', 'fingers', 'grooves', 'songs', 'speed', 'store', 'theory'].map((n) => `js/${n}.js`),
  ...['kick', 'snare', 'hat', 'hatopen', 'ride', 'crash', 'tomhi', 'tomlo', 'stick', 'bell'].map((n) => `samples/${n}.wav`)];
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys()
  .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then((res) => {
    if (res.ok && !res.redirected) { const copy = res.clone(); e.waitUntil(caches.open(CACHE).then((c) => c.put(e.request, copy))); }
    return res;
  }).catch(async () => (await caches.match(e.request, { ignoreSearch: true })) ?? Response.error()));
});
