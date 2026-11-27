// Buyer / renter screens: home, search, detail, favourites, compare, visits, login.

const AMENITIES = ["parking", "lift", "security", "cctv", "power backup", "gym", "swimming pool", "balcony", "garden", "clubhouse", "play area", "pet friendly"];
let returnTo = "#/";   // where to go after login

function goLogin(msg) {
  returnTo = location.hash || "#/";
  if (msg) toast(msg);
  location.hash = "#/login";
}
function requireLogin(msg = "Please log in first.") {
  if (currentUser) return true;
  goLogin(msg); return false;
}
function hashParams() {
  const q = (location.hash.split("?")[1]) || "";
  return Object.fromEntries(new URLSearchParams(q));
}
// ---------- small display helpers ----------
function verifyBadge(p) {
  const m = { verified: ["✓ Verified", "vb-ok"], pending: ["⏳ Verification pending", "vb-wait"], under_review: ["🔍 Under review", "vb-wait"], rejected: ["Not verified", "vb-no"], not_submitted: ["Not yet verified", "vb-no"] };
  const [t, c] = m[p.verification_status] || m.not_submitted; return `<span class="vbadge ${c}">${t}</span>`;
}
function availText(p) {
  if (!p.available_from || p.available_from <= todayIST()) return "Available now";
  return "Available from " + fmtDate(p.available_from);
}
function shortDesc(p) { const t = (p.description || "").replace(/\s+/g, " ").trim(); return t.length > 130 ? t.slice(0, 127) + "…" : t; }
function configText(p) { return p.bedrooms === 0 ? "Studio" : p.bedrooms != null ? `${p.bedrooms} BHK` : null; }
function bedsBaths(p) {
  const bits = [];
  if (p.bedrooms === 0) bits.push("Studio"); else if (p.bedrooms != null) bits.push(`${p.bedrooms} bed`);
  if (p.bathrooms != null) bits.push(`${p.bathrooms} bath`);
  if (p.area_sqft) bits.push(`${Number(p.area_sqft).toLocaleString("en-IN")} sq ft`);
  return bits.join(" · ") || "Details not provided";
}
function priceLine(p, mode) {
  if (mode === "sale" && p.listing_type === "rent" && p.sale_price != null) return `<div class="price">${esc(inr(p.sale_price))}</div>`;
  const extra = p.sale_price != null && mode !== "sale" ? `<div class="small muted">or ${esc(inr(p.sale_price))} to buy</div>` : "";
  return `<div class="price">${esc(priceText(p))}</div>${extra}`;
}

// ---------- property card ----------
function cardHTML(p, mode = "") {
  const saved = savedIds.has(p.id), cmp = getCompare().includes(p.id);
  const loc = [p.address || p.locality, p.address ? "" : p.city].filter(Boolean).join(", ");
  return `<article class="pcard" data-id="${p.id}">
    <a href="#/property/${p.id}" class="img" style="background-image:url('${esc(p.cover_image_url || PLACEHOLDER)}')" aria-label="Open ${esc(p.title)}"><span class="offer">${esc(offerLabel(p))}</span></a>
    <button class="heart ${saved ? "on" : ""}" data-fav aria-label="${saved ? "Remove from favourites" : "Save to favourites"}">${saved ? "♥" : "♡"}</button>
    <div class="body">
      ${priceLine(p, mode)}
      <h3><a class="title" href="#/property/${p.id}">${esc(p.title)}</a></h3>
      <div class="facts">📍 ${esc(loc)}</div>
      <div class="facts">${esc(bedsBaths(p))}</div>
      <div class="tags"><span class="tag">${esc(TYPE_LABEL[p.property_type] || p.property_type)}</span>${p.furnishing ? `<span class="tag">${esc(FURN_LABEL[p.furnishing])}</span>` : ""}<span class="tag tag-av">${esc(availText(p))}</span>${verifyBadge(p)}</div>
      <p class="small muted sd">${esc(shortDesc(p))}</p>
    </div>
    <div class="actions">
      <label class="small" style="margin:0;font-weight:500"><input type="checkbox" data-cmp ${cmp ? "checked" : ""}> Compare</label>
      <a class="btn btn-small" href="#/property/${p.id}">Explore Property</a>
    </div></article>`;
}
function wireCards(root) {
  $$(".pcard", root).forEach((card) => {
    const id = card.dataset.id;
    $("[data-fav]", card).onclick = async (e) => {
      if (!requireLogin("Log in to save favourites.")) return;
      const btn = e.currentTarget;
      try {
        const on = await toggleSaved(id);
        btn.classList.toggle("on", on); btn.textContent = on ? "♥" : "♡";
        toast(on ? "Saved to favourites" : "Removed from favourites");
      } catch (err) { toast(friendlyError(err), true); }
    };
    $("[data-cmp]", card).onchange = (e) => {
      const r = toggleCompare(id);
      if (r === null) e.target.checked = false;
    };
  });
}

