// All talking to Supabase lives here. We only use the PUBLISHABLE key.
const db = supabase.createClient(APP_CONFIG.SUPABASE_URL, APP_CONFIG.SUPABASE_KEY);

let currentUser = null;      // the logged-in auth user (or null)
let savedIds = new Set();    // property ids this user has favourited

async function refreshUser() {
  const { data } = await db.auth.getSession();
  currentUser = data.session ? data.session.user : null;
  return currentUser;
}

// ---------- profiles (created the first time they are needed) ----------
function defaultName(user) {
  return (user.user_metadata && user.user_metadata.name) || (user.email || "User").split("@")[0];
}
async function getMyVisitor() {
  if (!currentUser) return null;
  const { data, error } = await db.from("visitors").select("*").eq("user_id", currentUser.id).maybeSingle();
  if (error) throw error;
  return data;
}
async function ensureVisitor() {
  if (!currentUser) throw new Error("Please log in first.");
  const existing = await getMyVisitor();
  if (existing) return existing;
  const { data, error } = await db.from("visitors")
    .insert({ user_id: currentUser.id, name: defaultName(currentUser), email: currentUser.email })
    .select().single();
  if (error) throw error;
  return data;
}
async function getMyOwner() {
  if (!currentUser) return null;
  const { data, error } = await db.from("owners").select("*").eq("user_id", currentUser.id).maybeSingle();
  if (error) throw error;
  return data;
}
async function ensureOwner() {
  if (!currentUser) throw new Error("Please log in first.");
  const existing = await getMyOwner();
  if (existing) return existing;
  const { data, error } = await db.from("owners")
    .insert({ user_id: currentUser.id, name: defaultName(currentUser), email: currentUser.email })
    .select().single();
  if (error) throw error;
  return data;
}

// ---------- favourites ----------
async function loadSavedIds() {
  savedIds = new Set();
  if (!currentUser) return;
  const { data } = await db.from("saved_properties").select("property_id");
  (data || []).forEach((r) => savedIds.add(r.property_id));
}
async function toggleSaved(propertyId) {
  const visitor = await ensureVisitor();
  if (savedIds.has(propertyId)) {
    const { error } = await db.from("saved_properties").delete().eq("visitor_id", visitor.id).eq("property_id", propertyId);
    if (error) throw error;
    savedIds.delete(propertyId); return false;
  }
  const { error } = await db.from("saved_properties").insert({ visitor_id: visitor.id, property_id: propertyId });
  if (error) throw error;
  savedIds.add(propertyId); return true;
}

// ---------- search ----------
const STOPWORDS = new Set(["in", "for", "at", "near", "the", "a", "an", "of", "to", "and", "with", "rent", "rental", "buy", "sale", "sell", "home", "homes", "flat", "flats", "property", "properties"]);
const TYPE_WORDS = { apartment: "apartment", apartments: "apartment", villa: "villa", villas: "villa", plot: "plot", plots: "plot", house: "independent_house", houses: "independent_house" };

// "2BHK in Indiranagar" -> { bedrooms: 2, words: ["indiranagar"] }
function parseKeyword(text) {
  let rest = (text || "").trim(), bedrooms = null, type = null;
  const m = rest.match(/(\d+)\s*-?\s*bhk/i);
  if (m) { bedrooms = parseInt(m[1], 10); rest = rest.replace(m[0], " "); }
  const words = [];
  rest.toLowerCase().split(/\s+/).forEach((w) => {
    w = w.replace(/[,()%*]/g, "");
    if (!w || STOPWORDS.has(w)) return;
    if (TYPE_WORDS[w]) { type = TYPE_WORDS[w]; return; }
    words.push(w);
  });
  return { bedrooms, type, words };
}

async function searchListings(f) {
  let q = db.from("properties_feed").select("*");
  if (f.type) q = q.eq("listing_type", f.type);
  const kw = parseKeyword(f.q);
  const bedrooms = f.bedrooms ? null : kw.bedrooms;   // the dropdown wins over the keyword
  if (bedrooms !== null) q = q.eq("bedrooms", bedrooms);
  kw.words.forEach((w) => { q = q.or(`city.ilike.%${w}%,locality.ilike.%${w}%,title.ilike.%${w}%`); });
  const propType = f.property_type || kw.type;
  if (propType) q = q.eq("property_type", propType);
  if (f.location) { const l = f.location.replace(/[,()%*]/g, ""); q = q.or(`city.ilike.%${l}%,locality.ilike.%${l}%`); }
  if (f.price_min) q = q.gte("price", Number(f.price_min));
  if (f.price_max) q = q.lte("price", Number(f.price_max));
  if (f.bedrooms) q = f.bedrooms === "4" ? q.gte("bedrooms", 4) : q.eq("bedrooms", Number(f.bedrooms));
  if (f.bathrooms) q = q.gte("bathrooms", Number(f.bathrooms));
  if (f.area_min) q = q.gte("area_sqft", Number(f.area_min));
  if (f.furnishing) q = q.eq("furnishing", f.furnishing);
  if (f.amenities && f.amenities.length) q = q.contains("amenities", f.amenities);   // must have ALL selected
  if (f.available_by) q = q.lte("available_from", f.available_by);
  if (f.sort === "price_asc") q = q.order("price", { ascending: true });
  else if (f.sort === "price_desc") q = q.order("price", { ascending: false });
  else q = q.order("created_at", { ascending: false });          // newest / relevance
  const { data, error } = await q.limit(60);
  if (error) throw error;
  return data || [];
}

// ---------- one listing ----------
// Public listings come from the view. If it isn't public, the seller can still open their own draft.
async function getListing(id) {
  const pub = await db.from("properties_feed").select("*").eq("id", id).maybeSingle();
  if (pub.error) throw pub.error;
  if (pub.data) return { listing: pub.data, status: "published", isMine: false };
  if (currentUser) {
    const owner = await getMyOwner();
    if (owner) {
      const mine = await db.from("properties").select("*").eq("id", id).eq("owner_id", owner.id).maybeSingle();
      if (mine.error) throw mine.error;
      if (mine.data) return { listing: { ...mine.data, owner_name: owner.name }, status: mine.data.status, isMine: true };
    }
  }
  return null;
}
async function getImages(id) {
  const { data, error } = await db.from("property_images").select("*").eq("property_id", id).order("sort_order");
  if (error) throw error;
  return data || [];
}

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
  const { data, error } = await db.rpc("get_booked_slots", { p_property_id: propertyId });
  if (error) throw error;
  return new Set((data || []).map((r) => new Date(r.requested_time).getTime()));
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
