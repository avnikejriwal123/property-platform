// Seller screens: dashboard, listing form (with uploads), enquiries, visit management.

const ALLOWED_IMG = ["image/jpeg", "image/png", "image/webp"];
const MAX_IMG = 5 * 1024 * 1024;

// Publish / unpublish. "Published" is only shown after Supabase answers with no error.
async function setPublished(id, publish, btn, msgBox, onDone) {
  const run = async () => {
    btn.disabled = true;
    const { data, error } = await db.from("properties").update({ status: publish ? "published" : "draft" }).eq("id", id).select();
    btn.disabled = false;
    if (error || !data || !data.length) { showMsg(msgBox, "err", (publish ? "Not published. " : "Not unpublished. ") + (error ? friendlyError(error) : "No change was saved."), run); return; }
    toast(publish ? "Published ✓ It now appears in search." : "Unpublished ✓ It is hidden from buyers.");
    onDone();
  };
  if (publish) {
    const { data } = await db.from("properties").select("cover_image_url").eq("id", id).maybeSingle();
    if (data && !data.cover_image_url && !confirm("This listing has no photos yet. Publish anyway?")) return;
  }
  run();
}

// ---------- entry: switch to the seller side ----------
async function viewSeller(app) {
  if (!requireLogin("Log in to use the seller side.")) return;
  app.innerHTML = '<div class="container spinner">Loading…</div>';
  let owner;
  try { owner = await getMyOwner(); } catch (e) { app.innerHTML = '<div class="container" id="err"></div>'; showMsg($("#err"), "err", friendlyError(e), () => viewSeller(app)); return; }
  if (!owner) {
    app.innerHTML = `<div class="container" style="max-width:560px"><div class="card center"><h2>Sell or rent out your home</h2>
      <p>List a property, get enquiries and manage visit requests. You can still buy and rent with the same login.</p>
      <div id="sw-msg"></div><button class="btn btn-gold" id="switch">Switch to the seller side</button></div></div>`;
    $("#switch").onclick = async (e) => {
      e.target.disabled = true;
      try { await ensureOwner(); viewSeller(app); } catch (err) { showMsg($("#sw-msg"), "err", friendlyError(err)); e.target.disabled = false; }
    };
    return;
  }
  let tab = hashParams().tab || "listings";
  app.innerHTML = `<div class="container"><div class="results-head"><h2 style="margin:0">Seller dashboard</h2>
      <a class="btn" href="#/seller/new">+ New listing</a></div>
    <div class="tabs" id="tabs"><button data-t="listings">Listings</button><button data-t="enquiries">Enquiries</button><button data-t="visits">Visit requests</button></div>
    <div id="tab-body" class="spinner">Loading…</div></div>`;
  function show(t) {
    tab = t; $$("#tabs button").forEach((b) => b.classList.toggle("on", b.dataset.t === t));
    const body = $("#tab-body"); body.className = ""; body.innerHTML = '<div class="spinner">Loading…</div>';
    ({ listings: sellerListings, enquiries: sellerEnquiries, visits: sellerVisits }[t])(body, owner);
  }
  $$("#tabs button").forEach((b) => b.onclick = () => show(b.dataset.t));
  show(tab);
}