// ---------- home ----------
async function viewHome(app) {
  let type = "sale";
  app.innerHTML = `<section class="hero"><div class="hero-inner">
      <h1>Find what fits.<br>Walk through it. Visit it.</h1>
      <p>Browse homes to buy or rent, explore them in 360°, compare, and book a visit — all in one place.</p>
      <div class="seg" id="seg"><button data-t="sale" class="on">Buy</button><button data-t="rent">Rent</button></div>
      <form class="searchbar" id="home-search">
        <input id="home-q" placeholder='Try "2BHK in Indiranagar" or "furnished studio"' aria-label="Search">
        <button class="btn btn-gold" type="submit">Search</button>
      </form>
      <div class="examples">Try: <a href="#/search?type=sale&q=2BHK%20in%20Indiranagar">2BHK in Indiranagar</a>
        <a href="#/search?type=rent&q=Apartments%20in%20Koramangala">Apartments for rent in Koramangala</a>
        <a href="#/search?type=rent&q=studio&furnishing=fully_furnished">Furnished studios</a></div>
    </div></section>
    <div class="container home">
      <section><div class="sec-head"><h2>Featured properties</h2><a href="#/search?sort=popular">See all →</a></div><div id="h-featured" class="spinner">Loading…</div></section>
      <section><h2>Explore by property type</h2><div class="tiles">
        <a class="tile" href="#/search?category=flat"><span>🏢</span><strong>Flats</strong><small>1–4 BHK homes</small></a>
        <a class="tile" href="#/search?category=studio&type=rent"><span>🛋️</span><strong>Studio apartments</strong><small>Compact &amp; smart</small></a>
        <a class="tile" href="#/search?category=luxury"><span>✨</span><strong>Luxury apartments</strong><small>Premium amenities</small></a>
        <a class="tile" href="#/search?type=rent&price_max=25000"><span>💰</span><strong>Budget-friendly</strong><small>Rent under ₹25,000</small></a></div></section>
      <section><div class="sec-head"><h2>Top picks for you</h2></div>
        <p class="small muted" style="margin-top:-8px">Picked from the newest verified homes. Smart AI matching arrives in a later release.</p><div id="h-picks" class="spinner">Loading…</div></section>
      <section class="how"><h2>How virtual tours work</h2><div class="steps">
        <div class="step"><span class="n">1</span><strong>Open a property</strong><p class="small muted">Every listing page has a 360° tour at the top.</p></div>
        <div class="step"><span class="n">2</span><strong>Look around</strong><p class="small muted">Drag or swipe to rotate, scroll or pinch to zoom, go full screen.</p></div>
        <div class="step"><span class="n">3</span><strong>Walk room to room</strong><p class="small muted">Tap the arrows or room buttons to move from living room to bedroom, kitchen and balcony.</p></div></div>
        <p class="small muted">The sample tours on this demo are drawn rooms; sellers add real 360° photos for their own homes.</p></section>
      <section><div class="sec-head"><h2>Verified properties</h2><a href="#/search?verified=1">See all →</a></div><div id="h-verified" class="spinner">Loading…</div></section>
      <section class="cta"><div><h2>Own a home? List it for free.</h2><p>Reach buyers and tenants directly. Add photos, a floor plan and a 360° tour, and manage visit requests in one dashboard.</p></div>
        <a class="btn btn-gold" href="#/seller">List Your Property</a></section>
    </div>`;
  $$("#seg button").forEach((b) => b.onclick = () => { type = b.dataset.t; $$("#seg button").forEach((x) => x.classList.toggle("on", x === b)); });
  $("#home-search").onsubmit = (e) => { e.preventDefault(); location.hash = "#/search?" + new URLSearchParams({ type, q: $("#home-q").value.trim() }); };
  async function load() {
    try {
      const rows = await searchListings({ sort: "newest" });
      const fill = (id, list) => { const el = $(id); el.className = ""; el.innerHTML = list.length ? `<div class="cards">${list.map((p) => cardHTML(p)).join("")}</div>` : '<div class="empty">Nothing here yet.</div>'; wireCards(el); };
      const verified = rows.filter((r) => r.verification_status === "verified");
      fill("#h-featured", [...rows].sort((a, b) => (b.view_count || 0) - (a.view_count || 0)).slice(0, 6));
      fill("#h-picks", verified.slice(0, 3));
      fill("#h-verified", verified.slice(3, 9));
    } catch (e) { ["#h-featured", "#h-picks", "#h-verified"].forEach((id) => { const el = $(id); el.className = ""; showMsg(el, "err", "Couldn't load properties: " + friendlyError(e), load); }); }
  }
  load();
}

