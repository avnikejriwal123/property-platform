// Makes tiny blurred placeholders (about 20 px wide, ~300 bytes each) for every photo shown on a listing card.
//   node tools/lqip-build.mjs   ->  nestly-web/lib/lqip.json  { "<photo url>": "data:image/jpeg;base64,..." }
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
const cfg = fs.readFileSync(new URL("../byop-app/js/config.js", import.meta.url), "utf8");
const pick = (n) => (cfg.match(new RegExp(`${n}:\\s*"([^"]+)"`)) || [])[1];
const U = pick("SUPABASE_URL"), H = { apikey: pick("SUPABASE_KEY"), Authorization: "Bearer " + pick("SUPABASE_KEY") };
const props = await (await fetch(`${U}/rest/v1/properties_feed?select=id,cover_image_url`, { headers: H })).json();
const imgs = await (await fetch(`${U}/rest/v1/property_images?select=property_id,image_url,sort_order&order=sort_order&property_id=in.(${props.map((p) => p.id).join(",")})`, { headers: H })).json();
const urls = new Set(props.map((p) => p.cover_image_url).filter(Boolean));
const per = {}; imgs.forEach((i) => { per[i.property_id] = (per[i.property_id] || 0) + 1; if (per[i.property_id] <= 4) urls.add(i.image_url); });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "lqip-")), out = {};
for (const u of urls) {
  const f = path.join(tmp, "a"), g = path.join(tmp, "b.jpg");
  fs.writeFileSync(f, Buffer.from(await (await fetch(u)).arrayBuffer()));
  try { execFileSync("sips", ["-s", "format", "jpeg", "-s", "formatOptions", "30", "-Z", "14", f, "--out", g], { stdio: "ignore" }); out[u] = "data:image/jpeg;base64," + fs.readFileSync(g).toString("base64"); } catch {}
}
fs.writeFileSync(new URL("../nestly-web/lib/lqip.json", import.meta.url), JSON.stringify(out));
console.log(Object.keys(out).length, "placeholders,", Math.round(fs.statSync(new URL("../nestly-web/lib/lqip.json", import.meta.url)).size / 1024) + " KB");
