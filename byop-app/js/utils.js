// Small helper functions used everywhere.
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

// Escape text before putting it into HTML (stops people injecting scripts).
function esc(v) {
  return String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

// ---- Prices in Indian style: ₹45,000 · ₹95 lakh · ₹6.5 crore ----
function trimNum(x) { return String(Math.round(x * 100) / 100); }
function inr(n) {
  n = Number(n);
  if (!isFinite(n)) return "Not provided";
  if (n >= 1e7) return "₹" + trimNum(n / 1e7) + " crore";
  if (n >= 1e5) return "₹" + trimNum(n / 1e5) + " lakh";
  return "₹" + n.toLocaleString("en-IN");
}
function priceText(p) { return inr(p.price) + (p.listing_type === "rent" ? "/month" : ""); }

// "Not provided" for empty values (never invent details)
function val(v, suffix = "") {
  if (v === null || v === undefined || v === "") return '<span class="np">Not provided</span>';
  return esc(v) + suffix;
}
const TYPE_LABEL = { apartment: "Apartment", independent_house: "Independent house", villa: "Villa", plot: "Plot" };
const FURN_LABEL = { unfurnished: "Unfurnished", semi_furnished: "Semi-furnished", fully_furnished: "Fully furnished" };

// ---- Dates / times in India time ----
function fmtDateTime(iso) {
  return new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });
}
function fmtDate(d) {
  if (!d) return null;
  return new Date(d + "T00:00:00").toLocaleDateString("en-IN", { dateStyle: "medium" });
}
function todayIST() { return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }); }
function addDaysIST(days) {
  const d = new Date(todayIST() + "T12:00:00+05:30"); d.setDate(d.getDate() + days);
  return d.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
}

// ---- Messages ----
let toastTimer;
function toast(text, isError = false) {
  const t = $("#toast");
  t.textContent = text; t.className = "toast" + (isError ? " err" : ""); t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => (t.hidden = true), 4500);
}
// Turn an error into plain words. Network problems get a clear "offline" message.
function friendlyError(err) {
  const m = (err && err.message) || String(err || "Something went wrong");
  if (!navigator.onLine || /failed to fetch|networkerror|load failed|network request/i.test(m)) {
    return "You appear to be offline or the connection failed. Nothing was saved. Please check your internet and retry.";
  }
  return m;
}
// Show an error in a box with a Retry button. Success messages are only ever shown AFTER Supabase returns no error.
function showMsg(box, kind, text, retryFn) {
  box.innerHTML = `<div class="msg msg-${kind}">${esc(text)}${retryFn ? ' <button type="button" class="btn btn-small" data-retry>Retry</button>' : ""}</div>`;
  if (retryFn) $("[data-retry]", box).onclick = retryFn;
}

// ---- Modal ----
function openModal(title, html) {
  const root = $("#modal-root");
  root.innerHTML = `<div class="modal-back" role="dialog" aria-modal="true"><div class="modal">
    <div class="modal-head"><h2 style="margin:0">${esc(title)}</h2><button class="x" aria-label="Close">×</button></div>
    <div id="modal-body">${html}</div></div></div>`;
  $(".x", root).onclick = closeModal;
  $(".modal-back", root).addEventListener("mousedown", (e) => { if (e.target.classList.contains("modal-back")) closeModal(); });
  return $("#modal-body", root);
}
function closeModal() { $("#modal-root").innerHTML = ""; }

// Marks a form as "being filled in" so the update prompt never interrupts it.
function trackDirty(form) {
  form.addEventListener("input", () => (form.dataset.dirty = "1"));
}
function formInProgress() { return !!document.querySelector("form[data-dirty], #modal-root .modal"); }

// Disable a button while something is loading.
async function withBusy(btn, fn) {
  const old = btn.textContent; btn.disabled = true; btn.textContent = "Please wait…";
  try { return await fn(); } finally { btn.disabled = false; btn.textContent = old; }
}

// ---- Compare list in the browser (max 4) ----
const COMPARE_KEY = "nestly_compare";
function getCompare() { try { return JSON.parse(localStorage.getItem(COMPARE_KEY) || "[]"); } catch { return []; } }
function setCompare(ids) { try { localStorage.setItem(COMPARE_KEY, JSON.stringify(ids)); } catch {} updateCompareBadge(); }
function toggleCompare(id) {
  const ids = getCompare();
  if (ids.includes(id)) { setCompare(ids.filter((x) => x !== id)); return false; }
  if (ids.length >= 4) { toast("You can compare up to 4 properties. Remove one first.", true); return null; }
  ids.push(id); setCompare(ids); return true;
}
function updateCompareBadge() {
  const n = getCompare().length, b = $("#compare-count");
  if (b) { b.textContent = n; b.hidden = n === 0; }
}

function youtubeLink(url) { return /^https:\/\//i.test(url || "") ? url : null; }
const PLACEHOLDER = "data:image/svg+xml;utf8," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="600" height="400"><rect width="600" height="400" fill="#dcd7cb"/><text x="300" y="210" font-size="26" text-anchor="middle" fill="#8a8575" font-family="sans-serif">No photo</text></svg>');
