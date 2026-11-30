// Three review images: (1) intro mid-door-swing + courtyard, (2) a listing opening mid-morph, (3) listing page desktop + phone.
import { chromium } from "playwright";
import fs from "node:fs"; import path from "node:path";
const base = process.argv[2] || "http://localhost:3001", dir = path.join(import.meta.dirname, "out", "polish2"); fs.mkdirSync(dir, { recursive: true });
const exe = path.join(process.env.HOME, "Library/Caches/ms-playwright/chromium-1148/chrome-mac/Chromium.app/Contents/MacOS/Chromium");
const b = await chromium.launch({ executablePath: exe, headless: false, args: ["--headless=new", "--hide-scrollbars"] });
const seen = (ctx) => ctx.addInitScript(() => { try { sessionStorage.setItem("aangan_intro_seen", "1"); } catch {} });
// 1) intro
const phone = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true }); const p1 = await phone.newPage();
await p1.goto(base + "/?intro=1"); await p1.waitForSelector(".intro.gate", { timeout: 15000 }); await p1.waitForTimeout(600);
await p1.evaluate(() => { const t = window.__aanganIntro.tl; t.pause(); t.time(2.45, true); }); await p1.waitForTimeout(400); await p1.screenshot({ path: path.join(dir, "a.png") });
console.log("a done"); const p1b = await phone.newPage(); await p1b.goto(base + "/?intro=1"); await p1b.waitForSelector(".intro.gate", { timeout: 15000 }); await p1b.evaluate(() => { const t = window.__aanganIntro.tl; t.pause(); t.time(4.05, true); }); await p1b.waitForTimeout(400); await p1b.screenshot({ path: path.join(dir, "b.png"), timeout: 20000 }); console.log("b done");
// 2) morph
const desk = await b.newContext({ viewport: { width: 1280, height: 800 } }); await seen(desk); const p2 = await desk.newPage();
await p2.goto(base + "/"); await p2.waitForSelector(".pcard img.ld", { timeout: 20000 }); await p2.waitForTimeout(800);
await p2.evaluate(() => { const o = document.startViewTransition.bind(document); document.startViewTransition = (cb) => { const vt = o(cb); vt.ready.then(() => document.getAnimations().forEach((a) => { try { a.pause(); a.currentTime = 300; } catch {} })); return vt; }; });
await p2.click(".pcard:nth-child(2) .actions a"); await p2.waitForTimeout(1400); await p2.screenshot({ path: path.join(dir, "c.png"), timeout: 20000 }); console.log("c done");
// 3) listing desktop + phone
const url = base + "/property/b0000000-0000-4000-8000-000000000201";
const p3 = await desk.newPage(); await p3.goto(url); await p3.waitForSelector(".gallery .main", { timeout: 20000 }); await p3.waitForTimeout(2800); await p3.screenshot({ path: path.join(dir, "d.png") });
await seen(phone); const p4 = await phone.newPage(); await p4.goto(url); await p4.waitForSelector(".gallery .main", { timeout: 20000 }); await p4.waitForTimeout(2800); await p4.screenshot({ path: path.join(dir, "e.png") });
const sheet = (name, imgs, w) => `<body style="margin:0;background:#fff;font:12px system-ui"><div style="display:flex;gap:8px;padding:8px;align-items:flex-start">${imgs.map(([f, c]) => `<figure style="margin:0"><img src="file://${path.join(dir, f)}" style="width:${w}px;display:block;border:1px solid #ddd"><figcaption>${c}</figcaption></figure>`).join("")}</div>`;
fs.writeFileSync(path.join(dir, "s1.html"), sheet("s1", [["a.png", "intro: doors mid-swing (t=2.45s)"], ["b.png", "courtyard glide (t=4.05s)"]], 300));
fs.writeFileSync(path.join(dir, "s3.html"), sheet("s3", [["d.png", "listing page, desktop"], ["e.png", "listing page, phone"]], 0).replace('style="width:0px;display:block', 'style="max-height:640px;display:block'));
const b2 = await b.newPage({ viewport: { width: 700, height: 700 } }); await b2.goto("file://" + path.join(dir, "s1.html")); await b2.screenshot({ path: path.join(dir, "sheet1.png"), fullPage: true });
const b3 = await b.newPage({ viewport: { width: 1100, height: 700 } }); await b3.goto("file://" + path.join(dir, "s3.html")); await b3.waitForTimeout(300); await b3.screenshot({ path: path.join(dir, "sheet3.png"), fullPage: true });
await b.close(); console.log("done");