// ---------- search results ----------
async function viewSearch(app) {
  const p = hashParams();
  const f = { type: p.type || "", q: p.q || "", location: p.location || "", property_type: p.property_type || "", category: p.category || "", price_min: p.price_min || "",
    price_max: p.price_max || "", bedrooms: p.bedrooms || "", bathrooms: p.bathrooms || "", area_min: p.area_min || "", furnishing: p.furnishing || "",
    amenities: p.amenities ? p.amenities.split(",") : [], available_by: p.available_by || "", verified: p.verified || "", sort: p.sort || "newest" };
  const sel = (v, o) => (v === o ? "selected" : "");
  const FILTER_AM = ["parking", "balcony", "lift", "swimming pool", "gym", "security", "pet friendly", "power backup", "garden", "clubhouse"];
  const budgetLabel = f.type === "sale" ? "Purchase budget (₹)" : f.type === "rent" ? "Rent budget (₹ per month)" : "Budget (₹)";
  app.innerHTML = `<div class="container">
    <form id="top-search" class="searchbar" style="margin-bottom:14px">
      <select id="s-type" style="flex:0 0 130px" aria-label="Buy or rent"><option value="">Buy or rent</option><option value="sale" ${sel(f.type, "sale")}>Buy</option><option value="rent" ${sel(f.type, "rent")}>Rent</option></select>
      <input id="s-q" value="${esc(f.q)}" placeholder='Search e.g. "2BHK in Indiranagar" or "furnished studio"'>
      <button class="btn" type="submit">Search</button></form>
    <div class="layout">
      <aside class="filters card"><h3>Filters</h3><form id="filters">
        <div class="field"><label>Category</label><select name="category"><option value="">Any</option><option value="flat" ${sel(f.category, "flat")}>Flats</option><option value="studio" ${sel(f.category, "studio")}>Studio apartments</option><option value="luxury" ${sel(f.category, "luxury")}>Luxury apartments</option></select></div>
        <div class="field"><label>Configuration</label><select name="bedrooms"><option value="">Any</option><option value="studio" ${sel(f.bedrooms, "studio")}>Studio</option>
          ${["1", "2", "3", "4"].map((n) => `<option value="${n}" ${sel(f.bedrooms, n)}>${n === "4" ? "4+ BHK" : n + " BHK"}</option>`).join("")}</select></div>
        <div class="field"><label>Location (city or locality)</label><input name="location" value="${esc(f.location)}" placeholder="e.g. Koramangala"></div>
        <div class="field"><label>Property type</label><select name="property_type"><option value="">Any</option>
          ${Object.entries(TYPE_LABEL).map(([k, v]) => `<option value="${k}" ${sel(f.property_type, k)}>${v}</option>`).join("")}</select></div>
        <label>${budgetLabel}</label><div class="grid2"><div class="field"><input name="price_min" type="number" min="0" placeholder="Min" value="${esc(f.price_min)}" aria-label="Minimum"></div>
          <div class="field"><input name="price_max" type="number" min="0" placeholder="Max" value="${esc(f.price_max)}" aria-label="Maximum"></div></div>
        <div class="grid2"><div class="field"><label>Bathrooms (min)</label><select name="bathrooms"><option value="">Any</option>
          ${["1", "2", "3"].map((n) => `<option value="${n}" ${sel(f.bathrooms, n)}>${n}+</option>`).join("")}</select></div>
          <div class="field"><label>Min area (sq ft)</label><input name="area_min" type="number" min="0" value="${esc(f.area_min)}"></div></div>
        <div class="field"><label>Furnishing</label><select name="furnishing"><option value="">Any</option>
          ${Object.entries(FURN_LABEL).map(([k, v]) => `<option value="${k}" ${sel(f.furnishing, k)}>${v}</option>`).join("")}</select></div>
        <div class="field"><label>Amenities (must have all)</label><div class="checks">
          ${FILTER_AM.map((a) => `<label><input type="checkbox" name="amenities" value="${a}" ${f.amenities.includes(a) ? "checked" : ""}> ${a}</label>`).join("")}</div></div>
        <div class="field"><label>Available by (rentals)</label><input name="available_by" type="date" value="${esc(f.available_by)}"></div>
        <div class="field"><label class="inline"><input type="checkbox" name="verified" value="1" ${f.verified ? "checked" : ""}> Verified listings only</label></div>
        <button class="btn" type="submit" style="width:100%">Apply filters</button>
        <button class="btn btn-ghost" type="button" id="clear" style="width:100%;margin-top:8px">Clear</button>
      </form></aside>
      <section><div class="results-head"><strong id="count">Searching…</strong>
        <label style="margin:0">Sort: <select id="sort" style="width:auto">
          <option value="newest" ${sel(f.sort, "newest")}>Newest listings</option><option value="price_asc" ${sel(f.sort, "price_asc")}>Price: low to high</option>
          <option value="price_desc" ${sel(f.sort, "price_desc")}>Price: high to low</option><option value="popular" ${sel(f.sort, "popular")}>Most popular</option>
          <option value="area_desc" ${sel(f.sort, "area_desc")}>Area: largest to smallest</option></select></label></div>
        <div id="results" class="spinner">Loading…</div></section></div></div>`;

  const go = (obj) => {
    const clean = {}; Object.entries(obj).forEach(([k, v]) => { if (v && !(Array.isArray(v) && !v.length)) clean[k] = Array.isArray(v) ? v.join(",") : v; });
    location.hash = "#/search?" + new URLSearchParams(clean);
  };
  $("#top-search").onsubmit = (e) => { e.preventDefault(); go({ ...f, type: $("#s-type").value, q: $("#s-q").value.trim() }); };
  $("#filters").onsubmit = (e) => {
    e.preventDefault();
    const d = new FormData(e.target), o = { ...f, amenities: d.getAll("amenities"), verified: d.get("verified") || "" };
    ["category", "location", "property_type", "price_min", "price_max", "bedrooms", "bathrooms", "area_min", "furnishing", "available_by"].forEach((k) => (o[k] = d.get(k)));
    go(o);
  };
  $("#clear").onclick = () => go({ type: f.type, q: f.q });
  $("#sort").onchange = (e) => go({ ...f, sort: e.target.value });

  const box = $("#results");
  async function load() {
    box.className = "spinner"; box.textContent = "Loading…";
    try {
      const rows = await searchListings(f);
      box.className = "";
      $("#count").textContent = `${rows.length} ${rows.length === 1 ? "property" : "properties"} found`;
      box.innerHTML = rows.length ? `<div class="cards">${rows.map((r) => cardHTML(r, f.type)).join("")}</div>` : '<div class="empty">No properties match. Try removing a filter.</div>';
      wireCards(box);
    } catch (e) { box.className = ""; $("#count").textContent = ""; showMsg(box, "err", "Couldn't search: " + friendlyError(e), load); }
  }
  load();
}

