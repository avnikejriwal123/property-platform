// Grabs frames from the intro (Chrome screencast) at fixed moments and builds a contact sheet PNG.
//   node capture-frames.mjs [--url ...] [--phone] [--label after]   -> out/frames-<label>-<device>/sheet.png
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";
const arg = (n, d) => { const i = process.argv.indexOf("--" + n); return i < 0 ? d : (process.argv[i + 1] && !process.argv[i + 1].startsWith("--") ? process.argv[i + 1] : true); };
const base = arg("url", "http://localhost:3002"), phone = !!arg("phone", false), label = arg("label", "after");
const dir = path.join(import.meta.dirname, "out", `frames-${label}-${phone ? "phone" : "desktop"}`); fs.mkdirSync(dir, { recursive: true });
const exe = path.join(process.env.HOME, "Library/Caches/ms-playwright/chromium-1148/chrome-mac/Chromium.app/Contents/MacOS/Chromium");
const browser = await chromium.launch({ executablePath: exe, headless: false, args: ["--headless=new", "--hide-scrollbars"] });
const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 800 } });
const page = await ctx.newPage(); const cdp = await ctx.newCDPSession(page);
const frames = []; cdp.on("Page.screencastFrame", async (f) => { frames.push({ t: f.metadata.timestamp, data: f.data }); cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => {}); });
await page.goto(base + "/?intro=1", { waitUntil: "domcontentloaded" });
await cdp.send("Page.startScreencast", { format: "jpeg", quality: 55, everyNthFrame: 1 });
await page.waitForSelector(".intro.gate", { timeout: 8000 }).catch(() => {});
await page.waitForTimeout(500);                                   // closed doors + "Step in" nameplate
await page.click(".plate").catch(() => {});
await page.waitForFunction(() => performance.getEntriesByName("intro-end").length > 0, null, { timeout: 15000 }).catch(() => {});
await page.waitForTimeout(500);
const go = await page.evaluate(() => (performance.timeOrigin + performance.getEntriesByName("intro-go")[0].startTime) / 1000);
await cdp.send("Page.stopScreencast"); await browser.close();
const picks = [[-0.5, "closed doors, Tap to enter"], [0.15, "latch lifts"], [0.8, "doors swing open"], [1.35, "sunlight, doors open"], [1.9, "through the doorway"], [2.35, "courtyard cross-fades to the page"], [3.0, "homepage"]];
const cells = picks.map(([dt, name]) => { const f = frames.reduce((a, b) => (Math.abs(b.t - (go + dt)) < Math.abs(a.t - (go + dt)) ? b : a)); fs.writeFileSync(path.join(dir, `f${dt}.jpg`), Buffer.from(f.data, "base64")); return `<figure><img src="data:image/jpeg;base64,${f.data}"><figcaption>${dt >= 0 ? "+" : ""}${dt}s  ${name}</figcaption></figure>`; }).join("");
const w = phone ? 200 : 420;
fs.writeFileSync(path.join(dir, "sheet.html"), `<body style="margin:0;background:#fff;font:12px system-ui"><div style="display:flex;flex-wrap:wrap;gap:8px;padding:8px;width:${(w + 8) * 4}px">${cells}</div><style>figure{margin:0;width:${w}px}img{width:${w}px;display:block;border:1px solid #ddd}figcaption{padding:3px 0}</style>`);
const b2 = await chromium.launch({ executablePath: exe, headless: false, args: ["--headless=new"] }); const p2 = await b2.newPage({ viewport: { width: (w + 8) * 4 + 16, height: phone ? 760 : 560 } });
await p2.goto("file://" + path.join(dir, "sheet.html")); await p2.screenshot({ path: path.join(dir, "sheet.png"), fullPage: true }); await b2.close();
console.log("frames:", frames.length, "->", path.join(dir, "sheet.png"));
