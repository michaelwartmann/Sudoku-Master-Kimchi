// Offline: the whole app is saved on the first visit. Network first, so updates arrive when online.
const CACHE = "kimchi-v2";
const FILES = ["./", "index.html", "app.js", "manifest.webmanifest", "fonts/dm-sans-regular.woff2", "fonts/dm-sans-bold.woff2", "fonts/fraunces-regular.woff2", "icons/icon-192.png", "icons/icon-512.png", "icons/favicon-64.png"];
self.addEventListener("install", (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES))); self.skipWaiting(); });
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then((r) => { const c = r.clone(); caches.open(CACHE).then((x) => x.put(e.request, c)); return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true }).then((m) => m || caches.match("index.html"))));
});