// ---------- property detail (also used for the seller's preview) ----------
async function viewProperty(app, id, preview = false) {
  app.innerHTML = '<div class="container spinner">Loading…</div>';
  let res, images;
  try {
    res = await getListing(id);
    if (res) images = await getImages(id);
  } catch (e) { const c = document.createElement("div"); c.className = "container"; app.innerHTML = ""; app.appendChild(c); showMsg(c, "err", "Couldn't load this property: " + friendlyError(e), () => viewProperty(app, id, preview)); return; }
  if (!res) { app.innerHTML = '<div class="container empty"><h2>Property not found</h2><p>It may have been unpublished.</p><a class="btn" href="#/">Back to home</a></div>'; return; }
  const p = res.listing, isMine = res.isMine;
  const photos = images.map((i) => i.image_url);
  if (!photos.length && p.cover_image_url) photos.push(p.cover_image_url);
  const rent = p.listing_type === "rent";
  const fact = (k, v) => `<div><dt>${k}</dt><dd>${v}</dd></div>`;
  const num = (v, s = "") => (v === null || v === undefined ? val(null) : esc(Number(v).toLocaleString("en-IN")) + s);
  const parking = p.parking_spots == null ? val(null) : p.parking_spots === 0 ? "No parking" : `${esc(p.parking_spots)} spot${p.parking_spots > 1 ? "s" : ""}`;
  const video = youtubeLink(p.video_url);
  const loc = [p.address, p.address ? "" : [p.locality, p.city].filter(Boolean).join(", ")].filter(Boolean).join("");

  app.innerHTML = `<div class="container">
    ${isMine ? `<div class="preview-banner"><span><strong>Preview.</strong> Status: <span class="status st-${p.status}">${p.status === "draft" ? "draft (not public)" : p.status}</span> — buyers ${p.status === "published" ? "can see" : "cannot see"} this listing.</span>
      <span><a class="btn btn-small btn-ghost" href="#/seller/edit/${p.id}">Edit</a>
      <button class="btn btn-small" id="pub-toggle">${p.status === "published" ? "Unpublish" : "Publish"}</button>
      <a class="btn btn-small btn-ghost" href="#/seller">Dashboard</a></span></div><div id="pub-msg"></div>` : ""}
    <div class="detail-head"><h1>${esc(p.title)}</h1>
      <div class="tags"><span class="tag">${esc(offerLabel(p))}</span>${verifyBadge(p)}<span class="tag tag-av">${esc(availText(p))}</span></div>
      <p class="muted">📍 ${esc(loc)}</p></div>
    <div class="gallery"><img class="main" id="main-img" src="${esc(photos[0] || PLACEHOLDER)}" alt="Main photo of ${esc(p.title)}">
      <div class="thumbs">${photos.map((u, i) => `<img src="${esc(u)}" data-i="${i}" class="${i === 0 ? "sel" : ""}" alt="Photo ${i + 1}">`).join("")}</div></div>
    <div class="detail-cols"><div>
      <section class="card sec"><h2>🧭 360° virtual tour</h2><div id="tour-box" class="spinner">Loading tour…</div></section>
      <section class="card sec"><h2>Property overview</h2>
        <div class="price-big">${esc(priceText(p))}</div>${p.sale_price != null ? `<div class="muted">Also available to buy: <strong>${esc(inr(p.sale_price))}</strong></div>` : ""}
        <dl class="facts-grid" style="margin-top:14px">
        ${fact("Listing", esc(offerLabel(p)))}${fact("Category", val(p.category ? p.category.charAt(0).toUpperCase() + p.category.slice(1) : null))}
        ${fact("Property type", val(TYPE_LABEL[p.property_type]))}${fact("Configuration", val(configText(p)))}
        ${fact("Built-up area", num(p.area_sqft, " sq ft"))}${fact("Carpet area", num(p.carpet_area_sqft, " sq ft"))}
        ${fact("Bedrooms", val(p.bedrooms))}${fact("Bathrooms", val(p.bathrooms))}
        ${fact("Balcony", (p.amenities || []).includes("balcony") ? "Yes" : "No")}
        ${fact("Floor number", val(p.floor_number))}${fact("Total floors", val(p.total_floors))}
        ${fact("Property age", val(p.property_age_years, " years"))}${fact("Furnishing", val(FURN_LABEL[p.furnishing]))}
        ${fact("Parking", parking)}${fact("Availability", esc(availText(p)))}
        ${fact("Security deposit", p.security_deposit != null ? esc(inr(p.security_deposit)) : val(null))}
        ${fact("Maintenance", p.maintenance_monthly != null ? esc(inr(p.maintenance_monthly)) + "/month" : val(null))}
        ${fact("Verification", verifyBadge(p))}${fact("Listed by", val(p.owner_name))}</dl></section>
      <section class="card sec"><h2>Features &amp; selling points</h2>${featuresHTML(p)}</section>
      <section class="card sec"><h2>Location</h2>${locationHTML(p)}</section>
      <section class="card sec"><h2>Description</h2><p style="white-space:pre-wrap;margin:0">${p.description ? esc(p.description) : '<span class="np muted">Not provided</span>'}</p></section>
      <section class="card sec"><h2>Floor plan &amp; layout</h2><div id="plan-box"></div></section>
      ${video ? `<section class="card sec"><h2>Video</h2><a href="${esc(video)}" target="_blank" rel="noopener noreferrer">Watch the property video ↗</a></section>` : ""}
    </div>
    ${isMine ? "" : `<div class="action-col card">
      <button class="btn ${savedIds.has(p.id) ? "" : "btn-ghost"}" id="fav">${savedIds.has(p.id) ? "♥ Saved" : "♡ Favourite"}</button>
      <button class="btn btn-ghost" id="cmp">${getCompare().includes(p.id) ? "✓ In compare list" : "+ Compare"}</button>
      <button class="btn" id="enq">✉ Enquire</button>
      <button class="btn btn-gold" id="visit">📅 Schedule a Visit</button>
      <small class="muted">Seller contact details are shared only after you enquire or book.</small></div>`}
    </div></div>`;

  mountFloorPlan($("#plan-box"), p);
  mountTour($("#tour-box"), p.id);
  if (!isMine) recordView(p.id);
  $$(".thumbs img", app).forEach((t) => t.onclick = () => {
    $("#main-img").src = t.src; $$(".thumbs img", app).forEach((x) => x.classList.toggle("sel", x === t));
  });

  if (isMine) {
    $("#pub-toggle").onclick = (e) => setPublished(p.id, p.status !== "published", e.currentTarget, $("#pub-msg"), () => viewProperty(app, id, preview));
    return;
  }
  $("#fav").onclick = async (e) => {
    if (!requireLogin("Log in to save favourites.")) return;
    try { const on = await toggleSaved(p.id); e.target.textContent = on ? "♥ Saved" : "♡ Favourite"; e.target.classList.toggle("btn-ghost", !on); toast(on ? "Saved to favourites" : "Removed from favourites"); }
    catch (err) { toast(friendlyError(err), true); }
  };
  $("#cmp").onclick = (e) => { const r = toggleCompare(p.id); if (r !== null) { e.target.textContent = r ? "✓ In compare list" : "+ Compare"; toast(r ? "Added to compare" : "Removed from compare"); } };
  $("#enq").onclick = () => { if (requireLogin("Log in to send an enquiry.")) openEnquiry(p); };
  $("#visit").onclick = () => { if (requireLogin("Log in to schedule a visit.")) openVisit(p); };
}

