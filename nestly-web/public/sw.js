// Service worker for the Next.js version of Aangan.
// Caches ONLY the app shell (pages' code, styles, icons). It NEVER touches:
//   - requests to supabase.co / supabase.in (login, photos, data)
//   - our own /api/ (live data)
//   - tour and listing photos (they live on supabase.co, so they are never cached here)
//   - anything that isn't a GET
const VERSION = "next-v4";                    // change this on every release
const CACHE = "nestly-next-" + VERSION;
const SHELL = ["/", "/offline.html", "/manifest.webmanifest", "/vendor/pannellum.js", "/vendor/pannellum.css",
  "/icons/icon.svg", "/vendor/gsap.min.js", ...["far", "mid", "rays", "wall", "leaf-l", "leaf-r", "toran"].flatMap((n) => [`/intro/${n}-1x.webp`, `/intro/${n}-2x.webp`]), "/icons/icon-192.png", "/icons/icon-512.png", "/icons/icon-maskable-512.png", "/icons/apple-touch-icon.png"];

self.addEventListener("install", (event) => {
  // No skipWaiting here: the app asks the user first ("Update available — refresh").
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)));
});
self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith("nestly-next-") && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener("message", (event) => { if (event.data === "SKIP_WAITING") self.skipWaiting(); });

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.hostname.endsWith("supabase.co") || url.hostname.endsWith("supabase.in")) return;   // NEVER cache Supabase
  if (url.origin !== self.location.origin) return;                                          // other sites: leave alone
  if (url.pathname.startsWith("/api/")) return;                                             // NEVER cache our API

  // Page loads: network first; offline -> cached home page shell, then the offline page
  if (req.mode === "navigate") {
    event.respondWith(fetch(req).catch(() => caches.match("/").then((r) => r || caches.match("/offline.html"))));
    return;
  }
  // Built files (/_next/static/... have unique names) and shell files: cache first
  const cacheable = url.pathname.startsWith("/_next/static/") || SHELL.includes(url.pathname);
  if (!cacheable) return;
  event.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
    return res;
  })));
});