// ---------- listings tab ----------
async function sellerListings(body, owner) {
  async function load() {
    const { data, error } = await db.from("properties").select("*").eq("owner_id", owner.id).order("created_at", { ascending: false });
    if (error) { showMsg(body, "err", "Couldn't load listings: " + friendlyError(error), load); return; }
    const active = data.filter((p) => p.status === "published"), inactive = data.filter((p) => p.status !== "published");
    const row = (p) => `<div class="row" data-id="${p.id}"><div class="info" style="display:flex;gap:12px">
        <img src="${esc(p.cover_image_url || PLACEHOLDER)}" alt="" style="width:96px;height:72px;object-fit:cover;border-radius:8px">
        <div><strong>${esc(p.title)}</strong><br><span>${esc(priceText(p))}</span> · <span class="muted small">${esc([p.locality, p.city].filter(Boolean).join(", "))}</span><br>
        <span class="status st-${p.status}">${p.status === "draft" ? "draft (inactive)" : p.status}</span></div></div>
      <div class="btns"><a class="btn btn-small btn-ghost" href="#/seller/preview/${p.id}">Preview</a>
        <a class="btn btn-small btn-ghost" href="#/seller/edit/${p.id}">Edit</a>
        ${p.status === "published"
          ? `<button class="btn btn-small" data-pub="0">Unpublish</button><button class="btn btn-small btn-ghost" data-close="${p.listing_type === "rent" ? "rented" : "sold"}">Mark ${p.listing_type === "rent" ? "rented" : "sold"}</button>`
          : `<button class="btn btn-small" data-pub="1">${p.status === "draft" ? "Publish" : "Republish"}</button>`}
        <button class="btn btn-small btn-danger" data-del>Delete</button></div></div>`;
    body.innerHTML = `<div id="l-msg"></div><h3>Active (${active.length})</h3>${active.map(row).join("") || '<p class="muted">No active listings.</p>'}
      <h3 style="margin-top:20px">Inactive — drafts, sold, rented (${inactive.length})</h3>${inactive.map(row).join("") || '<p class="muted">None.</p>'}`;
    const msg = $("#l-msg", body);
    $$("[data-pub]", body).forEach((b) => b.onclick = () => setPublished(b.closest(".row").dataset.id, b.dataset.pub === "1", b, msg, load));
    $$("[data-close]", body).forEach((b) => b.onclick = async () => {
      if (!confirm(`Mark as ${b.dataset.close}? It will be hidden from buyers.`)) return;
      const { error } = await db.from("properties").update({ status: b.dataset.close }).eq("id", b.closest(".row").dataset.id);
      if (error) showMsg(msg, "err", friendlyError(error)); else { toast("Updated ✓"); load(); }
    });
    $$("[data-del]", body).forEach((b) => b.onclick = async () => {
      if (!confirm("Permanently delete this listing and its enquiries/visits? This cannot be undone.")) return;
      const { error } = await db.from("properties").delete().eq("id", b.closest(".row").dataset.id);
      if (error) showMsg(msg, "err", friendlyError(error)); else { toast("Deleted"); load(); }
    });
  }
  load();
}

// ---------- enquiries tab ----------
async function sellerEnquiries(body) {
  async function load() {
    const { data, error } = await db.from("inquiries").select("*, visitors(name, phone, email), properties(id, title)").order("created_at", { ascending: false });
    if (error) { showMsg(body, "err", "Couldn't load enquiries: " + friendlyError(error), load); return; }
    body.innerHTML = data.length ? data.map((q) => `<div class="row"><div class="info">
        <strong>${q.properties ? `<a href="#/seller/preview/${q.properties.id}">${esc(q.properties.title)}</a>` : "Listing"}</strong>
        <span class="muted small"> · ${esc(fmtDateTime(q.created_at))}</span>
        <p style="white-space:pre-wrap;margin:6px 0">${esc(q.message)}</p>
        <span class="small">From <strong>${esc(q.visitors ? q.visitors.name : "Unknown")}</strong>
        ${q.visitors && q.visitors.phone ? ` · 📞 ${esc(q.visitors.phone)}` : ""}${q.visitors && q.visitors.email ? ` · ✉ ${esc(q.visitors.email)}` : ""}</span></div></div>`).join("")
      : '<div class="empty">No enquiries yet.</div>';
  }
  load();
}

