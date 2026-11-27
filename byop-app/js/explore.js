// Stage 1 "Explore": 360° tour, 2D floor plan, feature icons, map + nearby places.

// ---------- features (only shown when the listing really has them) ----------
const FEATURE_INFO = {
  parking: ["🅿️", "Reserved parking", "Dedicated parking for residents"], lift: ["🛗", "Lift", "Lift access to every floor"],
  security: ["🛡️", "24/7 security", "Round-the-clock security staff"], cctv: ["📹", "CCTV surveillance", "Cameras at entrances and common areas"],
  "power backup": ["🔋", "Power backup", "Backup supply for lights and lifts"], gym: ["🏋️", "Gymnasium", "Equipped gym in the community"],
  "swimming pool": ["🏊", "Swimming pool", "Pool for residents"], clubhouse: ["🏛️", "Clubhouse", "Shared lounge and event space"],
  garden: ["🌳", "Garden", "Landscaped green area"], "play area": ["🛝", "Children's play area", "Safe play space for kids"],
  "pet friendly": ["🐾", "Pet-friendly premises", "Pets are welcome"], balcony: ["🌇", "Balcony", "Private balcony with an outdoor view"],
  natural_light: ["☀️", "Natural lighting", "Large windows bring in daylight"], cross_ventilation: ["🌬️", "Cross ventilation", "Windows on opposite sides keep air moving"],
  spacious_interiors: ["📐", "Spacious interiors", "Generous room sizes for the area"], modular_kitchen: ["🍳", "Modular kitchen", "Fitted cabinets and counters"],
  nearby_schools_hospitals: ["🏫", "Schools & hospitals nearby", "Within a few kilometres"], public_transport: ["🚇", "Public transport", "Bus or metro access close by"],
  gated_community: ["🚪", "Gated community", "Controlled entry for residents"], pet_friendly: ["🐾", "Pet-friendly", "Pets are welcome"],
  vastu_compliant: ["🧭", "Vastu compliant", "Layout follows vastu guidelines"], quiet_street: ["🤫", "Quiet street", "Low traffic surroundings"],
  green_surroundings: ["🌿", "Green surroundings", "Trees and open space nearby"], city_views: ["🏙️", "City views", "Open views from the home"],
};
function featuresHTML(p) {
  const keys = [...(p.highlights || []), ...(p.amenities || [])];
  const seen = new Set(), items = [];
  keys.forEach((k) => {
    const info = FEATURE_INFO[k] || ["✔️", k.charAt(0).toUpperCase() + k.slice(1), ""];
    if (seen.has(info[1])) return; seen.add(info[1]); items.push(info);
  });
  if (!items.length) return '<span class="np muted">Not provided</span>';
  return `<div class="features">${items.map((i) => `<div class="feature"><span class="ficon" aria-hidden="true">${i[0]}</span><div><strong>${esc(i[1])}</strong>${i[2] ? `<br><span class="small muted">${esc(i[2])}</span>` : ""}</div></div>`).join("")}</div>`;
}

// ---------- 360° virtual tour (Pannellum) ----------
let activeViewer = null;
function destroyTour() { try { if (activeViewer) activeViewer.destroy(); } catch {} activeViewer = null; }

async function mountTour(box, propertyId) {
  destroyTour();
  let rows;
  try {
    const { data, error } = await db.from("property_panoramas").select("*").eq("property_id", propertyId).order("sort_order");
    if (error) throw error; rows = data || [];
  } catch (e) { showMsg(box, "err", "Couldn't load the 360° tour: " + friendlyError(e), () => mountTour(box, propertyId)); return; }
  if (!rows.length) { box.innerHTML = '<p class="np muted">No 360° tour has been added for this property yet.</p>'; return; }
  if (typeof pannellum === "undefined") { box.innerHTML = '<p class="muted">The 360° viewer could not be loaded.</p>'; return; }
  const demo = rows.some((r) => r.is_demo);
  box.innerHTML = `<div class="tour"><div id="pano-view" class="pano-view"></div>
    <div class="tour-rooms" id="tour-rooms">${rows.map((r) => `<button type="button" class="room-btn" data-s="${r.sort_order}">${esc(r.room_name)}</button>`).join("")}</div>
    <p class="small muted">Drag or swipe to look around · scroll or pinch to zoom · tap the arrows to walk into the next room · use ⛶ for full screen.
    ${demo ? "<strong>Demonstration images:</strong> these are drawn sample rooms, not photos of this home. Sellers can replace them with real 360° photos." : "360° photos provided by the seller."}</p></div>`;
  const scenes = {};
  rows.forEach((r) => {
    scenes[String(r.sort_order)] = { title: r.room_name, type: "equirectangular", panorama: r.image_url, yaw: Number(r.initial_yaw) || 0, hfov: 100,
      hotSpots: (r.hotspots || []).map((h) => ({ pitch: Number(h.pitch) || 0, yaw: Number(h.yaw) || 0, type: "scene", text: h.label || "Go", sceneId: String(h.to) })) };
  });
  const first = String(rows[0].sort_order);
  activeViewer = pannellum.viewer("pano-view", { default: { firstScene: first, sceneFadeDuration: 700, autoLoad: true, showFullscreenCtrl: true, showZoomCtrl: true, mouseZoom: true, minHfov: 50, maxHfov: 120, compass: false }, scenes });
  const mark = (id) => $$(".room-btn", box).forEach((b) => b.classList.toggle("on", b.dataset.s === String(id)));
  mark(first);
  activeViewer.on("scenechange", mark);
  $$(".room-btn", box).forEach((b) => b.onclick = () => activeViewer.loadScene(b.dataset.s));
}

