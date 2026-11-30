"use client";
// "Explore" pieces of a listing: 360° tour, 2D floor plan, feature icons, map + nearby places.
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { esc, friendlyError } from "@/lib/format";
import { Msg } from "./ui";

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
  sea_view: ["🌊", "Sea views", "Open views of the Arabian Sea"], high_ceilings: ["⬆️", "High ceilings", "Tall rooms that feel airy"],
  heritage_building: ["🏛️", "Art-deco heritage building", "1930s building with original detailing"], private_pool: ["🏊", "Private pool", "A pool just for this home"],
  private_terrace: ["🌇", "Private roof terrace", "Rooftop terrace with a lawn and seating"], traditional_design: ["🏡", "Traditional design", "Tiled roof, pillared veranda and carved wood"],
  oonjal: ["🪑", "Traditional oonjal", "Wooden swing in the living room"], home_office: ["💻", "Work-from-home nook", "Desk space set up for remote work"],
  farm_land: ["🌾", "1 acre of private land", "Open lawns and gardens around the house"],
};
export const featureName = (k) => (FEATURE_INFO[k] || [0, k])[1];

export function Features({ p }) {
  const seen = new Set(), items = [];
  [...(p.highlights || []), ...(p.amenities || [])].forEach((k) => {
    const info = FEATURE_INFO[k] || ["✔️", k.charAt(0).toUpperCase() + k.slice(1), ""];
    if (seen.has(info[1])) return; seen.add(info[1]); items.push(info);
  });
  if (!items.length) return <span className="np muted">Not provided</span>;
  return (
    <div className="features">
      {items.map((i) => (
        <div className="feature" key={i[1]}><span className="ficon" aria-hidden="true">{i[0]}</span>
          <div><strong>{i[1]}</strong>{i[2] && <><br /><span className="small muted">{i[2]}</span></>}</div></div>
      ))}
    </div>
  );
}

// ---------- 360° virtual tour (Pannellum) ----------
// Panorama paths like "panos/living_0.png" live in /public/panos.
const panoUrl = (u) => (/^https?:\/\//i.test(u) ? u : "/" + String(u).replace(/^\/+/, ""));

export function Tour({ propertyId }) {
  const [rows, setRows] = useState(null), [err, setErr] = useState(null), [current, setCurrent] = useState(null), [noViewer, setNoViewer] = useState(false);
  const viewRef = useRef(null), viewer = useRef(null);

  const load = () => { setErr(null); api("GET", `/properties/${propertyId}/panoramas`).then(setRows).catch((e) => setErr(friendlyError(e))); };
  useEffect(load, [propertyId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!rows || !rows.length) return;
    let tries = 0, stop = false;
    const start = () => {
      if (stop) return;
      if (!window.pannellum) { if (++tries < 50) return setTimeout(start, 100); setNoViewer(true); return; }   // wait for the script
      const scenes = {};
      rows.forEach((r) => {
        scenes[String(r.sort_order)] = { title: r.room_name, type: "equirectangular", panorama: panoUrl(r.image_url), yaw: Number(r.initial_yaw) || 0, hfov: 100,
          hotSpots: (r.hotspots || []).map((h) => ({ pitch: Number(h.pitch) || 0, yaw: Number(h.yaw) || 0, type: "scene", text: h.label || "Go", sceneId: String(h.to) })) };
      });
      const first = String(rows[0].sort_order);
      viewer.current = window.pannellum.viewer(viewRef.current, { default: { firstScene: first, sceneFadeDuration: 700, autoLoad: true, showFullscreenCtrl: true, showZoomCtrl: true, mouseZoom: true, minHfov: 50, maxHfov: 120, compass: false }, scenes });
      setCurrent(first);
      viewer.current.on("scenechange", (id) => setCurrent(String(id)));
    };
    start();
    return () => { stop = true; try { viewer.current && viewer.current.destroy(); } catch {} viewer.current = null; };
  }, [rows]);

  if (err) return <Msg kind="err" text={"Couldn't load the 360° tour: " + err} onRetry={load} />;
  if (!rows) return <div className="spinner">Loading tour…</div>;
  if (!rows.length) return <p className="np muted">No 360° tour has been added for this property yet.</p>;
  if (noViewer) return <p className="muted">The 360° viewer could not be loaded.</p>;
  const demo = rows.some((r) => r.is_demo);
  return (
    <div className="tour">
      <div ref={viewRef} className="pano-view" />
      <div className="tour-rooms">
        {rows.map((r) => (
          <button type="button" key={r.sort_order} className={"room-btn" + (current === String(r.sort_order) ? " on" : "")}
            onClick={() => viewer.current && viewer.current.loadScene(String(r.sort_order))}>{r.room_name}</button>
        ))}
      </div>
      <p className="small muted">Drag or swipe to look around · scroll or pinch to zoom · tap the arrows to walk into the next room · use ⛶ for full screen.{" "}
        {demo ? <><strong>Demonstration images:</strong> these are drawn sample rooms, not photos of this home. Sellers can replace them with real 360° photos.</> : "360° photos provided by the seller."}</p>
    </div>
  );
}

