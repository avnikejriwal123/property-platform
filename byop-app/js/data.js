// All data goes through OUR Node.js API (/api/...). The Node server talks to Supabase.
// supabase-js is used here ONLY for logging in / out (it keeps the login session in the browser).
const db = supabase.createClient(APP_CONFIG.SUPABASE_URL, APP_CONFIG.SUPABASE_KEY);
const API_BASE = APP_CONFIG.API_BASE || "/api";

let currentUser = null;      // the logged-in auth user (or null)
let savedIds = new Set();    // property ids this user has favourited
let FEATURES = { stage1: false, panoramas: false };   // which database features exist (from /api/meta)

async function refreshUser() {
  const { data } = await db.auth.getSession();
  currentUser = data.session ? data.session.user : null;
  return currentUser;
}

// Call our API. Sends the login token so the database knows who is asking.
// `body` can be a plain object (sent as JSON) or FormData (file uploads).
async function api(method, path, body) {
  const headers = {};
  const { data } = await db.auth.getSession();
  if (data.session) headers.Authorization = "Bearer " + data.session.access_token;
  let payload;
  if (body instanceof FormData) payload = body;
  else if (body !== undefined) { headers["Content-Type"] = "application/json"; payload = JSON.stringify(body); }
  const res = await fetch(API_BASE + path, { method, headers, body: payload });
  let out = null;
  try { out = await res.json(); } catch {}
  if (!res.ok) { const e = new Error((out && out.error) || `Request failed (${res.status})`); e.code = out && out.code; e.status = res.status; throw e; }
  return out;
}
async function loadFeatures() { try { FEATURES = await api("GET", "/meta"); } catch {} }

// ---------- profiles (created the first time they are needed) ----------
function defaultName(user) {
  return (user.user_metadata && user.user_metadata.name) || (user.email || "User").split("@")[0];
}
async function getMe() { return currentUser ? api("GET", "/me") : { visitor: null, owner: null }; }
async function getMyVisitor() { return (await getMe()).visitor; }
async function getMyOwner() { return (await getMe()).owner; }
async function ensureVisitor() { if (!currentUser) throw new Error("Please log in first."); return api("POST", "/me/visitor"); }
async function ensureOwner() { if (!currentUser) throw new Error("Please log in first."); return api("POST", "/me/owner"); }

// ---------- favourites ----------
async function loadSavedIds() {
  savedIds = new Set();
  if (!currentUser) return;
  try { (await api("GET", "/saved")).forEach((r) => savedIds.add(r.property_id)); } catch (e) { console.warn(e); }
}
async function toggleSaved(propertyId) {
  if (savedIds.has(propertyId)) { await api("DELETE", `/saved/${propertyId}`); savedIds.delete(propertyId); return false; }
  await api("POST", `/saved/${propertyId}`); savedIds.add(propertyId); return true;
}

// ---------- search (the filtering happens on the Node server) ----------
// The price a buyer sees depends on Buy/Rent: a "rent and sale" listing has price (rent) AND sale_price.
function effectivePrice(p, mode) { return mode === "sale" && p.listing_type === "rent" && p.sale_price != null ? Number(p.sale_price) : Number(p.price); }
function offerLabel(p) { return p.sale_price != null ? "Rent & Buy" : p.listing_type === "rent" ? "For rent" : "For sale"; }

async function searchListings(f) {
  const params = {};
  Object.entries(f || {}).forEach(([k, v]) => { if (v && !(Array.isArray(v) && !v.length)) params[k] = Array.isArray(v) ? v.join(",") : v; });
  return api("GET", "/properties?" + new URLSearchParams(params));
}
async function getPropertiesByIds(ids) { return ids.length ? api("GET", "/properties/by-ids?ids=" + ids.join(",")) : []; }

// ---------- one listing ----------
// Public listing, or the seller's own draft. Returns null if it isn't found.
async function getListing(id) {
  try { return await api("GET", `/properties/${id}`); }
  catch (e) { if (e.status === 404) return null; throw e; }
}
async function getImages(id) { return api("GET", `/properties/${id}/images`); }
async function getPanoramas(id) { return api("GET", `/properties/${id}/panoramas`); }

// ---------- visit slots (30 min, 9:00 AM – 7:30 PM India time) ----------
function buildSlots(dateStr) {
  const out = [];
  for (let h = 9; h <= 19; h++) for (const m of [0, 30]) {
    const hh = String(h).padStart(2, "0"), mm = String(m).padStart(2, "0");
    const hour12 = h % 12 === 0 ? 12 : h % 12;
    out.push({ label: `${hour12}:${mm} ${h < 12 ? "AM" : "PM"}`, iso: `${dateStr}T${hh}:${mm}:00+05:30` });
  }
  return out;
}
async function getBookedSlots(propertyId) {
  const times = await api("GET", `/properties/${propertyId}/booked-slots`);
  return new Set(times.map((t) => new Date(t).getTime()));
}
// Draws a date box + slot buttons into `box`. Returns { value() } with the chosen ISO time.
async function mountSlotPicker(box, propertyId) {
  let chosen = null, booked = new Set();
  box.innerHTML = `<div class="field"><label>Date</label><input type="date" min="${todayIST()}" max="${addDaysIST(60)}" value="${addDaysIST(1)}"></div>
    <div class="slots"></div><div class="small muted">Times are India time (IST). Greyed-out times are already taken.</div><div class="slot-msg"></div>`;
  const dateEl = $("input", box), slotsEl = $(".slots", box);
  function draw() {
    chosen = null;
    slotsEl.innerHTML = buildSlots(dateEl.value).map((s) => {
      const t = new Date(s.iso).getTime(), off = t <= Date.now() || booked.has(t);
      return `<button type="button" class="slot" data-iso="${s.iso}" ${off ? "disabled" : ""}>${s.label}</button>`;
    }).join("");
    $$(".slot", slotsEl).forEach((b) => b.onclick = () => {
      $$(".slot", slotsEl).forEach((x) => x.classList.remove("on")); b.classList.add("on"); chosen = b.dataset.iso;
    });
  }
  async function load() {
    try { booked = await getBookedSlots(propertyId); $(".slot-msg", box).innerHTML = ""; }
    catch (e) { showMsg($(".slot-msg", box), "err", "Couldn't check taken times: " + friendlyError(e), load); }
    draw();
  }
  dateEl.onchange = draw;
  await load();
  return { value: () => chosen, reload: load };
}

// Adds 1 to a listing's view count (used for "Most popular"). Errors are ignored on purpose.
function recordView(id) { api("POST", `/properties/${id}/view`).catch(() => {}); }