// ---------- enquiry ----------
function openEnquiry(p) {
  const body = openModal("Enquire about this property", `<p class="muted small">${esc(p.title)}</p>
    <form id="enq-form"><div class="field"><label>Your message</label><textarea name="message" maxlength="2000" required placeholder="Hi, is this still available? I'd like to know more."></textarea></div>
    <div id="enq-msg"></div><button class="btn" type="submit">Send enquiry</button></form>`);
  const form = $("#enq-form", body), msg = $("#enq-msg", body);
  async function send() {
    const message = form.message.value.trim();
    if (!message) { showMsg(msg, "err", "Please write a message."); return; }
    const btn = $("button[type=submit]", form); btn.disabled = true;
    try {
      const visitor = await ensureVisitor();
      const { error } = await db.from("inquiries").insert({ property_id: p.id, visitor_id: visitor.id, message });
      if (error) throw error;
      form.hidden = true; showMsg(msg, "ok", "Sent ✓ The seller will see your enquiry on their dashboard.");   // only AFTER Supabase says OK
    } catch (e) { showMsg(msg, "err", "Not sent. " + friendlyError(e), send); btn.disabled = false; }
  }
  form.onsubmit = (e) => { e.preventDefault(); send(); };
}

// ---------- visit booking ----------
async function openVisit(p) {
  const body = openModal("Schedule a visit", `<p class="muted small">${esc(p.title)}</p><div id="picker">Loading times…</div>
    <div id="visit-msg"></div><button class="btn" id="book" style="margin-top:8px">Request visit</button>`);
  const picker = await mountSlotPicker($("#picker", body), p.id);
  const msg = $("#visit-msg", body), btn = $("#book", body);
  async function book() {
    const iso = picker.value();
    if (!iso) { showMsg(msg, "err", "Please pick a time slot."); return; }
    btn.disabled = true;
    try {
      const visitor = await ensureVisitor();
      const { error } = await db.from("tour_bookings").insert({ property_id: p.id, visitor_id: visitor.id, requested_time: iso });
      if (error) throw error;
      $("#picker", body).hidden = true; btn.hidden = true;
      showMsg(msg, "ok", `Booked ✓ Visit requested for ${fmtDateTime(iso)}. Status: requested. Track it under "My visits".`);   // only AFTER Supabase says OK
    } catch (e) {
      btn.disabled = false;
      if (e && e.code === "23505") { showMsg(msg, "err", "That time was just booked. Please pick another."); picker.reload(); }
      else showMsg(msg, "err", "Not booked. " + friendlyError(e), book);
    }
  }
  btn.onclick = book;
}

