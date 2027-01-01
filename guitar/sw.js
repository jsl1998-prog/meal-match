/* First Fret offline support. Bump VERSION when you change the app files.
   Shares its web address with Meal Match, so it only ever touches caches named first-fret-*. */
const VERSION = "first-fret-v1";
const SHELL = ["./", "style.css", "app.js", "lib/music.js", "lib/synth.js", "lib/detect.js", "lib/audio.js", "lib/draw.js", "lib/player.js", "lib/content.js", "manifest.webmanifest", "icons/icon-192.png", "icons/icon-512.png"];
self.addEventListener("install", e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("first-fret-") && k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("fetch", e => {
  const req = e.request, url = new URL(req.url), own = url.origin === location.origin;
  if (req.method !== "GET" || !(own || /^fonts\.(googleapis|gstatic)\.com$/.test(url.hostname))) return;
  const keep = res => { if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req.mode === "navigate" ? "./" : req, copy)); } return res; };
  const cached = () => caches.open(VERSION).then(c => c.match(req.mode === "navigate" ? "./" : req, { ignoreSearch: true }));
  // Own files: newest first, saved copy when offline. Fonts: saved copy first.
  e.respondWith(own ? fetch(req.mode === "navigate" ? req.url : req, { cache: "no-cache" }).then(keep).catch(cached) : cached().then(hit => hit || fetch(req).then(keep)));
});