// ---------- zoom + pan helper (used by the floor plan) ----------
function makeZoomable(wrap, target) {
  let z = 1, tx = 0, ty = 0, drag = null;
  const apply = () => { target.style.transform = `translate(${tx}px,${ty}px) scale(${z})`; };
  const zoom = (f) => { z = Math.min(6, Math.max(1, z * f)); if (z === 1) { tx = 0; ty = 0; } apply(); };
  wrap.addEventListener("wheel", (e) => { e.preventDefault(); zoom(e.deltaY < 0 ? 1.15 : 1 / 1.15); }, { passive: false });
  wrap.addEventListener("pointerdown", (e) => { if (z > 1) { drag = { x: e.clientX - tx, y: e.clientY - ty }; wrap.setPointerCapture(e.pointerId); } });
  wrap.addEventListener("pointermove", (e) => { if (drag) { tx = e.clientX - drag.x; ty = e.clientY - drag.y; apply(); } });
  wrap.addEventListener("pointerup", () => (drag = null));
  return { zoomIn: () => zoom(1.4), zoomOut: () => zoom(1 / 1.4), reset: () => { z = 1; tx = 0; ty = 0; apply(); } };
}

// ---------- 2D floor plan ----------
const ROOM_FILL = { living: "#fdf3dc", dining: "#fbe9d0", kitchen: "#e3f1e6", bedroom: "#e4ebfa", bathroom: "#dff3f6", balcony: "#eef6e2", other: "#f1efe9", plot: "#eef3e6" };
function planSVG(fp) {
  const W = fp.width_ft, D = fp.depth_ft, pad = 4, fsBase = Math.max(W, D) / 38;
  let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-pad} ${-pad} ${W + pad * 2} ${D + pad * 2 + 4}" role="img" aria-label="Floor plan" class="plan-svg" font-family="system-ui,sans-serif">`;
  fp.rooms.forEach((r) => {
    s += `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" fill="${ROOM_FILL[r.type] || "#f1efe9"}" stroke="#2b2b2b" stroke-width="${fsBase * .35}"/>`;
    const fs = Math.max(fsBase * .3, Math.min(fsBase * 1.15, r.w / Math.max(r.name.length * .62, 7.2)));
    const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
    s += `<text x="${cx}" y="${cy - fs * .3}" text-anchor="middle" font-size="${fs}" font-weight="600" fill="#1d2b27">${esc(r.name)}</text>`;
    s += `<text x="${cx}" y="${cy + fs * .9}" text-anchor="middle" font-size="${fs * .78}" fill="#444">${esc(r.dim)}</text>`;
    s += `<text x="${cx}" y="${cy + fs * 1.9}" text-anchor="middle" font-size="${fs * .78}" fill="#666">~${r.area} sq ft</text>`;
    if (fp.kind === "home" && ["living", "bedroom", "kitchen", "dining"].includes(r.type)) {      // windows on outer walls
      const wl = r.w * .45, wx = r.x + (r.w - wl) / 2;
      if (r.y === 0) s += `<line x1="${wx}" y1="0" x2="${wx + wl}" y2="0" stroke="#4aa3df" stroke-width="${fsBase * .55}"/>`;
      if (Math.abs(r.y + r.h - D) < .6) s += `<line x1="${wx}" y1="${D}" x2="${wx + wl}" y2="${D}" stroke="#4aa3df" stroke-width="${fsBase * .55}"/>`;
    }
  });
  if (fp.kind === "home" && fp.entrance) {
    const ex = fp.entrance.x; s += `<line x1="${ex - 1.8}" y1="${D}" x2="${ex + 1.8}" y2="${D}" stroke="#fff" stroke-width="${fsBase * .7}"/>
      <path d="M ${ex - 1.8} ${D} A 3.6 3.6 0 0 1 ${ex + 1.8} ${D + 3.4}" fill="none" stroke="#1f6f5b" stroke-width="${fsBase * .25}"/>
      <text x="${ex}" y="${D + 3.2 + fsBase * 1.4}" text-anchor="middle" font-size="${fsBase * 1.05}" fill="#1f6f5b" font-weight="700">Entrance</text>`;
  }
  if (fp.kind === "plot") {
    const g = Math.min(W, D) * .12;
    s += `<rect x="${g}" y="${g}" width="${W - g * 2}" height="${D - g * 2}" fill="none" stroke="#999" stroke-dasharray="${fsBase} ${fsBase}" stroke-width="${fsBase * .2}"/>
      <text x="${W / 2}" y="${g * .75}" text-anchor="middle" font-size="${fsBase * .8}" fill="#777">Buildable area (typical setbacks)</text>
      <rect x="0" y="${D + 1}" width="${W}" height="2.2" fill="#8d8d8d"/><text x="${W / 2}" y="${D + 2.7}" text-anchor="middle" font-size="${fsBase * .9}" fill="#fff">ROAD</text>`;
  }
  s += `<g transform="translate(0 ${D + 4.8})"><line x1="0" y1="0" x2="10" y2="0" stroke="#333" stroke-width="${fsBase * .25}"/><text x="12" y="${fsBase * .35}" font-size="${fsBase * .8}" fill="#333">10 ft</text></g></svg>`;
  return s;
}
function mountFloorPlan(box, p) {
  const hasPlan = !!p.floor_plan, hasImg = !!p.floor_plan_url;
  if (!hasPlan && !hasImg) { box.innerHTML = '<p class="np muted">Not provided</p>'; return; }
  box.innerHTML = `<div class="plan-wrap" id="plan-wrap"><div class="plan-tools">
      <button type="button" class="btn btn-small btn-ghost" data-z="in" aria-label="Zoom in">＋</button>
      <button type="button" class="btn btn-small btn-ghost" data-z="out" aria-label="Zoom out">－</button>
      <button type="button" class="btn btn-small btn-ghost" data-z="reset">Reset</button>
      <button type="button" class="btn btn-small btn-ghost" data-z="full">⛶ Full screen</button></div>
    <div class="plan-view" id="plan-view"><div class="plan-inner" id="plan-inner">${hasPlan ? planSVG(p.floor_plan) : `<img src="${esc(p.floor_plan_url)}" alt="Floor plan" draggable="false">`}</div></div>
    <p class="small muted">${hasPlan ? "2D plan drawn from this listing's room sizes (approximate, not to scale for construction). " : ""}Scroll or use ＋ / － to zoom, drag to move when zoomed.</p></div>
    ${p.floor_plan_description ? `<div class="plan-desc"><h4>About this layout</h4>${p.floor_plan_description.split("\n\n").map((t) => `<p>${esc(t)}</p>`).join("")}</div>` : ""}`;
  const z = makeZoomable($("#plan-view", box), $("#plan-inner", box)), wrap = $("#plan-wrap", box);
  $$("[data-z]", box).forEach((b) => b.onclick = () => {
    const a = b.dataset.z;
    if (a === "in") z.zoomIn(); else if (a === "out") z.zoomOut(); else if (a === "reset") z.reset();
    else if (document.fullscreenElement) document.exitFullscreen();
    else if (wrap.requestFullscreen) wrap.requestFullscreen(); else wrap.classList.toggle("fp-full");
  });
}

