/* Bilz Booth — offline-first service worker (cache-first for app shell) */
var CACHE = 'bilz-booth-v1';
var ASSETS = [
  './', 'index.html', 'manifest.json', 'qr.js', 'sw.js',
  'logo.png', 'icon-192.png', 'icon-512.png',
  'overlay-bilz.png', 'overlay-gold.png', 'qr-book.png'
];

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(CACHE).then(function (c) { return c.addAll(ASSETS); })
      .then(function () { return self.skipWaiting(); })
      .catch(function () { /* first load offline is best-effort */ })
  );
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== CACHE; })
        .map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    caches.match(e.request, { ignoreSearch: true }).then(function (hit) {
      if (hit) return hit;
      return fetch(e.request).then(function (res) {
        // cache successful same-origin responses for offline use
        if (res && res.ok && new URL(e.request.url).origin === self.location.origin) {
          var copy = res.clone();
          caches.open(CACHE).then(function (c) { c.put(e.request, copy); });
        }
        return res;
      });
    }).catch(function () {
      // offline and not cached: fall back to the app shell for navigations
      if (e.request.mode === 'navigate') return caches.match('index.html');
      return new Response('', { status: 504 });
    })
  );
});
