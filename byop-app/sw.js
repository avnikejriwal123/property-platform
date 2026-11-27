// Service worker: caches ONLY the app shell (HTML, CSS, JS, icons).
// It NEVER touches requests to supabase.co or to our own /api/ (data, login, uploads).
const VERSION = "v3";                      // change this on every release
const CACHE = "nestly-shell-" + VERSION;
const SHELL = [
  "./", "index.html", "offline.html", "manifest.webmanifest",
  "css/style.css", "css/pannellum.css",
  "js/vendor/supabase.js", "js/vendor/pannellum.js", "js/explore.js", "js/config.js", "js/utils.js", "js/data.js",
  "js/buyer.js", "js/seller.js", "js/app.js",
  "icons/icon-192.png", "icons/icon-512.png", "icons/icon-maskable-512.png", "icons/apple-touch-icon.png",
];

self.addEventListener("install", (event) => {
  // No skipWaiting here: the app asks the user first ("Update available — refresh").
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("nestly-shell-") && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("message", (event) => {
  if (event.data === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;                       // never touch writes
  const url = new URL(req.url);
  if (url.hostname.endsWith("supabase.co") || url.hostname.endsWith("supabase.in")) return;  // NEVER cache Supabase
  if (url.origin !== self.location.origin) return;        // other sites (e.g. photos): leave to the browser
  if (url.pathname.startsWith("/api/")) return;          // NEVER cache our API (live data)

  // Page loads: network first, fall back to cached shell, then offline page
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req).catch(() =>
        caches.match("index.html").then((r) => r || caches.match("offline.html")))
    );
    return;
  }
  // Static files: cache first, then network
  event.respondWith(
    caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok && SHELL.some((p) => url.pathname.endsWith(p.replace("./", "")))) {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(req, copy));
      }
      return res;
    }))
  );
});
