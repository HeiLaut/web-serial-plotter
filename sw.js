// Service Worker: macht die App offline nutzbar (GitHub Pages / lokaler Webserver).
// Strategie: aus dem Cache antworten, im Hintergrund aktualisieren.
const CACHE = "wsp-v5";
const FILES = [
  "./", "index.html", "manifest.json", "css/style.css",
  "lib/plotly.min.js", "lib/plotly-locale-de.js",
  "js/i18n.js", "js/serial.js", "js/channels.js", "js/plot.js",
  "js/displays.js", "js/export.js", "js/demo.js", "js/app.js",
  "icons/icon.svg", "icons/icon-192.png", "icons/icon-512.png",
];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    caches.open(CACHE).then(async cache => {
      const cached = await cache.match(e.request, { ignoreSearch: true });
      const network = fetch(e.request)
        .then(res => { if (res.ok) cache.put(e.request, res.clone()); return res; })
        .catch(() => cached);
      return cached || network;
    })
  );
});