// ---------- visit requests tab ----------
async function sellerVisits(body) {
  async function update(id, patch, msgBox) {
    const { data, error } = await db.from("tour_bookings").update(patch).eq("id", id).select();
    if (error || !data || !data.length) {
      const text = error && error.code === "23505" ? "That time was just booked. Please pick another." : "Not saved. " + (error ? friendlyError(error) : "No change was made.");
      showMsg(msgBox, "err", text); return false;
    }
    toast("Updated ✓"); load(); return true;
  }
  async function load() {
    const { data, error } = await db.from("tour_bookings").select("*, visitors(name, phone, email), properties(id, title)").order("requested_time", { ascending: false });
    if (error) { showMsg(body, "err", "Couldn't load visits: " + friendlyError(error), load); return; }
    body.innerHTML = '<div id="v-msg"></div>' + (data.length ? data.map((b) => {
      const s = b.status, btn = (a, label, cls = "") => `<button class="btn btn-small ${cls}" data-act="${a}">${label}</button>`;
      return `<div class="row" data-id="${b.id}" data-prop="${b.properties ? b.properties.id : ""}"><div class="info">
        <strong>${esc(b.properties ? b.properties.title : "Listing")}</strong><br>
        <span>${esc(fmtDateTime(b.requested_time))} (IST)</span><br>
        <span class="small">Visitor: <strong>${esc(b.visitors ? b.visitors.name : "Unknown")}</strong>${b.visitors && b.visitors.phone ? ` · 📞 ${esc(b.visitors.phone)}` : ""}${b.visitors && b.visitors.email ? ` · ✉ ${esc(b.visitors.email)}` : ""}</span>
        ${b.seller_note ? `<br><span class="small muted">Your note: ${esc(b.seller_note)}</span>` : ""}
        ${s === "rescheduled" ? '<br><span class="small">Waiting for the visitor to accept the new time.</span>' : ""}</div>
        <div class="btns"><span class="status st-${s}">${s}</span>
        ${s === "requested" ? btn("confirmed", "Accept") + btn("rescheduled", "Reschedule", "btn-ghost") + btn("declined", "Decline", "btn-danger") : ""}
        ${s === "confirmed" ? btn("completed", "Mark completed") + btn("rescheduled", "Reschedule", "btn-ghost") + btn("cancelled", "Cancel", "btn-danger") : ""}
        ${s === "rescheduled" ? btn("rescheduled", "Reschedule again", "btn-ghost") + btn("cancelled", "Cancel", "btn-danger") : ""}</div></div>`;
    }).join("") : '<div class="empty">No visit requests yet.</div>');
    const msg = $("#v-msg", body);
    $$("[data-act]", body).forEach((b) => b.onclick = async () => {
      const row = b.closest(".row"), id = row.dataset.id, act = b.dataset.act;
      if (act === "rescheduled") return openReschedule(row.dataset.prop, id, update, msg);
      if (act === "declined" || act === "cancelled") {
        const note = prompt(act === "declined" ? "Reason for declining (optional, the visitor sees this):" : "Note for the visitor (optional):");
        if (note === null) return;
        return update(id, { status: act, seller_note: note.trim() || null }, msg);
      }
      update(id, { status: act }, msg);
    });
  }
  load();
}
async function openReschedule(propertyId, bookingId, update, msgBox) {
  const body = openModal("Suggest a new time", `<div id="picker">Loading times…</div>
    <div class="field"><label>Note for the visitor (optional)</label><input id="rs-note" maxlength="500"></div>
    <div id="rs-msg"></div><button class="btn" id="rs-go">Send new time</button>`);
  const picker = await mountSlotPicker($("#picker", body), propertyId);
  $("#rs-go", body).onclick = async () => {
    const iso = picker.value();
    if (!iso) { showMsg($("#rs-msg", body), "err", "Please pick a time slot."); return; }
    const ok = await update(bookingId, { status: "rescheduled", requested_time: iso, seller_note: $("#rs-note", body).value.trim() || null }, $("#rs-msg", body));
    if (ok) closeModal(); else picker.reload();
  };
}

// ---------- create / edit listing ----------
function storagePathFromUrl(url) {
  const marker = `/object/public/${APP_CONFIG.BUCKET}/`;
  const i = url.indexOf(marker);
  return i === -1 ? null : decodeURIComponent(url.slice(i + marker.length));
}
function checkImage(file) {
  if (!ALLOWED_IMG.includes(file.type)) return `"${file.name}" is not allowed. Use JPG, PNG or WEBP.`;
  if (file.size > MAX_IMG) return `"${file.name}" is bigger than 5 MB.`;
  return null;
}
async function uploadImage(propertyId, file, tag) {
  const safe = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
  const path = `${currentUser.id}/${propertyId}/${Date.now()}-${tag}-${safe}`;       // must start with the user's id
  const { error } = await db.storage.from(APP_CONFIG.BUCKET).upload(path, file, { contentType: file.type, upsert: false });
  if (error) throw error;
  return db.storage.from(APP_CONFIG.BUCKET).getPublicUrl(path).data.publicUrl;
}

