// Pre-renders the intro's vector art (courtyard, arches, sunlight, wall, doors, toran) to compressed WebP at 1x and 2x,
// so the browser animates flat bitmaps instead of re-drawing detailed SVG every frame.
//   node tools/intro-layers.mjs     -> nestly-web/public/intro/<layer>-1x.webp / -2x.webp
// (needs tools/perf: npm i; uses Playwright's Chromium to rasterise)
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { chromium } from "./perf/node_modules/playwright/index.mjs";

const out = fileURLToPath(new URL("../nestly-web/public/intro/", import.meta.url)); fs.mkdirSync(out, { recursive: true });
const BRASS = "#C9A24B", WOOD = "#6B4331", WOOD2 = "#7C4F3A", CARVE = "#A56F52";

// stage = 4:5. All stage layers are drawn in a 400 x 500 box and rendered at 720 x 900 (1x).
const far = (() => {
  const petals = Array.from({ length: 12 }, (_, i) => `<ellipse cx="165" cy="448" rx="8" ry="26" fill="none" stroke="#C4704F" stroke-width="1.2" opacity=".55" transform="rotate(${i * 30} 165 448) translate(0 -10)"/>`).join("");
  const arches = [0, 1, 2].map((i) => `<path d="M${40 + i * 120} 340V232a40 40 0 0 1 80 0V340Z" fill="${i === 1 ? "#D2B88F" : "#DCC7A3"}"/>`).join("");
  const dots = [-125, -95, 95, 125].map((dx) => `<circle cx="${165 + dx}" cy="450" r="2.6" fill="#C4704F" opacity=".6"/>`).join("");
  const leaves = [[-16, -2, 8], [-8, -10, 9], [4, -14, 9], [14, -8, 8], [-14, -14, 7], [0, -22, 8], [12, -20, 7], [20, -2, 7], [-20, -8, 6]].map(([dx, dy, r], i) => `<circle cx="${295 + dx}" cy="${374 + dy}" r="${r}" fill="${i % 2 ? "#7E9470" : "#8A9A7B"}"/>`).join("");
  return `<defs><radialGradient id="sun" cx="50%" cy="38%" r="70%"><stop offset="0" stop-color="#FFF1CC"/><stop offset=".55" stop-color="#F6E3BE"/><stop offset="1" stop-color="#EADFCF"/></radialGradient><linearGradient id="flr" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#EBDBBE"/><stop offset="1" stop-color="#DDC9A5"/></linearGradient></defs>
<rect width="400" height="500" fill="url(#sun)"/><rect y="150" width="400" height="190" fill="#E8D8BC"/>${arches}<path d="M0 340h400v160H0z" fill="url(#flr)"/>
<ellipse cx="165" cy="448" rx="105" ry="26" fill="none" stroke="#C4704F" stroke-width="1.4" opacity=".5"/><ellipse cx="165" cy="448" rx="68" ry="17" fill="none" stroke="#8A9A7B" stroke-width="1.4" opacity=".7"/><ellipse cx="165" cy="448" rx="30" ry="8" fill="#C4704F" opacity=".18"/>${petals}${dots}
<rect x="262" y="414" width="64" height="26" rx="3" fill="#C98F6B"/><rect x="258" y="408" width="72" height="8" rx="3" fill="#D8A27C"/><path d="M280 408h30l-4-22h-22z" fill="#B65D3E"/>${leaves}<path d="M295 386V366" stroke="#6E8262" stroke-width="2"/>`;
})();
const mid = `<path d="M-10 500V200a70 70 0 0 1 140 0V500Z" fill="#B8977A" opacity=".45"/><path d="M270 500V200a70 70 0 0 1 140 0V500Z" fill="#B8977A" opacity=".45"/>`;
const rays = `<path d="M120 0L250 0 330 500 60 500Z" fill="#FFE9B0" opacity=".34"/><path d="M200 0L280 0 400 500 250 500Z" fill="#FFE9B0" opacity=".2"/>`;
const wall = `<path fill-rule="evenodd" d="M-200 -200H600V700H-200ZM100 440V230a100 100 0 0 1 200 0V440Z" fill="#EADFCF"/><path d="M96 440V230a104 104 0 0 1 208 0V440" fill="none" stroke="#B99A76" stroke-width="6"/>`;
const leaf = (l) => {
  const body = l ? "M0 310V100A100 100 0 0 1 100 0V310Z" : "M100 310V100A100 100 0 0 0 0 0V310Z", x0 = l ? 14 : 8;
  let studs = ""; for (let y = 30; y <= 290; y += 32) for (const x of [10, 90]) studs += `<circle cx="${x}" cy="${y}" r="2.6" fill="${BRASS}"/>`;
  return `<path d="${body}" fill="${WOOD}"/><rect x="${x0}" y="130" width="78" height="70" rx="6" fill="${WOOD2}" stroke="${CARVE}" stroke-width="1.4"/><rect x="${x0}" y="212" width="78" height="84" rx="6" fill="${WOOD2}" stroke="${CARVE}" stroke-width="1.4"/>
<path d="${l ? "M14 118A74 74 0 0 1 88 44V118Z" : "M92 118A74 74 0 0 0 18 44V118Z"}" fill="${WOOD2}" stroke="${CARVE}" stroke-width="1.4"/><path d="M${x0 + 39} 142l22 23-22 23-22-23z" fill="none" stroke="${CARVE}" stroke-width="1.6"/><path d="M${x0 + 39} 232l20 22-20 22-20-22z" fill="none" stroke="${CARVE}" stroke-width="1.6"/><circle cx="${l ? 88 : 12}" cy="190" r="5" fill="none" stroke="${BRASS}" stroke-width="2.2"/>${studs}`;
};
const toran = (() => {
  let beads = "", lv = "";
  for (let i = 0; i <= 14; i++) { const t = i / 14, x = 70 + t * 260, y = 128 + Math.sin(t * Math.PI) * 26; beads += `<circle cx="${x}" cy="${y}" r="5.2" fill="${i % 2 ? "#F0B13E" : "#E58A2B"}"/>`;
    if (i % 2 === 0 && i > 0 && i < 14) lv += `<path d="M${x - 5} ${y + 4}q5 24 10 0z" fill="#7E9470"/><circle cx="${x}" cy="${y + 30}" r="4" fill="#F0B13E"/>`; }
  return `<path d="M70 128Q200 180 330 128" fill="none" stroke="#7E9470" stroke-width="2"/>${lv}${beads}`;
})();

