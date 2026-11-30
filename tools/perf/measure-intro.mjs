// Records the "Welcome home" intro and measures how smooth it is.
//   node measure-intro.mjs [--label before] [--url http://localhost:3002] [--browser chromium|webkit] [--throttle 4] [--phone] [--tap]
// Output: out/<label>-<browser>-<device>-<throttle>x/{video.webm, trace.json (chromium), result.json}
// Method: a requestAnimationFrame sampler logs the time of every frame while the intro runs
// (from the "intro-start" mark to the "intro-end" mark); a PerformanceObserver logs long tasks (>50 ms).
import { chromium, webkit } from "playwright";
import fs from "node:fs";
import path from "node:path";

const arg = (n, d) => { const i = process.argv.indexOf("--" + n); return i < 0 ? d : (process.argv[i + 1] && !process.argv[i + 1].startsWith("--") ? process.argv[i + 1] : true); };
const label = arg("label", "run"), base = arg("url", "http://localhost:3002"), br = arg("browser", "chromium"), thr = Number(arg("throttle", 1)), phone = !!arg("phone", false), tap = !!arg("tap", false);
const dir = path.join(import.meta.dirname, "out", `${label}-${br}-${phone ? "phone" : "desktop"}-${thr}x`);
fs.mkdirSync(dir, { recursive: true });

const chromeApp = path.join(process.env.HOME, "Library/Caches/ms-playwright/chromium-1148/chrome-mac/Chromium.app/Contents/MacOS/Chromium");
// "new headless" Chromium (real compositor, same engine as desktop Chrome); falls back to Playwright's default if that app is missing
const opts = br === "chromium" && fs.existsSync(chromeApp) ? { executablePath: chromeApp, headless: false, args: ["--headless=new", "--hide-scrollbars"] } : {};
const browser = await (br === "webkit" ? webkit : chromium).launch(opts);
const vp = phone ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 800 } };
const novideo = !!arg("novideo", false);
const ctx = await browser.newContext({ ...vp, ...(novideo ? {} : { recordVideo: { dir, size: phone ? { width: 390, height: 844 } : { width: 1280, height: 800 } } }) });
await ctx.addInitScript(() => {
  window.__frames = []; window.__long = [];
  const tick = (t) => { window.__frames.push(t); requestAnimationFrame(tick); }; requestAnimationFrame(tick);
  try { new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__long.push({ s: e.startTime, d: e.duration }))).observe({ type: "longtask", buffered: true }); } catch {}
});
const page = await ctx.newPage();
page.on("console", (m) => { if (m.type() === "error") console.log("  [page error]", m.text().slice(0, 160)); });
page.on("pageerror", (e) => console.log("  [page exception]", String(e).slice(0, 200)));
let cdp = null;
if (br === "chromium") {
  cdp = await ctx.newCDPSession(page);
  if (thr > 1) await cdp.send("Emulation.setCPUThrottlingRate", { rate: thr });
  await browser.startTracing(page, { path: path.join(dir, "trace.json"), categories: ["devtools.timeline", "disabled-by-default-devtools.timeline.frame", "blink.user_timing"] });
}
await page.goto(base + "/?intro=1", { waitUntil: "domcontentloaded" });
if (tap) { try { await page.waitForSelector(".intro.gate", { timeout: 6000 }); await page.click(".plate", { timeout: 4000 }); } catch {} }
await page.waitForFunction(() => performance.getEntriesByName("intro-end").length > 0, null, { timeout: 25000 }).catch(() => {});
await page.waitForTimeout(600);

const r = await page.evaluate(() => {
  const m = Object.fromEntries(performance.getEntriesByType("mark").map((x) => [x.name, x.startTime]));
  const startKey = m["intro-go"] !== undefined ? "intro-go" : Object.keys(m).find((k) => k.startsWith("intro-start")), s = m[startKey], e = m["intro-end"];
  const fr = window.__frames.filter((t) => t >= s && t <= e), d = [];
  for (let i = 1; i < fr.length; i++) d.push(fr[i] - fr[i - 1]);
  const long = window.__long.filter((x) => x.s + x.d >= s && x.s <= e);
  const sum = d.reduce((a, b) => a + b, 0);
  return { marks: m, introMs: Math.round(e - s), frames: fr.length, avgFps: +(1000 * d.length / sum).toFixed(1), worstFrameMs: Math.round(Math.max(...d)), droppedFrames: d.filter((x) => x > 25).length, frameGaps: d.map((x, i) => [Math.round(fr[i + 1] - s), Math.round(x)]).filter((x) => x[1] > 25).slice(0, 12), jank100: d.filter((x) => x > 100).length,
    longTasks: long.map((x) => ({ at: Math.round(x.s - s), ms: Math.round(x.d) })), longTaskCount: long.length, longTaskTotalMs: Math.round(long.reduce((a, b) => a + b.d, 0)) };
});
if (br === "chromium") await browser.stopTracing();
await ctx.close(); await browser.close();
fs.writeFileSync(path.join(dir, "result.json"), JSON.stringify(r, null, 1));
const { marks, ...short } = r;
console.log(label, br, phone ? "phone" : "desktop", thr + "x", JSON.stringify(short));
