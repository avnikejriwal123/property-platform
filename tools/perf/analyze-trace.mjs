// Sums where the browser spent its time during the intro window (from the Chrome trace): script, style/layout, paint, raster, image decode...
//   node analyze-trace.mjs out/<run>/trace.json out/<run>/result.json
import fs from "node:fs";
const [tp, rp, w0, w1] = process.argv.slice(2);
const tr = JSON.parse(fs.readFileSync(tp, "utf8")), ev = Array.isArray(tr) ? tr : tr.traceEvents, res = JSON.parse(fs.readFileSync(rp, "utf8"));
const nav = ev.find((e) => e.name === "navigationStart" || e.name === "firstContentfulPaint") ;
const t0 = Math.min(...ev.filter((e) => e.ph === "X" || e.ph === "I").map((e) => e.ts).filter(Boolean));
// "intro-start"/"intro-end" user timing marks
const mk = (n) => ev.find((e) => e.name && e.name.startsWith(n) && e.cat && e.cat.includes("blink.user_timing"));
const s = mk("intro-go") || mk("intro-start"), e = mk("intro-end"); let S = s ? s.ts : t0, E = e ? e.ts : t0 + 3e6; if (w0) { const b = S; S = b + Number(w0) * 1000; E = b + Number(w1) * 1000; }
const tot = {}; const cnt = {};
for (const x of ev) if (x.ph === "X" && x.dur && x.ts >= S && x.ts <= E) { tot[x.name] = (tot[x.name] || 0) + x.dur / 1000; cnt[x.name] = (cnt[x.name] || 0) + 1; }
const keys = ["FunctionCall", "EvaluateScript", "v8.compile", "RunTask", "UpdateLayoutTree", "Layout", "PrePaint", "Paint", "Layerize", "RasterTask", "ImageDecodeTask", "Decode Image", "CompositeLayers", "Commit", "FireAnimationFrame", "TimerFire", "EventDispatch", "HitTest", "ParseHTML", "UpdateLayer"];
console.log("window", ((E - S) / 1000).toFixed(0), "ms");
for (const k of keys) if (tot[k]) console.log(k.padEnd(20), tot[k].toFixed(0).padStart(6), "ms");
const top = Object.entries(tot).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => k + " " + v.toFixed(0) + "ms/" + cnt[k]).join(" | ");
console.log("top:", top);
