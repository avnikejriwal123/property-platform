// Builds (1) the staged, resized photos to upload and (2) the SQL migration for the 8 showcase listings.
//   node tools/build-showcase.mjs <stage_dir> <migration_file>
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { LISTINGS, PLACES, SPOTS, SB, ID } from "./showcase-data.mjs";

const here = path.dirname(fileURLToPath(import.meta.url)), root = path.join(here, "..");
const [stage, migFile] = process.argv.slice(2);
const q = (s) => "'" + String(s).replace(/'/g, "''") + "'";
const jb = (o) => q(JSON.stringify(o)) + "::jsonb";
const arr = (a) => "array[" + a.map(q).join(",") + "]::text[]";
const num = (v) => (v == null ? "null" : String(v));

const hav = (a, b, c, d) => { const R = 6371, t = (x) => x * Math.PI / 180, dl = t(c - a), dg = t(d - b);
  const h = Math.sin(dl / 2) ** 2 + Math.cos(t(a)) * Math.cos(t(c)) * Math.sin(dg / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); };
const nearby = (spot) => PLACES[spot].map(([type, name, la, lo]) => ({ type, name, km: Math.round(hav(SPOTS[spot].lat, SPOTS[spot].lng, la, lo) * 10) / 10, real: true }))
  .sort((x, y) => x.km - y.km);

function floorPlan(L) {
  const rooms = []; let y = 0, W = 0;
  for (const [h, row] of L.plan.rows) { let x = 0; for (const [name, type, w] of row) { rooms.push({ name, type, x, y, w, h, w_ft: w, d_ft: h, area: w * h, dim: `${w}' × ${h}'` }); x += w; } W = Math.max(W, x); y += h; }
  return { kind: "home", width_ft: W, depth_ft: y, entrance: { side: "bottom", x: L.plan.entrance }, rooms };
}
function planText(L, fp) {
  const named = fp.rooms.filter((r) => r.type !== "other" || /Utility|Pool|Work/.test(r.name));
  return [`1. Overall layout: ${L.plan.layout}`, `2. Rooms: ${fp.rooms.map((r) => r.name).join(", ")}.`,
    `3. Dimensions: ${fp.rooms.map((r) => `${r.name} ${r.dim} (~${r.area} sq ft)`).join("; ")}.`,
    `4. Connections: ${L.plan.flow}`, `5. Notes: ${L.plan.extra}`].join("\n\n");
}

// --- photo credits for Pixabay images (read from the picker's cached searches)
const px = {};
for (const d of ["hsrstudio", "chhatarpurfarm"]) for (const f of fs.readdirSync(path.join(here, "out", d)).filter((f) => /^q-.*\.json$/.test(f))) for (const h of JSON.parse(fs.readFileSync(path.join(here, "out", d, f), "utf8"))) px[h.id] = h.user;

const sh = (cmd, args) => execFileSync(cmd, args, { stdio: "ignore" });
function stagePhoto(L, srcName, outName, pxId) {
  let src;
  if (L.pixabay) src = path.join(here, "out", L.img_dir, pxId && ["2094663", "1845884"].includes(pxId) ? `alt-${pxId}.jpg` : `${srcName}.jpg`);
  else { const dir = path.join(root, "images", { "art-deco-mumbai": "art deco mumbai", "delhi-bungalow": "delhi bungalow", "jayanagar-house": "jayanagar house", "whitefield-villa": "whitefield villa", "worli-mumbai": "worli mumbai " }[L.img_dir]);
    const want = srcName.replace(/-/g, "[ _-]?"), re = new RegExp("^" + (srcName === "swiming-pool" ? "swiming pool" : want), "i"); src = path.join(dir, fs.readdirSync(dir).find((f) => re.test(f))); }
  const outDir = path.join(stage, L.storage, L.n); fs.mkdirSync(outDir, { recursive: true });
  const out = path.join(outDir, outName + ".jpg");
  const dim = execFileSync("sips", ["-g", "pixelWidth", "-g", "pixelHeight", src]).toString().match(/\d+/g).map(Number);
  const args = ["-s", "format", "jpeg", "-s", "formatOptions", "85"]; if (Math.max(dim[0], dim[1]) > 1600) args.push("-Z", "1600");
  sh("sips", [...args, src, "--out", out]);
  return out;
}

let sql = `-- 8 showcase listings (7 new + Indiranagar already live): photos, features, real nearby places, floor plans and virtual tours.
-- Photos in the property-images bucket: showcase/<n>/ (supplied by the project owner) and demo/<n>/ (Pixabay).
-- Also hides the other sample listings (status 'draft', reversible: set status back to 'published' where is_demo).
begin;
`;
for (const L of LISTINGS) {
  const base = (name) => `${SB}/${L.storage}/${L.n}/${name}.jpg`;
  const fp = floorPlan(L), pid = ID(L.n), sp = SPOTS[L.spot];
  const photos = L.photos.map(([src, out, caption, pxId]) => { stagePhoto(L, src, out, pxId); return { out, src, caption, pxId }; });
  const cover = photos.find((p) => p.src === L.cover) || photos[0];
  const ordered = [cover, ...photos.filter((p) => p !== cover)];
  sql += `\ndelete from public.properties where id = ${q(pid)};\n`;
  sql += `insert into public.properties (id, owner_id, title, description, property_type, listing_type, price, bedrooms, bathrooms, area_sqft, city, locality, address, amenities, status, cover_image_url, furnishing, floor_number, total_floors, parking_spots, property_age_years, available_from, security_deposit, maintenance_monthly, category, carpet_area_sqft, lat, lng, highlights, nearby, floor_plan, floor_plan_description, verification_status, view_count, is_demo) values (
  ${q(pid)}, ${q(L.owner)}, ${q(L.title)}, ${q(L.description)}, ${q(L.property_type)}, ${q(L.listing_type)}, ${L.price}, ${L.bedrooms}, ${L.bathrooms}, ${L.area_sqft}, ${q(L.city)}, ${q(L.locality)}, ${q(L.address)}, ${arr(L.amenities)}, 'published', ${q(base(cover.out))}, ${q(L.furnishing)}, ${num(L.floor_number)}, ${num(L.total_floors)}, ${num(L.parking_spots)}, ${num(L.property_age_years)}, ${q(L.available_from)}, ${num(L.security_deposit)}, ${num(L.maintenance_monthly)}, ${q(L.category)}, ${L.carpet_area_sqft}, ${sp.lat}, ${sp.lng}, ${arr(L.highlights)}, ${jb(nearby(L.spot))}, ${jb(fp)}, ${q(planText(L, fp))}, 'verified', ${L.view_count}, true);\n`;
  sql += `insert into public.property_images (property_id, image_url, caption, sort_order) values\n` + ordered.map((p, i) =>
    `  (${q(pid)}, ${q(base(p.out))}, ${q(p.pxId ? `${p.caption} · Photo: ${px[p.pxId] || "Pixabay"} / Pixabay` : p.caption)}, ${i + 1})`).join(",\n") + ";\n";
  if (L.tour.length >= 2) {
    const ids = L.tour.map(() => crypto.randomUUID());
    sql += `insert into public.tour_scenes (id, property_id, room_name, image_url, is_full_360, sort_order, initial_yaw, hotspots) values\n` + L.tour.map(([f, label], i) => {
      const hs = []; if (i > 0) hs.push({ target_scene_id: ids[i - 1], yaw: -28, pitch: -2, label: L.tour[i - 1][1] }); if (i < L.tour.length - 1) hs.push({ target_scene_id: ids[i + 1], yaw: 28, pitch: -2, label: L.tour[i + 1][1] });
      return `  (${q(ids[i])}, ${q(pid)}, ${q(label)}, ${q(base(f))}, false, ${i + 1}, 0, ${jb(hs)})`; }).join(",\n") + ";\n";
  }
}
sql += `\n-- Indiranagar (already live): replace the placeholder 'nearby' list with real landmarks\nupdate public.properties set nearby = ${jb(nearby("indiranagar"))} where id = ${q(ID("009"))};\n`;
sql += `\n-- keep ONLY the 8 showcase listings visible (the other sample listings become drafts; reversible)\nupdate public.properties set status = 'draft' where is_demo = true and id not in (${[...LISTINGS.map((L) => ID(L.n)), ID("009")].map(q).join(", ")});\ncommit;\n`;
fs.writeFileSync(migFile, sql);
console.log("wrote", migFile, sql.length, "bytes");
