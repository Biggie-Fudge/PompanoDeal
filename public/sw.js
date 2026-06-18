// Pompano Deal service worker — minimal, install-focused.
// Caches the static shell for fast loads; never interferes with the live
// Socket.IO connection (those requests pass straight through to network).

const CACHE = "pompano-deal-v1";
const SHELL = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/apple-touch-icon.png",
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  // Never touch socket.io traffic or non-GET requests — let them hit the network.
  if (e.request.method !== "GET" || url.pathname.startsWith("/socket.io")) return;
  // Network-first for the HTML document so updates land immediately; fall back to cache offline.
  if (e.request.mode === "navigate") {
    e.respondWith(
      fetch(e.request).then((r) => {
        const copy = r.clone();
        caches.open(CACHE).then((c) => c.put("./index.html", copy));
        return r;
      }).catch(() => caches.match("./index.html"))
    );
    return;
  }
  // Cache-first for static assets (icons, manifest).
  e.respondWith(caches.match(e.request).then((cached) => cached || fetch(e.request)));
});
