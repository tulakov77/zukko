/* Zukko service worker: ilova fayllarini keshlaydi, internetsiz ishlashni taʼminlaydi.
   Har bir versiya oʻz keshiga ega: yangi sw.js oʻrnatilganda fayllar tarmoqdan yangidan olinadi,
   eski kesh oʻchiriladi va ochiq sahifa oʻzi yangilanadi (app.js dagi controllerchange).
   Versiyani oʻzgartirish: node tools/versiya.js 1.2.3 */
var CACHE = 'zukko-1.0.2';
var FILES = [
  './', 'index.html', 'styles.css', 'parser.js', 'app.js', 'manifest.webmanifest',
  'icons/icon.svg', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png'
];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) {
    // cache: 'reload' brauzerning HTTP keshini chetlab oʻtadi, aks holda eski fayl qayta keshlanib qoladi
    return c.addAll(FILES.map(function (f) { return new Request(f, { cache: 'reload' }); }));
  }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(caches.open(CACHE).then(function (c) {
    return c.match(req, { ignoreSearch: true }).then(function (hit) {
      var net = fetch(req.url, { cache: 'no-cache' }).then(function (res) {
        if (res && res.ok) c.put(req, res.clone());
        return res;
      }).catch(function () { return null; });
      if (hit) { e.waitUntil(net); return hit; }
      return net.then(function (res) {
        return res || (req.mode === 'navigate' ? c.match('index.html') : Response.error());
      });
    });
  }));
});
