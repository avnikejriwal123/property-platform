// Real nearby places from OpenStreetMap (Overpass API, free, no key). Usage: node tools/osm-nearby.mjs
// Writes tools/out/showcase/nearby.json  { <key>: [ {type,name,km,src:"osm"} ] }
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { SPOTS } from "./showcase-spots.mjs";
const out = path.join(path.dirname(fileURLToPath(import.meta.url)), "out", "showcase", "nearby.json");
const have = fs.existsSync(out) ? JSON.parse(fs.readFileSync(out, "utf8")) : {};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const hav = (a, b, c, d) => { const R = 6371, t = (x) => x * Math.PI / 180, dl = t(c - a), dg = t(d - b);
  const h = Math.sin(dl / 2) ** 2 + Math.cos(t(a)) * Math.cos(t(c)) * Math.sin(dg / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); };
const KIND = (t) => t.amenity === "hospital" ? "hospital" : t.amenity === "school" ? "school" : (t.amenity === "college" || t.amenity === "university") ? "college"
  : t.shop === "mall" ? "mall" : (t.railway === "station" || t.station === "subway" || t.railway === "subway_entrance" || t.public_transport === "station") ? "transport"
  : (t.amenity === "restaurant" || t.amenity === "cafe") ? "restaurant" : null;
const WANT = { school: 2, college: 1, hospital: 2, mall: 1, restaurant: 2, transport: 2 };
for (const [key, s] of Object.entries(SPOTS)) {
  if (have[key]) continue;
  const R = s.radius || 4000, a = `(around:${R},${s.lat},${s.lng})`;
  const q = `[out:json][timeout:40];(nwr[amenity~"^(hospital|school|college|university)$"][name]${a};nwr[shop=mall][name]${a};nwr[railway=station][name]${a};nwr[station=subway][name]${a};nwr[amenity=restaurant][name]${a};);out center tags 400;`;
  let data;
  for (const ep of ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter"]) {
    try { const r = await fetch(ep, { method: "POST", body: "data=" + encodeURIComponent(q), headers: { "content-type": "application/x-www-form-urlencoded" } }); if (r.ok) { data = await r.json(); break; } } catch {}
    await sleep(2000);
  }
  if (!data) { console.log(key, "FAILED"); continue; }
  const seen = new Set(), list = [];
  for (const e of data.elements) {
    const k = KIND(e.tags || {}); if (!k) continue;
    const la = e.lat ?? e.center?.lat, lo = e.lon ?? e.center?.lon; if (la == null) continue;
    const name = e.tags.name; if (seen.has(k + name)) continue; seen.add(k + name);
    list.push({ type: k, name, km: Math.round(hav(s.lat, s.lng, la, lo) * 10) / 10 });
  }
  const pick = [];
  for (const [k, n] of Object.entries(WANT)) pick.push(...list.filter((x) => x.type === k).sort((x, y) => x.km - y.km).slice(0, n));
  have[key] = pick.map((x) => ({ ...x, src: "osm" }));
  console.log(key, pick.length, pick.map((x) => `${x.type}:${x.name}(${x.km})`).join(" | "));
  fs.writeFileSync(out, JSON.stringify(have, null, 1));
  await sleep(3000);
}