// name, markup, viewBox, aspect (w x h at 1x)
const LAYERS = [["far", far, "0 0 400 500", 720, 900, false], ["mid", mid, "0 0 400 500", 720, 900, true], ["rays", rays, "0 0 400 500", 720, 900, true], ["wall", wall, "0 0 400 500", 720, 900, true],
  ["leaf-l", leaf(true), "0 0 100 310", 360, 558, true], ["leaf-r", leaf(false), "0 0 100 310", 360, 558, true], ["toran", toran, "55 110 290 120", 522, 216, true]];

const browser = await chromium.launch({ executablePath: path.join(process.env.HOME, "Library/Caches/ms-playwright/chromium-1148/chrome-mac/Chromium.app/Contents/MacOS/Chromium"), headless: false, args: ["--headless=new"] });
let total = 0;
for (const scale of [1, 2]) {
  const ctx = await browser.newContext({ deviceScaleFactor: scale, viewport: { width: 800, height: 1000 } }); const page = await ctx.newPage();
  for (const [name, markup, vb, w, h, alpha] of LAYERS) {
    await page.setContent(`<body style="margin:0;background:${alpha ? "transparent" : "#fff"}"><svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${vb}" preserveAspectRatio="none" style="display:block">${markup}</svg></body>`);
    const png = await page.screenshot({ clip: { x: 0, y: 0, width: w, height: h }, omitBackground: alpha });
    const b64 = await page.evaluate(async (p) => { const img = new Image(); img.src = "data:image/png;base64," + p; await img.decode(); const c = document.createElement("canvas"); c.width = img.width; c.height = img.height; c.getContext("2d").drawImage(img, 0, 0); return c.toDataURL("image/webp", 0.8).split(",")[1]; }, png.toString("base64"));
    const f = path.join(out, `${name}-${scale}x.webp`); fs.writeFileSync(f, Buffer.from(b64, "base64")); total += fs.statSync(f).size;
    console.log(`${name}-${scale}x`.padEnd(12), (fs.statSync(f).size / 1024).toFixed(1) + " KB");
  }
  await ctx.close();
}
await browser.close(); console.log("total", Math.round(total / 1024) + " KB (both sizes; a visitor downloads one size)");
