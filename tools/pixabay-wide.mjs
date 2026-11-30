// Finds extra-wide / 360 interior candidates on Pixabay and writes a review sheet.
//   node tools/pixabay-wide.mjs indiranagar2bhk
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PROFILES } from "./profiles.mjs";
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const key = ((fs.readFileSync(path.join(root, ".env"), "utf8").match(/^PIXABAY_API_KEY=(.+)$/m) || [])[1] || "").trim();
const name = process.argv[2], prof = PROFILES[name];
const outDir = path.join(root, "tools", "out", name); fs.mkdirSync(outDir, { recursive: true });
const BAD = /\b(man|men|woman|women|girl|boy|child|children|kid|baby|people|person|family|couple|portrait|face|human|dog|cat|animal|pet|bird|horse)\b/i;
const INTERIOR = /\b(interior|room|living|kitchen|bedroom|bathroom|apartment|home|house|flat|villa|furniture|sofa|bed)\b/i;
const seen = new Map();
for (const q of prof.wideQueries) {
  const r = await fetch(`https://pixabay.com/api/?key=${key}&q=${encodeURIComponent(q)}&image_type=photo&min_width=1600&per_page=50&safesearch=true`);
  for (const h of (await r.json()).hits) {
    const ratio = h.imageWidth / h.imageHeight;
    if (ratio < 1.9 || BAD.test(h.tags) || !INTERIOR.test(h.tags) || h.isAiGenerated || h.isLowQuality) continue;
    seen.set(h.id, { id: h.id, user: h.user, w: h.imageWidth, h: h.imageHeight, ratio: +ratio.toFixed(2), full360: Math.abs(ratio - 2) < 0.01, tags: h.tags, page: h.pageURL, thumb: h.webformatURL, url: h.largeImageURL });
  }
  await new Promise((r) => setTimeout(r, 800));
}
const list = [...seen.values()].sort((a, b) => b.full360 - a.full360 || b.ratio - a.ratio);
fs.writeFileSync(path.join(outDir, "wide.json"), JSON.stringify(list, null, 1));
fs.writeFileSync(path.join(outDir, "wide-sheet.html"), `<!doctype html><meta charset="utf-8"><title>Wide candidates</title>
<style>body{font:14px system-ui;margin:20px;background:#f5f5f5}.g{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:10px}figure{margin:0;background:#fff;border:2px solid #ddd;border-radius:8px;overflow:hidden}figure.f{border-color:#1a8a4a}img{width:100%;display:block}figcaption{padding:6px 8px}small{color:#666}</style>
<h1>Wide / 360 candidates (${list.length})</h1><p>Green border = exactly 2:1 (could be a full 360 scene).</p><div class="g">${list.map((h) => `<figure class="${h.full360 ? "f" : ""}"><img src="${h.thumb}" referrerpolicy="no-referrer"><figcaption><b>#${h.id}</b> ${h.w}x${h.h} (${h.ratio}:1)${h.full360 ? " · 2:1" : ""} · ${h.user}<br><small>${h.tags.split(", ").slice(0, 7).join(", ")}</small></figcaption></figure>`).join("")}</div>`);
console.log(list.length, "candidates;", list.filter((h) => h.full360).length, "exactly 2:1");
list.slice(0, 20).forEach((h) => console.log(h.id, h.w + "x" + h.h, h.user, h.tags.slice(0, 55)));
