// Router + login state + PWA bits (service worker, update prompt, install, offline bar).

// ---------- header login box ----------
function renderAuthBox() {
  const box = $("#auth-box");
  if (currentUser) {
    box.innerHTML = `<a href="#/account" style="color:#fff">${esc(defaultName(currentUser))}</a><button class="btn btn-small btn-ghost" id="logout">Log out</button>`;
    $("#logout").onclick = async () => { await db.auth.signOut(); savedIds = new Set(); toast("Logged out"); location.hash = "#/"; };
  } else {
    box.innerHTML = '<a class="btn btn-small btn-gold" href="#/login">Log in / Sign up</a>';
  }
}

// ---------- routes ----------
async function route() {
  closeModal(); destroyTour();
  const app = $("#app"), hash = location.hash || "#/", path = hash.split("?")[0], parts = path.split("/").filter(Boolean);
  $$("#nav a").forEach((a) => a.classList.toggle("active", a.getAttribute("href").split("?")[0] === path));
  window.scrollTo(0, 0);
  try {
    if (path === "#/" || path === "#" || path === "") return viewHome(app);
    if (path === "#/search") return viewSearch(app);
    if (parts[0] === "#" && parts[1] === "property") return viewProperty(app, parts[2]);
    if (path === "#/favourites") return viewFavourites(app);
    if (path === "#/compare") return viewCompare(app);
    if (path === "#/visits") return viewVisits(app);
    if (path === "#/login") return viewLogin(app);
    if (path === "#/account") return viewAccount(app);
    if (path === "#/seller") return viewSeller(app);
    if (path === "#/seller/new") return viewListingForm(app, null);
    if (parts[1] === "seller" && parts[2] === "edit") return viewListingForm(app, parts[3]);
    if (parts[1] === "seller" && parts[2] === "preview") return viewProperty(app, parts[3], true);
    app.innerHTML = '<div class="container empty"><h2>Page not found</h2><a class="btn" href="#/">Go home</a></div>';
  } catch (e) { app.innerHTML = '<div class="container" id="err"></div>'; showMsg($("#err"), "err", friendlyError(e)); }
}

// ---------- offline bar ----------
function updateOnline() { $("#offline-bar").hidden = navigator.onLine; }
window.addEventListener("online", updateOnline);
window.addEventListener("offline", updateOnline);

// ---------- service worker + "Update available" ----------
function setupServiceWorker() {
  if (!("serviceWorker" in navigator)) return;
  let reloading = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => { if (!reloading) { reloading = true; location.reload(); } });
  navigator.serviceWorker.register("sw.js").then((reg) => {
    const offer = () => {
      $("#update-bar").hidden = false;
      $("#update-btn").onclick = () => {
        // Never interrupt a form or a booking in progress without asking.
        if (formInProgress() && !confirm("You're in the middle of something (a form or booking). Refreshing may lose it. Refresh anyway?")) return;
        if (reg.waiting) reg.waiting.postMessage("SKIP_WAITING");
      };
    };
    if (reg.waiting && navigator.serviceWorker.controller) offer();
    reg.addEventListener("updatefound", () => {
      const nw = reg.installing;
      nw.addEventListener("statechange", () => { if (nw.state === "installed" && navigator.serviceWorker.controller) offer(); });
    });
    setInterval(() => reg.update().catch(() => {}), 30 * 60 * 1000);
  }).catch((e) => console.warn("Service worker not registered:", e));
}

// ---------- install button ----------
let installEvent = null;
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault(); installEvent = e; $("#install-btn").hidden = false;
});
window.addEventListener("appinstalled", () => { $("#install-btn").hidden = true; toast("Installed ✓"); });
function setupInstall() {
  $("#install-btn").onclick = async () => { if (!installEvent) return; installEvent.prompt(); await installEvent.userChoice; installEvent = null; $("#install-btn").hidden = true; };
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent), standalone = window.matchMedia("(display-mode: standalone)").matches;
  $("#install-hint").textContent = standalone ? "" : ios ? "To install on iPhone/iPad: tap Share, then Add to Home Screen." : "Install is available in supported browsers (Chrome, Edge, Android).";
}

// ---------- start ----------
(async function init() {
  $("#brand-name").textContent = APP_CONFIG.APP_NAME;
  updateOnline(); updateCompareBadge(); setupInstall(); setupServiceWorker();
  db.auth.onAuthStateChange(() => {
    // don't call Supabase directly inside this callback; do it on the next tick
    setTimeout(async () => { await refreshUser(); await loadSavedIds(); renderAuthBox(); }, 0);
  });
  try { await Promise.all([loadFeatures(), refreshUser()]); await loadSavedIds(); } catch (e) { console.warn(e); }
  renderAuthBox();
  window.addEventListener("hashchange", route);
  route();
})();