// ---------- location: map + nearby ----------
const NEARBY_META = { school: ["🏫", "Schools"], college: ["🎓", "Colleges"], hospital: ["🏥", "Hospitals"], mall: ["🛍️", "Shopping"], restaurant: ["🍽️", "Restaurants"], transport: ["🚇", "Metro & transport"] };
function locationHTML(p) {
  const hasMap = p.lat != null && p.lng != null, lat = Number(p.lat), lng = Number(p.lng);
  const map = hasMap ? `<iframe class="map" title="Map of ${esc(p.locality || p.city)}" loading="lazy" referrerpolicy="no-referrer"
      src="https://www.openstreetmap.org/export/embed.html?bbox=${lng - .008}%2C${lat - .005}%2C${lng + .008}%2C${lat + .005}&layer=mapnik&marker=${lat}%2C${lng}"></iframe>
    <p class="small"><a href="https://www.google.com/maps?q=${lat},${lng}" target="_blank" rel="noopener noreferrer">Open in Google Maps ↗</a> · <a href="https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=16/${lat}/${lng}" target="_blank" rel="noopener noreferrer">OpenStreetMap ↗</a></p>`
    : '<p class="np muted">Map location not provided.</p>';
  const list = p.nearby || [];
  const groups = Object.keys(NEARBY_META).map((t) => {
    const items = list.filter((n) => n.type === t).sort((a, b) => a.km - b.km); if (!items.length) return "";
    return `<div class="nb-group"><h4>${NEARBY_META[t][0]} ${NEARBY_META[t][1]}</h4><ul>${items.map((n) => `<li><span>${esc(n.name)}</span><span class="muted">${esc(n.km)} km</span></li>`).join("")}</ul></div>`;
  }).join("");
  return `<div class="loc-grid"><div>${map}</div><div>${groups || '<p class="np muted">Nearby places not provided.</p>'}
    ${groups ? '<p class="small muted">Demonstration data: place names and distances are approximate samples.</p>' : ""}</div></div>`;
}
