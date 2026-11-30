// Makes small (max 480 px) copies of each showcase room photo: the AI model only accepts input images under 512x512.
//   node tools/visualizer-prep.mjs <stage_dir>        then upload the stage dir to the style-renders bucket (see README note in the script)
//   npx supabase storage cp --experimental --remote --yes -r <stage_dir>/_src ss:///style-renders/
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const stage = process.argv[2];
const cfg = fs.readFileSync(new URL("../byop-app/js/config.js", import.meta.url), "utf8");
const pick = (n) => (cfg.match(new RegExp(`${n}:\\s*"([^"]+)"`)) || [])[1];
const URL_ = pick("SUPABASE_URL"), KEY = pick("SUPABASE_KEY");
const headers = { apikey: KEY, Authorization: `Bearer ${KEY}` };
const ROOM = (url) => { const f = url.split("/").pop().toLowerCase(); return /^living/.test(f) ? "living" : /^bedroom/.test(f) ? "bedroom" : /^kitchen/.test(f) ? "kitchen" : null; };

const props = await (await fetch(`${URL_}/rest/v1/properties_feed?select=id,title,listing_type,featured_rank&featured_rank=not.is.null&order=featured_rank`, { headers })).json();
fs.mkdirSync(path.join(stage, "_src"), { recursive: true });
const manifest = [];
for (const p of props) {
  const imgs = await (await fetch(`${URL_}/rest/v1/property_images?select=image_url,sort_order&property_id=eq.${p.id}&order=sort_order`, { headers })).json();
  const seen = new Set();
  for (const im of imgs) {
    const room = ROOM(im.image_url);
    if (!room || seen.has(room)) continue;
    seen.add(room);
    const dir = path.join(stage, "_src", p.id); fs.mkdirSync(dir, { recursive: true });
    const raw = path.join(stage, `raw-${p.id}-${room}`);
    fs.writeFileSync(raw, Buffer.from(await (await fetch(im.image_url)).arrayBuffer()));
    const out = path.join(dir, `${room}.jpg`);
    execFileSync("sips", ["-s", "format", "jpeg", "-s", "formatOptions", "90", "-Z", "480", raw, "--out", out], { stdio: "ignore" });
    fs.unlinkSync(raw);
    manifest.push({ id: p.id, title: p.title, mode: p.listing_type === "rent" ? "rent" : "sale", room, source: im.image_url });
  }
}
fs.writeFileSync(path.join(stage, "manifest.json"), JSON.stringify(manifest, null, 1));
console.log(`${manifest.length} room photos prepared for ${props.length} listings`);