// ---------- favourites ----------
async function viewFavourites(app) {
  if (!requireLogin("Log in to see your favourites.")) return;
  app.innerHTML = '<div class="container"><h2>My favourites</h2><div id="fav-list" class="spinner">Loading…</div></div>';
  const box = $("#fav-list");
  async function load() {
    try {
      const { data, error } = await db.from("saved_properties").select("property_id, created_at").order("created_at", { ascending: false });
      if (error) throw error;
      const ids = (data || []).map((r) => r.property_id);
      let rows = [];
      if (ids.length) { const r = await db.from("properties_feed").select("*").in("id", ids); if (r.error) throw r.error; rows = r.data || []; }
      await loadSavedIds();
      box.className = "";
      box.innerHTML = rows.length ? `<div class="cards">${rows.map(cardHTML).join("")}</div>` : '<div class="empty">No favourites yet. Tap the ♡ on a property to save it.</div>';
      wireCards(box);
    } catch (e) { box.className = ""; showMsg(box, "err", "Couldn't load favourites: " + friendlyError(e), load); }
  }
  load();
}

// ---------- compare ----------
async function viewCompare(app) {
  const ids = getCompare();
  app.innerHTML = '<div class="container"><h2>Compare properties</h2><div id="cmp-box" class="spinner">Loading…</div></div>';
  const box = $("#cmp-box");
  if (!ids.length) { box.className = "empty"; box.innerHTML = 'Nothing to compare yet. Tick "Compare" on up to 4 properties. <br><a class="btn" href="#/">Browse properties</a>'; return; }
  async function load() {
    try {
      const { data, error } = await db.from("properties_feed").select("*").in("id", ids);
      if (error) throw error;
      const rows = ids.map((i) => (data || []).find((r) => r.id === i)).filter(Boolean);
      if (rows.length !== ids.length) setCompare(rows.map((r) => r.id));   // drop listings that were unpublished
      box.className = "";
      if (!rows.length) { box.className = "empty"; box.textContent = "These properties are no longer available."; return; }
      const line = (label, fn) => `<tr><th class="rowhead">${label}</th>${rows.map((r) => `<td>${fn(r)}</td>`).join("")}</tr>`;
      box.innerHTML = `<div class="table-wrap"><table>
        <tr><th class="rowhead"></th>${rows.map((r) => `<th><a href="#/property/${r.id}">${esc(r.title)}</a><br><button class="btn btn-small btn-ghost" data-rm="${r.id}" style="margin-top:6px">Remove</button></th>`).join("")}</tr>
        ${line("Price", (r) => `<strong>${esc(priceText(r))}</strong>`)}${line("Type", (r) => val(TYPE_LABEL[r.property_type]))}
        ${line("Configuration", (r) => val(configText(r)))}${line("Verification", (r) => verifyBadge(r))}${line("Bedrooms", (r) => val(r.bedrooms))}${line("Bathrooms", (r) => val(r.bathrooms))}
        ${line("Area", (r) => val(r.area_sqft ? Number(r.area_sqft).toLocaleString("en-IN") : null, " sq ft"))}
        ${line("Locality", (r) => val([r.locality, r.city].filter(Boolean).join(", ")))}${line("Furnishing", (r) => val(FURN_LABEL[r.furnishing]))}
        ${line("Available from", (r) => val(fmtDate(r.available_from)))}${line("Parking spots", (r) => val(r.parking_spots))}
        ${line("Amenities", (r) => (r.amenities && r.amenities.length ? esc(r.amenities.join(", ")) : val(null)))}
        ${line("Features", (r) => ((r.highlights || []).length ? esc(r.highlights.map((k) => (FEATURE_INFO[k] || [0, k])[1]).join(", ")) : val(null)))}
        ${line("Security deposit", (r) => (r.security_deposit != null ? esc(inr(r.security_deposit)) : val(null)))}
        ${line("Maintenance", (r) => (r.maintenance_monthly != null ? esc(inr(r.maintenance_monthly)) + "/month" : val(null)))}
      </table></div><p><button class="btn btn-ghost" id="cmp-clear">Clear all</button></p>`;
      $$("[data-rm]", box).forEach((b) => b.onclick = () => { toggleCompare(b.dataset.rm); viewCompare(app); });
      $("#cmp-clear").onclick = () => { setCompare([]); viewCompare(app); };
    } catch (e) { box.className = ""; showMsg(box, "err", "Couldn't load comparison: " + friendlyError(e), load); }
  }
  load();
}

