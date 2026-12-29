/* HM Hub · Service Worker
   Macht den Hub installierbar und lädt die Seiten schneller.
   Seiten und Skripte: immer zuerst frisch vom Server, nur ohne Netz aus dem Zwischenspeicher.
   Daten (/api) werden NIE zwischengespeichert. */
const CACHE = 'hm-hub-v28';
const SHELL = ['/', '/app.html', '/angebot.html', '/bad.html', '/config.js', '/greeting.js',
  '/editor-tabs.js', '/pwa.js', '/theme.css', '/hub.css', '/hub.js', '/assistant.js', '/todos.js', '/hm-ui.js', '/mobile.js', '/mobile.css', '/live.js', '/projekte.html', '/aufgaben.html', '/kunden.html', '/kalender.html', '/widget.html', '/widget-iphone.js', '/manifest.webmanifest', '/icons/icon-192.png', '/HM%20Logo.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).catch(() => {}).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/') || url.pathname.startsWith('/cdn-cgi/') || url.pathname.endsWith('.apk')) return;
  e.respondWith((async () => {
    try {
      const res = await fetch(req);
      if (res.ok && res.type === 'basic') {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
      }
      return res;
    } catch (err) {
      const hit = await caches.match(req, { ignoreSearch: req.mode === 'navigate' });
      if (hit) return hit;
      throw err;
    }
  })());
});
