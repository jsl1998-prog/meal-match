/* Meal Match offline support. Bump VERSION when you change the app files so phones pick up the update. */
const VERSION = "meal-match-v15";
const SHELL = ["./", "index.html", "app.js", "lib/ingredients.js", "lib/classify.js", "lib/sync.js", "data/recipes.json", "manifest.webmanifest", "icons/icon-192.png", "icons/icon-512.png", "icons/apple-touch-icon.png"];

self.addEventListener("install", e => {
  // cache: "reload" skips the browser's own cache, which can hand back a copy up to 10 minutes old.
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith("meal-match-") && k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  const own = url.origin === location.origin;
  if (own && url.pathname.startsWith(new URL("guitar/", self.registration.scope).pathname)) return;   // First Fret is a separate app with its own sw.js
  // Pages, code and the weekly recipe file: network first so updates arrive, cache when offline.
  if (own && (req.mode === "navigate" || /\.(js|json|html)$/.test(url.pathname) || url.pathname.endsWith("/"))) {
    // "no-cache" asks the server every time, so a new version is never hidden behind an old copy.
    const fresh = req.mode === "navigate" ? fetch(req.url, { cache: "no-cache", credentials: "same-origin" }) : fetch(req, { cache: "no-cache" });
    e.respondWith(fresh.then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req.mode === "navigate" ? "index.html" : req, copy)); }
      return res;
    }).catch(() => caches.match(req.mode === "navigate" ? "index.html" : req, { ignoreSearch: true })));
    return;
  }
  // Icons and fonts: cache first.
  if (own || url.hostname.endsWith("fonts.googleapis.com") || url.hostname.endsWith("fonts.gstatic.com")) {
    e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => {
      if (res.ok || res.type === "opaque") { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); }
      return res;
    })));
  }
  // Everything else (recipe photos, Firebase sync) goes straight to the network.
});