// ---------- my visits (buyer) ----------
async function viewVisits(app) {
  if (!requireLogin("Log in to see your visits.")) return;
  app.innerHTML = '<div class="container"><h2>My visits</h2><div id="v-list" class="spinner">Loading…</div></div>';
  const box = $("#v-list");
  async function load() {
    try {
      const { data, error } = await db.from("tour_bookings").select("*, properties(id, title, city, locality)").order("requested_time", { ascending: false });
      if (error) throw error;
      box.className = "";
      if (!data.length) { box.innerHTML = '<div class="empty">No visits yet. Open a property and tap "Schedule visit".</div>'; return; }
      box.innerHTML = data.map((b) => `<div class="row" data-id="${b.id}"><div class="info">
        <strong>${b.properties ? `<a href="#/property/${b.properties.id}">${esc(b.properties.title)}</a>` : "Listing no longer public"}</strong><br>
        <span>${esc(fmtDateTime(b.requested_time))} (IST)</span>
        ${b.status === "rescheduled" ? '<br><span class="small">The seller suggested this new time. Accept it or cancel.</span>' : ""}
        ${b.seller_note ? `<br><span class="small muted">Seller note: ${esc(b.seller_note)}</span>` : ""}</div>
        <div class="btns"><span class="status st-${b.status}">${b.status}</span>
        ${b.status === "rescheduled" ? '<button class="btn btn-small" data-act="confirmed">Accept new time</button>' : ""}
        ${["requested", "confirmed", "rescheduled"].includes(b.status) ? '<button class="btn btn-small btn-danger" data-act="cancelled">Cancel visit</button>' : ""}</div></div>`).join("") + '<div id="v-msg"></div>';
      $$("[data-act]", box).forEach((btn) => btn.onclick = async () => {
        const id = btn.closest(".row").dataset.id, status = btn.dataset.act;
        if (status === "cancelled" && !confirm("Cancel this visit?")) return;
        btn.disabled = true;
        const { data: upd, error } = await db.from("tour_bookings").update({ status }).eq("id", id).select();
        if (error || !upd || !upd.length) { showMsg($("#v-msg"), "err", "Couldn't update: " + (error ? friendlyError(error) : "no change was saved."), load); btn.disabled = false; return; }
        toast(status === "confirmed" ? "Visit confirmed ✓" : "Visit cancelled"); load();
      });
    } catch (e) { box.className = ""; showMsg(box, "err", "Couldn't load visits: " + friendlyError(e), load); }
  }
  load();
}

