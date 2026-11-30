// Picks 6 matching Pixabay photos for ONE listing and builds a contact sheet to review.
//   node tools/pixabay-pick.mjs <profile>        e.g. node tools/pixabay-pick.mjs indiranagar2bhk
// Reads PIXABAY_API_KEY from .env (never printed, never in website code).
// Output: tools/out/<profile>/  (git-ignored): picks.json, contact-sheet.html, and the 6 chosen photos.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PROFILES } from "./profiles.mjs";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const key = ((fs.readFileSync(path.join(root, ".env"), "utf8").match(/^PIXABAY_API_KEY=(.+)$/m) || [])[1] || "").trim();
if (!key) throw new Error("Put PIXABAY_API_KEY=... in .env first.");
const name = process.argv[2], prof = PROFILES[name];
if (!prof) throw new Error("Unknown profile. Choose one of: " + Object.keys(PROFILES).join(", "));

// skip any photo whose tags mention a person or an animal
const BAD = /\b(man|men|woman|women|girl|boy|child|children|kid|kids|baby|people|person|family|couple|portrait|face|human|model|lady|guy|dog|dogs|cat|cats|animal|animals|pet|pets|bird|birds|horse|horses|cow|cows|monkey|puppy|kitten|fish|insect|butterfly)\b/i;
const outDir = path.join(root, "tools", "out", name);
fs.mkdirSync(outDir, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function search(q) {
  const cache = path.join(outDir, "q-" + q.replace(/\W+/g, "_") + ".json");
  if (fs.existsSync(cache)) return JSON.parse(fs.readFileSync(cache, "utf8"));
  const url = `https://pixabay.com/api/?key=${key}&q=${encodeURIComponent(q)}&image_type=photo&orientation=horizontal&min_width=1600&per_page=40&safesearch=true`;
  const r = await fetch(url);
  if (!r.ok) throw new Error("Pixabay " + r.status);
  const hits = (await r.json()).hits;
  fs.writeFileSync(cache, JSON.stringify(hits));
  await sleep(700);                                   // be gentle: well under the rate limit
  return hits;
}

const slots = {};
for (const [slot, q] of Object.entries(prof.slots)) {
  const hits = await search(q);
  slots[slot] = hits.filter((h) => !BAD.test(h.tags) && !h.isAiGenerated && !h.isLowQuality
    && prof.avoid.every((w) => !new RegExp("\\b" + w + "\\b", "i").test(h.tags))
    && h.imageWidth / h.imageHeight >= 1.3)
    .map((h) => ({ ...h, style: prof.style.filter((w) => new RegExp("\\b" + w + "\\b", "i").test(h.tags)).length }));
}

// "one home": prefer the photographer who covers the most rooms, with matching style tags
const byUser = {};
const BULK = new Set(["Pexels", "Unsplash", "StockSnap", "Pixabay"]);   // bulk-upload accounts: many different photographers, so they say nothing about "same photographer"
for (const [slot, hits] of Object.entries(slots)) for (const h of hits) (byUser[h.user] ||= new Set()).add(slot);
const rank = (h) => (BULK.has(h.user) ? 0 : byUser[h.user].size * 100) + h.style * 20 + Math.log10(1 + h.likes + h.downloads);
const picks = {}, alts = {}, used = new Set();
for (const [slot, hits] of Object.entries(slots)) {
  const sorted = [...hits].filter((h) => !used.has(h.id)).sort((a, b) => rank(b) - rank(a));   // never the same photo twice
  const forced = (prof.pick || {})[slot] && sorted.find((h) => h.id === prof.pick[slot]);   // a photo you chose by hand
  const first = forced || sorted[0];
  picks[slot] = first; alts[slot] = sorted.filter((h) => h !== first).slice(0, 4);
  if (first) used.add(first.id);
}

// download ONLY the 6 chosen photos (about 1280 px wide, the largest size Pixabay's free API allows)
for (const [slot, h] of Object.entries(picks)) {
  if (!h) continue;
  const file = path.join(outDir, slot + ".jpg");
  if (!fs.existsSync(file)) { fs.writeFileSync(file, Buffer.from(await (await fetch(h.largeImageURL)).arrayBuffer())); await sleep(500); }
}
fs.writeFileSync(path.join(outDir, "picks.json"), JSON.stringify(Object.fromEntries(Object.entries(picks).map(([s, h]) => [s, h && { id: h.id, user: h.user, page: h.pageURL, url: h.largeImageURL, w: h.imageWidth, h: h.imageHeight, tags: h.tags }])), null, 1));

const card = (slot, h, chosen) => h ? `<figure class="${chosen ? "pick" : ""}"><img src="${chosen ? slot + ".jpg" : h.webformatURL}" loading="lazy" referrerpolicy="no-referrer"><figcaption><b>${slot}</b> #${h.id} · ${h.user}<br><small>${h.tags.split(", ").slice(0, 6).join(", ")}</small></figcaption></figure>` : `<p>No match for ${slot}</p>`;
fs.writeFileSync(path.join(outDir, "contact-sheet.html"), `<!doctype html><meta charset="utf-8"><title>${prof.title}</title>
<style>body{font:14px system-ui;margin:20px;background:#f5f5f5}h1{margin:0 0 4px}.row{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:10px;margin:10px 0}
figure{margin:0;background:#fff;border:2px solid #ddd;border-radius:8px;overflow:hidden}figure.pick{border-color:#1a8a4a;grid-column:span 2}
img{width:100%;display:block}figcaption{padding:6px 8px}small{color:#666}.note{color:#555;margin-bottom:10px}</style>
<h1>${prof.title}</h1><p class="note">${prof.note}. Green = chosen (6). Grey = alternates. Tell me the slot + # of any photo to swap, or to reject.</p>
${Object.keys(slots).map((s) => `<h3>${s}</h3><div class="row">${card(s, picks[s], true)}${alts[s].map((h) => card(s, h, false)).join("")}</div>`).join("")}
<p class="note">Images from Pixabay (pixabay.com).</p>`);
console.log("photographers used:", [...new Set(Object.values(picks).filter(Boolean).map((h) => h.user))].join(", "));
console.log("done ->", path.join("tools", "out", name, "contact-sheet.html"));