// ---------- 2D floor plan ----------
const ROOM_FILL = { living: "#fdf3dc", dining: "#fbe9d0", kitchen: "#e3f1e6", bedroom: "#e4ebfa", bathroom: "#dff3f6", balcony: "#eef6e2", other: "#f1efe9", plot: "#eef3e6" };
// Builds the SVG as text (every label is escaped with esc()).
function planSVG(fp) {
  const W = fp.width_ft, D = fp.depth_ft, pad = 4, fsBase = Math.max(W, D) / 38;
  let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-pad} ${-pad} ${W + pad * 2} ${D + pad * 2 + 4}" role="img" aria-label="Floor plan" class="plan-svg" font-family="system-ui,sans-serif">`;
  fp.rooms.forEach((r) => {
    s += `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" fill="${ROOM_FILL[r.type] || "#f1efe9"}" stroke="#2b2b2b" stroke-width="${fsBase * .35}"/>`;
    const fs = Math.max(fsBase * .3, Math.min(fsBase * 1.15, r.w / Math.max(r.name.length * .62, 7.2)));
    const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
    s += `<text x="${cx}" y="${cy - fs * .3}" text-anchor="middle" font-size="${fs}" font-weight="600" fill="#1d2b27">${esc(r.name)}</text>`;
    s += `<text x="${cx}" y="${cy + fs * .9}" text-anchor="middle" font-size="${fs * .78}" fill="#444">${esc(r.dim)}</text>`;
    s += `<text x="${cx}" y="${cy + fs * 1.9}" text-anchor="middle" font-size="${fs * .78}" fill="#666">~${esc(r.area)} sq ft</text>`;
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

export function FloorPlan({ p }) {
  const [z, setZ] = useState({ s: 1, x: 0, y: 0 });
  const wrapRef = useRef(null), viewRef = useRef(null), drag = useRef(null);
  const zoom = (f) => setZ((c) => { const s = Math.min(6, Math.max(1, c.s * f)); return s === 1 ? { s: 1, x: 0, y: 0 } : { ...c, s }; });
  useEffect(() => {                         // mouse-wheel zoom (needs passive: false)
    const el = viewRef.current; if (!el) return;
    const onWheel = (e) => { e.preventDefault(); zoom(e.deltaY < 0 ? 1.15 : 1 / 1.15); };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);
  const hasPlan = !!p.floor_plan, hasImg = !!p.floor_plan_url;
  if (!hasPlan && !hasImg) return <p className="np muted">Not provided</p>;
  function full() {
    const w = wrapRef.current;
    if (document.fullscreenElement) document.exitFullscreen();
    else if (w.requestFullscreen) w.requestFullscreen(); else w.classList.toggle("fp-full");
  }
  return (
    <>
      <div className="plan-wrap" ref={wrapRef}>
        <div className="plan-tools">
          <button type="button" className="btn btn-small btn-ghost" aria-label="Zoom in" onClick={() => zoom(1.4)}>＋</button>
          <button type="button" className="btn btn-small btn-ghost" aria-label="Zoom out" onClick={() => zoom(1 / 1.4)}>－</button>
          <button type="button" className="btn btn-small btn-ghost" onClick={() => setZ({ s: 1, x: 0, y: 0 })}>Reset</button>
          <button type="button" className="btn btn-small btn-ghost" onClick={full}>⛶ Full screen</button>
        </div>
        <div className="plan-view" ref={viewRef}
          onPointerDown={(e) => { if (z.s > 1) { drag.current = { x: e.clientX - z.x, y: e.clientY - z.y }; e.currentTarget.setPointerCapture(e.pointerId); } }}
          onPointerMove={(e) => { if (drag.current) { const d = drag.current; setZ((c) => ({ ...c, x: e.clientX - d.x, y: e.clientY - d.y })); } }}
          onPointerUp={() => (drag.current = null)}>
          <div className="plan-inner" style={{ transform: `translate(${z.x}px,${z.y}px) scale(${z.s})` }}>
            {hasPlan
              ? <div dangerouslySetInnerHTML={{ __html: planSVG(p.floor_plan) }} />
              // eslint-disable-next-line @next/next/no-img-element
              : <img src={p.floor_plan_url} alt="Floor plan" draggable="false" />}
          </div>
        </div>
        <p className="small muted">{hasPlan && "2D plan drawn from this listing's room sizes (approximate, not to scale for construction). "}Scroll or use ＋ / － to zoom, drag to move when zoomed.</p>
      </div>
      {p.floor_plan_description && (
        <div className="plan-desc"><h4>About this layout</h4>{p.floor_plan_description.split("\n\n").map((t, i) => <p key={i}>{t}</p>)}</div>
      )}
    </>
  );
}

// ---------- location: map + nearby ----------
const NEARBY_META = { school: ["🏫", "Schools"], college: ["🎓", "Colleges"], hospital: ["🏥", "Hospitals"], mall: ["🛍️", "Shopping"], restaurant: ["🍽️", "Restaurants"], transport: ["🚇", "Metro & transport"] };
export function LocationBlock({ p }) {
  const hasMap = p.lat != null && p.lng != null, lat = Number(p.lat), lng = Number(p.lng);
  const list = p.nearby || [];
  const groups = Object.keys(NEARBY_META).map((t) => ({ t, items: list.filter((n) => n.type === t).sort((a, b) => a.km - b.km) })).filter((g) => g.items.length);
  return (
    <div className="loc-grid">
      <div>
        {hasMap ? <>
          <iframe className="map" title={`Map of ${p.locality || p.city}`} loading="lazy" referrerPolicy="no-referrer"
            src={`https://www.openstreetmap.org/export/embed.html?bbox=${lng - .008}%2C${lat - .005}%2C${lng + .008}%2C${lat + .005}&layer=mapnik&marker=${lat}%2C${lng}`} />
          <p className="small"><a href={`https://www.google.com/maps?q=${lat},${lng}`} target="_blank" rel="noopener noreferrer">Open in Google Maps ↗</a> · <a href={`https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=16/${lat}/${lng}`} target="_blank" rel="noopener noreferrer">OpenStreetMap ↗</a></p>
        </> : <p className="np muted">Map location not provided.</p>}
      </div>
      <div>
        {groups.length ? groups.map((g) => (
          <div className="nb-group" key={g.t}><h4>{NEARBY_META[g.t][0]} {NEARBY_META[g.t][1]}</h4>
            <ul>{g.items.map((n, i) => <li key={i}><span>{n.name}</span><span className="muted">{n.km} km</span></li>)}</ul></div>
        )) : <p className="np muted">Nearby places not provided.</p>}
        {groups.length > 0 && (list.some((n) => n.real)
          ? <p className="small muted">Place names are real landmarks. Distances are approximate straight-line distances from the locality centre, not road distances.</p>
          : <p className="small muted">Demonstration data: place names and distances are approximate samples.</p>)}
      </div>
    </div>
  );
}
