/* Bilz Booth — offline-first service worker.
   v2.0: the app shell (index.html) is NETWORK-FIRST. The old cache-first
   shell is why a phone kept showing the previous version (old end card,
   old dashboard) after a deploy — the cached page was served and the new
   one never got picked up. Other assets stay cache-first for offline use.
   If the network is down, the cached shell is still served, so the booth
   keeps working offline at events. */
var CACHE = 'bilz-booth-v118';
var ASSETS = [
  './', 'index.html', 'manifest.json', 'qr.js', 'sw.js',
  'logo.png', 'bilz-logo-hq.jpg', 'icon-192.png', 'icon-512.png',
  'icon-512-maskable.png', 'apple-touch-icon.png', 'qr-book.png'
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

function isAppShell(request) {
  if (request.mode === 'navigate') return true;
  var path = new URL(request.url).pathname;
  return path === '/' || path.endsWith('/index.html') || path.endsWith('/bilz-booth/');
}

self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET') return;
  if (new URL(e.request.url).pathname.indexOf('/api/') !== -1) return; /* v2.96: guest polling always live */
  // App shell: network first, so a reload after a deploy picks up the new
  // version; fall back to the cached shell when offline.
  if (isAppShell(e.request)) {
    /* v3.02: guest QR links (?g=) serve the cached shell instantly and
       refresh it in the background — a rescan/refresh on weak venue
       Wi-Fi must not wait for the whole page to download again. Video
       data is still fetched live (/api/ bypass above). The operator
       app stays network-first so deploys land immediately. */
    var reqUrl = new URL(e.request.url);
    if (e.request.mode === 'navigate' && reqUrl.searchParams.has('g')) {
      e.respondWith(
        caches.match('index.html').then(function (hit) {
          var net = fetch(e.request).then(function (res) {
            if (res && res.ok) {
              var copy = res.clone();
              caches.open(CACHE).then(function (c) { c.put('index.html', copy); });
            }
            return res;
          });
          if (hit) { net.catch(function () {}); return hit; }
          return net;
        }).catch(function () { return caches.match('index.html'); })
      );
      return;
    }
    e.respondWith(
      fetch(e.request).then(function (res) {
        if (res && res.ok) {
          var copy = res.clone();
          caches.open(CACHE).then(function (c) { c.put('index.html', copy); });
        }
        return res;
      }).catch(function () { return caches.match('index.html'); })
    );
    return;
  }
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
