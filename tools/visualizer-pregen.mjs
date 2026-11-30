// Pre-makes demo renders: for each of the 8 showcase homes the living room in Premium, Minimal and Traditional Indian
// (+ Premium with Sage Green walls on SALE homes). Uses the PREGEN_KEY secret (never stored in this repo).
//   PREGEN_KEY=... node tools/visualizer-pregen.mjs                  make everything that is missing
//   PREGEN_KEY=... node tools/visualizer-pregen.mjs --redo 201:living:premium:sage_green   remake one (property-id suffix : room : style : colour|none)
import fs from "node:fs";
const cfg = fs.readFileSync(new URL("../byop-app/js/config.js", import.meta.url), "utf8");
const pick = (n) => (cfg.match(new RegExp(`${n}:\\s*"([^"]+)"`)) || [])[1];
const URL_ = pick("SUPABASE_URL"), KEY = pick("SUPABASE_KEY"), PRE = process.env.PREGEN_KEY;
if (!PRE) throw new Error("Set PREGEN_KEY in your shell first.");
const H = { apikey: KEY, Authorization: `Bearer ${KEY}` };
const props = await (await fetch(`${URL_}/rest/v1/properties_feed?select=id,title,listing_type,featured_rank&featured_rank=not.is.null&order=featured_rank`, { headers: H })).json();

const jobs = [];
const redo = process.argv.includes("--redo") ? process.argv[process.argv.indexOf("--redo") + 1] : null;
for (const p of props) {
  const sale = p.listing_type !== "rent";
  for (const st of ["premium", "minimal", "boho", "traditional_indian", "scandinavian", "modern_luxury"]) jobs.push({ p, room: "living", style: st, colour: null });
  if (sale) for (const c of ["warm_white", "sage_green", "terracotta", "powder_blue", "dusty_pink", "charcoal"]) jobs.push({ p, room: "living", style: "premium", colour: c });
}
const FORCE = process.argv.includes("--force-all");   // remake even if one exists (after a prompt change)
const todo = redo ? jobs.filter((j) => `${j.p.id.slice(-3)}:${j.room}:${j.style}:${j.colour || "none"}` === redo) : jobs;
const out = [];
for (const j of todo) {
  const body = { property_id: j.p.id, room: j.room, style: j.style, wall_colour: j.colour, force: !!redo || FORCE };
  let res = null;
  for (let attempt = 0; attempt < 2 && !(res && res.image_url); attempt++) {
    try { res = await (await fetch(`${URL_}/functions/v1/visualize-room`, { method: "POST", headers: { ...H, "content-type": "application/json", "x-pregen-key": PRE }, body: JSON.stringify(body), signal: AbortSignal.timeout(130000) })).json(); }
    catch (e) { res = { error: String(e) }; }
  }
  const key = `${j.p.id.slice(-3)}:${j.room}:${j.style}:${j.colour || "none"}`;
  console.log(res.image_url ? (res.cached ? "cached " : "made   ") : "FAILED ", key, res.error || "");
  out.push({ key, title: j.p.title, mode: j.p.listing_type === "rent" ? "rent" : "sale", url: res.image_url || null, error: res.error || null });
}
fs.writeFileSync(new URL("./out/pregen-result.json", import.meta.url), JSON.stringify(out, null, 1));