// ---------- login / sign up ----------
function viewLogin(app) {
  let mode = "login";
  function draw() {
    app.innerHTML = `<div class="container" style="max-width:440px"><div class="card"><h2>${mode === "login" ? "Log in" : "Create your account"}</h2>
      <p class="muted small">One account works for both buying/renting and selling.</p>
      <form id="auth-form">
        ${mode === "signup" ? '<div class="field"><label>Your name</label><input name="name" required maxlength="120" autocomplete="name"></div>' : ""}
        <div class="field"><label>Email</label><input name="email" type="email" required autocomplete="email"></div>
        <div class="field"><label>Password</label><input name="password" type="password" required minlength="6" autocomplete="${mode === "login" ? "current-password" : "new-password"}"></div>
        <div id="auth-msg"></div>
        <button class="btn" type="submit" style="width:100%">${mode === "login" ? "Log in" : "Sign up"}</button></form>
      <p class="center small">${mode === "login" ? 'New here? <a href="#" id="swap">Create an account</a>' : 'Already have an account? <a href="#" id="swap">Log in</a>'}</p></div></div>`;
    $("#swap").onclick = (e) => { e.preventDefault(); mode = mode === "login" ? "signup" : "login"; draw(); };
    const form = $("#auth-form"), msg = $("#auth-msg");
    form.onsubmit = async (e) => {
      e.preventDefault();
      const btn = $("button[type=submit]", form); btn.disabled = true;
      const email = form.email.value.trim(), password = form.password.value;
      try {
        if (mode === "signup") {
          const { data, error } = await db.auth.signUp({ email, password, options: { data: { name: form.name.value.trim() } } });
          if (error) throw error;
          if (!data.session) { showMsg(msg, "info", "Account created. Check your email to confirm it, then log in."); btn.disabled = false; return; }
        } else {
          const { error } = await db.auth.signInWithPassword({ email, password });
          if (error) throw error;
        }
        // app.js reacts to the sign-in event and updates the header
        await refreshUser(); await loadSavedIds(); renderAuthBox();
        toast("Welcome!"); location.hash = returnTo && returnTo !== "#/login" ? returnTo : "#/";
      } catch (err) { showMsg(msg, "err", friendlyError(err)); btn.disabled = false; }
    };
  }
  draw();
}

// ---------- account (phone number etc.) ----------
async function viewAccount(app) {
  if (!requireLogin("Log in to see your account.")) return;
  app.innerHTML = '<div class="container" style="max-width:520px"><div class="card"><h2>My account</h2><div id="acc">Loading…</div></div></div>';
  try {
    const [visitor, owner] = [await getMyVisitor(), await getMyOwner()];
    const row = visitor || owner;
    $("#acc").innerHTML = `<p class="muted small">Signed in as ${esc(currentUser.email)}. Sellers see your name and phone only when you enquire or book a visit with them.</p>
      <form id="acc-form"><div class="field"><label>Name</label><input name="name" required maxlength="120" value="${esc(row ? row.name : defaultName(currentUser))}"></div>
      <div class="field"><label>Phone</label><input name="phone" placeholder="+91 98765 43210" value="${esc(row && row.phone ? row.phone : "")}"></div>
      <div id="acc-msg"></div><button class="btn" type="submit">Save</button></form>`;
    const form = $("#acc-form"), msg = $("#acc-msg");
    form.onsubmit = async (e) => {
      e.preventDefault();
      const patch = { name: form.name.value.trim(), phone: form.phone.value.trim() || null };
      try {
        for (const [table, r] of [["visitors", visitor], ["owners", owner]]) {
          if (!r) continue;
          const { error } = await db.from(table).update(patch).eq("id", r.id);
          if (error) throw error;
        }
        if (!visitor && !owner) {
          const v = await ensureVisitor();
          const { error } = await db.from("visitors").update(patch).eq("id", v.id);
          if (error) throw error;
        }
        showMsg(msg, "ok", "Saved ✓");
      } catch (err) { showMsg(msg, "err", "Not saved. " + friendlyError(err)); }
    };
  } catch (e) { showMsg($("#acc"), "err", friendlyError(e)); }
}