async function viewListingForm(app, editId) {
  if (!requireLogin("Log in to use the seller side.")) return;
  app.innerHTML = '<div class="container spinner">Loading…</div>';
  let owner, p = {}, images = [];
  try {
    owner = await getMyOwner();
    if (!owner) { location.hash = "#/seller"; return; }
    if (editId) {
      const r = await db.from("properties").select("*").eq("id", editId).eq("owner_id", owner.id).maybeSingle();
      if (r.error) throw r.error;
      if (!r.data) { app.innerHTML = '<div class="container empty">Listing not found.</div>'; return; }
      p = r.data; images = await getImages(editId);
    }
  } catch (e) { app.innerHTML = '<div class="container" id="err"></div>'; showMsg($("#err"), "err", friendlyError(e), () => viewListingForm(app, editId)); return; }

  const v = (x) => (x === null || x === undefined ? "" : esc(x));
  const sel = (cur, o) => (cur === o ? "selected" : "");
  const knownAm = new Set(AMENITIES), have = new Set(p.amenities || []);
  const otherAm = (p.amenities || []).filter((a) => !knownAm.has(a)).join(", ");
  app.innerHTML = `<div class="container" style="max-width:820px"><h2>${editId ? "Edit listing" : "Create a listing"}</h2>
    <form id="lf" class="card" novalidate>
      <div class="field"><label>Title *</label><input name="title" required minlength="3" maxlength="150" value="${v(p.title)}" placeholder="e.g. Bright 2BHK in Indiranagar"></div>
      <div class="grid3">
        <div class="field"><label>Buy or rent *</label><select name="listing_type"><option value="sale" ${sel(p.listing_type, "sale")}>For sale</option><option value="rent" ${sel(p.listing_type, "rent")}>For rent</option></select></div>
        <div class="field"><label>Property type *</label><select name="property_type">${Object.entries(TYPE_LABEL).map(([k, l]) => `<option value="${k}" ${sel(p.property_type, k)}>${l}</option>`).join("")}</select></div>
        <div class="field"><label>Price in ₹ * <span class="muted small" id="price-hint">(rent: per month)</span></label><input name="price" type="number" min="0" step="1" required value="${v(p.price)}"></div>
      </div>
      <div class="grid3">
        <div class="field"><label>City *</label><input name="city" required value="${v(p.city)}"></div>
        <div class="field"><label>Locality</label><input name="locality" value="${v(p.locality)}"></div>
        <div class="field"><label>Address</label><input name="address" value="${v(p.address)}"></div>
      </div>
      <div class="grid3">
        <div class="field"><label>Bedrooms</label><input name="bedrooms" type="number" min="0" max="50" value="${v(p.bedrooms)}"></div>
        <div class="field"><label>Bathrooms</label><input name="bathrooms" type="number" min="0" max="50" value="${v(p.bathrooms)}"></div>
        <div class="field"><label>Area (sq ft)</label><input name="area_sqft" type="number" min="1" step="any" value="${v(p.area_sqft)}"></div>
        <div class="field"><label>Floor</label><input name="floor_number" type="number" min="-2" max="200" value="${v(p.floor_number)}"></div>
        <div class="field"><label>Total floors</label><input name="total_floors" type="number" min="0" max="200" value="${v(p.total_floors)}"></div>
        <div class="field"><label>Parking spots</label><input name="parking_spots" type="number" min="0" max="20" value="${v(p.parking_spots)}"></div>
        <div class="field"><label>Property age (years)</label><input name="property_age_years" type="number" min="0" max="200" value="${v(p.property_age_years)}"></div>
        <div class="field"><label>Furnishing</label><select name="furnishing"><option value="">Not provided</option>${Object.entries(FURN_LABEL).map(([k, l]) => `<option value="${k}" ${sel(p.furnishing, k)}>${l}</option>`).join("")}</select></div>
        <div class="field"><label>Available from</label><input name="available_from" type="date" value="${v(p.available_from)}"></div>
        <div class="field"><label>Security deposit (₹)</label><input name="security_deposit" type="number" min="0" value="${v(p.security_deposit)}"></div>
        <div class="field"><label>Maintenance (₹/month)</label><input name="maintenance_monthly" type="number" min="0" value="${v(p.maintenance_monthly)}"></div>
      </div>
      <div class="field"><label>Amenities</label><div class="checks">${AMENITIES.map((a) => `<label><input type="checkbox" name="amenities" value="${a}" ${have.has(a) ? "checked" : ""}> ${a}</label>`).join("")}</div>
        <input name="other_amenities" placeholder="Other amenities, separated by commas" value="${esc(otherAm)}" style="margin-top:8px"></div>
      <div class="field"><label>Description</label><textarea name="description" maxlength="5000">${v(p.description)}</textarea></div>

      <h3>Photos &amp; floor plan</h3>
      <div class="field"><label>Photos (JPG, PNG or WEBP, up to 5 MB each). The first photo is the cover.</label>
        <div class="photo-edit" id="existing">${images.map((i) => `<figure data-id="${i.id}"><img src="${esc(i.image_url)}" alt=""><button type="button" aria-label="Remove photo" data-rm>×</button></figure>`).join("")}</div>
        <input type="file" name="photos" accept="image/jpeg,image/png,image/webp" multiple></div>
      <div class="field"><label>Floor plan image (a normal picture — it won't be clickable)</label>
        <div id="fp-now">${p.floor_plan_url ? `<img src="${esc(p.floor_plan_url)}" alt="Floor plan" style="max-width:240px;border-radius:8px"> <button type="button" class="btn btn-small btn-ghost" id="fp-rm">Remove</button>` : ""}</div>
        <input type="file" name="floorplan" accept="image/jpeg,image/png,image/webp"></div>
      <div class="field"><label>Video link (optional, e.g. a YouTube link starting with https://)</label><input name="video_url" type="url" placeholder="https://" value="${v(p.video_url)}"></div>
      <div id="lf-msg"></div>
      <button class="btn" type="submit">${editId ? "Save changes" : "Save draft & preview"}</button>
      <a class="btn btn-ghost" href="#/seller">Cancel</a>
    </form></div>`;

  const form = $("#lf"), msg = $("#lf-msg");
  trackDirty(form);
  let savedId = editId || null;

  // remove an existing photo
  $$("[data-rm]", form).forEach((b) => b.onclick = async () => {
    if (!confirm("Remove this photo?")) return;
    const fig = b.closest("figure"), img = images.find((i) => i.id === fig.dataset.id);
    try {
      const { error } = await db.from("property_images").delete().eq("id", img.id);
      if (error) throw error;
      const path = storagePathFromUrl(img.image_url); if (path) await db.storage.from(APP_CONFIG.BUCKET).remove([path]);
      images = images.filter((i) => i.id !== img.id); fig.remove();
      const first = images[0] ? images[0].image_url : null;                       // keep the cover in step
      await db.from("properties").update({ cover_image_url: first }).eq("id", editId);
      toast("Photo removed");
    } catch (e) { showMsg(msg, "err", friendlyError(e)); }
  });
  const fpRm = $("#fp-rm", form);
  if (fpRm) fpRm.onclick = async () => {
    if (!confirm("Remove the floor plan?")) return;
    const old = p.floor_plan_url;
    const { error } = await db.from("properties").update({ floor_plan_url: null }).eq("id", editId);
    if (error) { showMsg(msg, "err", friendlyError(error)); return; }
    const path = storagePathFromUrl(old); if (path) await db.storage.from(APP_CONFIG.BUCKET).remove([path]);
    p.floor_plan_url = null; $("#fp-now").innerHTML = ""; toast("Floor plan removed");
  };

  async function save() {
    const f = form, num = (n) => (f[n].value === "" ? null : Number(f[n].value)), txt = (n) => f[n].value.trim() || null;
    const photos = Array.from(f.photos.files), plan = f.floorplan.files[0];
    for (const file of [...photos, ...(plan ? [plan] : [])]) { const bad = checkImage(file); if (bad) { showMsg(msg, "err", bad); return; } }
    const title = f.title.value.trim();
    if (title.length < 3) { showMsg(msg, "err", "Please enter a title (at least 3 characters)."); return; }
    if (f.price.value === "" || Number(f.price.value) < 0) { showMsg(msg, "err", "Please enter a price."); return; }
    if (!f.city.value.trim()) { showMsg(msg, "err", "Please enter the city."); return; }
    const video = txt("video_url");
    if (video && !/^https:\/\//i.test(video)) { showMsg(msg, "err", "The video link must start with https://"); return; }
    if (num("floor_number") !== null && num("total_floors") !== null && num("floor_number") > num("total_floors")) { showMsg(msg, "err", "Floor can't be higher than total floors."); return; }
    const amenities = [...new Set([...new FormData(f).getAll("amenities"), ...f.other_amenities.value.split(",").map((s) => s.trim().toLowerCase()).filter(Boolean)])];
    // NOTE: we never send id, created_at, updated_at or verification_status.
    const row = { title, listing_type: f.listing_type.value, property_type: f.property_type.value, price: Number(f.price.value),
      city: f.city.value.trim(), locality: txt("locality"), address: txt("address"), description: txt("description"),
      bedrooms: num("bedrooms"), bathrooms: num("bathrooms"), area_sqft: num("area_sqft"), floor_number: num("floor_number"), total_floors: num("total_floors"),
      parking_spots: num("parking_spots"), property_age_years: num("property_age_years"), furnishing: txt("furnishing"),
      available_from: txt("available_from"), security_deposit: num("security_deposit"), maintenance_monthly: num("maintenance_monthly"),
      amenities, video_url: video };
    const btn = $("button[type=submit]", f); btn.disabled = true; showMsg(msg, "info", "Saving…");
    try {
      let saved;
      if (savedId) { const r = await db.from("properties").update(row).eq("id", savedId).select().single(); if (r.error) throw r.error; saved = r.data; }
      else { const r = await db.from("properties").insert({ ...row, owner_id: owner.id }).select().single(); if (r.error) throw r.error; saved = r.data; savedId = saved.id; }
      if (photos.length) {
        showMsg(msg, "info", "Uploading photos…");
        const max = await db.from("property_images").select("sort_order").eq("property_id", savedId).order("sort_order", { ascending: false }).limit(1);
        let next = max.data && max.data.length ? max.data[0].sort_order + 1 : 1;
        let firstUrl = null;
        for (let i = 0; i < photos.length; i++) {
          const url = await uploadImage(savedId, photos[i], i);
          const ins = await db.from("property_images").insert({ property_id: savedId, image_url: url, sort_order: next++ });
          if (ins.error) throw ins.error;
          if (!firstUrl) firstUrl = url;
        }
        if (!saved.cover_image_url && firstUrl) { const c = await db.from("properties").update({ cover_image_url: firstUrl }).eq("id", savedId); if (c.error) throw c.error; }
        f.photos.value = "";
      }
      if (plan) {
        showMsg(msg, "info", "Uploading floor plan…");
        const url = await uploadImage(savedId, plan, "plan");
        const u = await db.from("properties").update({ floor_plan_url: url }).eq("id", savedId); if (u.error) throw u.error;
        f.floorplan.value = "";
      }
      delete form.dataset.dirty;
      toast("Saved ✓");
      location.hash = `#/seller/preview/${savedId}`;
    } catch (e) { showMsg(msg, "err", "Not saved completely. " + friendlyError(e) + " Your details are still here.", save); btn.disabled = false; }
  }
  form.onsubmit = (e) => { e.preventDefault(); save(); };
}
