import { chromium } from "playwright"; import path from "node:path";
const exe = path.join(process.env.HOME, "Library/Caches/ms-playwright/chromium-1148/chrome-mac/Chromium.app/Contents/MacOS/Chromium");
const b = await chromium.launch({ executablePath: exe, headless: false, args: ["--headless=new"] });
for (const mode of ["with-vt", "no-vt"]) {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } }); await ctx.addInitScript(() => { try { sessionStorage.setItem("aangan_intro_seen", "1"); } catch {} });
  const p = await ctx.newPage(); await p.goto("http://localhost:3002/"); await p.waitForSelector(".pcard img.ld", { timeout: 20000 }); await p.waitForTimeout(800);
  if (mode === "no-vt") await p.evaluate(() => { document.startViewTransition = undefined; });
  await p.evaluate(() => { window.__t = { click: performance.now() }; const poll = () => { if (!window.__t.path && location.pathname.startsWith("/property/")) window.__t.path = performance.now() - window.__t.click; if (!window.__t.hero) { const m = document.querySelector(".gallery .main"); if (m && m.complete && m.naturalWidth) window.__t.hero = performance.now() - window.__t.click; } if (!window.__t.hero) requestAnimationFrame(poll); }; requestAnimationFrame(poll); });
  await p.hover(".pcard:nth-child(5)"); await p.waitForTimeout(600);
  await p.click(".pcard:nth-child(5) .actions a"); await p.waitForTimeout(5500);
  console.log(mode, JSON.stringify(await p.evaluate(() => ({ path: Math.round(window.__t.path || -1), hero: Math.round(window.__t.hero || -1) }))));
  await ctx.close();
}
await b.close();
