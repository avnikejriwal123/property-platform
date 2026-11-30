// Builds nestly-web/public/sounds/*.m4a (+ .ogg for the Kenney originals).
//  - Kenney CC0 sounds (see docs/SOUNDS.md) are decoded, trimmed, peak-normalised and encoded to AAC (.m4a)
//  - the rest (whoosh, birdsong + wind chime, chimes, bells, tones) are SYNTHESISED here with the Web Audio API
//    (OfflineAudioContext inside headless Chromium), so there is nothing to license.
//   node tools/sounds-build.mjs <dir with kenney "rpg/OGG" and "ui/Audio"> 
// Needs: tools/perf (npm i) for Playwright, and macOS `afconvert`.
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { chromium } from "../tools/perf/node_modules/playwright/index.mjs";

const kn = process.argv[2] || "/tmp/kn";
const out = fileURLToPath(new URL("../nestly-web/public/sounds/", import.meta.url));
fs.mkdirSync(out, { recursive: true });
const tmp = fs.mkdtempSync("/tmp/snd-");

// Kenney originals we use: [our name, file, max seconds, start offset]
const KENNEY = [["latch", "rpg/OGG/metalLatch.ogg", 0.6], ["creak", "rpg/OGG/creak1.ogg", 1.4], ["door", "rpg/OGG/doorOpen_1.ogg", 1.2]];

const browser = await chromium.launch({ executablePath: path.join(process.env.HOME, "Library/Caches/ms-playwright/chromium-1148/chrome-mac/Chromium.app/Contents/MacOS/Chromium"), headless: false, args: ["--headless=new"] }); const page = await browser.newPage();
await page.goto("about:blank");
const SR = 44100;
const result = await page.evaluate(async ({ SR, k }) => {
  const norm = (d, peak = 0.7) => { let m = 1e-9; for (const v of d) m = Math.max(m, Math.abs(v)); const g = peak / m; for (let i = 0; i < d.length; i++) d[i] *= g; return d; };
  const fade = (d, ms = 25) => { const n = Math.min(d.length, Math.round(SR * ms / 1000)); for (let i = 0; i < n; i++) { d[d.length - 1 - i] *= i / n; d[i] *= Math.min(1, i / (SR * 0.002)); } return d; };
  const render = async (secs, build) => { const c = new OfflineAudioContext(1, Math.ceil(SR * secs), SR); build(c, c.destination); const b = await c.startRendering(); return b.getChannelData(0).slice(); };
  const env = (c, t0, a, d, peak = 1, g) => { const n = g || c.createGain(); n.gain.setValueAtTime(0.0001, t0); n.gain.exponentialRampToValueAtTime(peak, t0 + a); n.gain.exponentialRampToValueAtTime(0.0001, t0 + a + d); return n; };
  const tone = (c, dst, f, t0, a, d, peak, type = "sine", f2) => { const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t0); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t0 + a + d); const g = env(c, t0, a, d, peak); o.connect(g).connect(dst); o.start(t0); o.stop(t0 + a + d + 0.05); };
  const noise = (c, secs) => { const b = c.createBuffer(1, Math.ceil(SR * secs), SR), x = b.getChannelData(0); for (let i = 0; i < x.length; i++) x[i] = Math.random() * 2 - 1; const s = c.createBufferSource(); s.buffer = b; return s; };
  const bell = (c, dst, f, t0, decay, peak, parts = [1, 2.76, 5.4, 8.93]) => parts.forEach((p, i) => tone(c, dst, f * p, t0, 0.012, decay / (1 + i * 0.7), peak / (1 + i * 1.3)));
  const S = {};
  // ---- synthesised sounds ----
  S.whoosh = await render(1.1, (c, d) => { const n = noise(c, 1.2), bp = c.createBiquadFilter(); bp.type = "bandpass"; bp.Q.value = 0.9; bp.frequency.setValueAtTime(280, 0); bp.frequency.exponentialRampToValueAtTime(2200, 0.75); bp.frequency.exponentialRampToValueAtTime(900, 1.1);
    const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 3200; const g = c.createGain(); g.gain.setValueAtTime(0.0001, 0); g.gain.exponentialRampToValueAtTime(0.9, 0.5); g.gain.exponentialRampToValueAtTime(0.0001, 1.1); n.connect(bp).connect(lp).connect(g).connect(d); n.start(0); });
  S.stepin = await render(0.4, (c, d) => { const n = noise(c, 0.5), bp = c.createBiquadFilter(); bp.type = "bandpass"; bp.Q.value = 0.8; bp.frequency.setValueAtTime(500, 0); bp.frequency.exponentialRampToValueAtTime(2000, 0.28);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, 0); g.gain.exponentialRampToValueAtTime(0.9, 0.12); g.gain.exponentialRampToValueAtTime(0.0001, 0.38); n.connect(bp).connect(g).connect(d); n.start(0); });
  S.ambience = await render(2.6, (c, d) => {
    const m = c.createGain(); m.gain.setValueAtTime(0.0001, 0); m.gain.exponentialRampToValueAtTime(1, 0.25); m.gain.setValueAtTime(1, 1.5); m.gain.exponentialRampToValueAtTime(0.0001, 2.55); m.connect(d);
    const w = noise(c, 2.7), lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 420; const wg = c.createGain(); wg.gain.value = 0.05; w.connect(lp).connect(wg).connect(m); w.start(0);   // faint wind
    [[0.15, 3300, 4300], [0.28, 3800, 3000], [0.5, 3100, 4000], [0.62, 4200, 3400], [0.95, 3500, 4400], [1.1, 3000, 3900], [1.45, 4000, 3300]].forEach(([t, a, b]) => { tone(c, m, a, t, 0.02, 0.07, 0.16, "sine", b); tone(c, m, a * 1.01, t + 0.09, 0.02, 0.06, 0.1, "sine", b * 1.05); });   // birdsong chirps
    [[0.2, 1568], [0.75, 2093], [1.2, 1760], [1.6, 2349]].forEach(([t, f]) => bell(c, m, f, t, 1.3, 0.09, [1, 2.76, 5.4]));   // faint wind chime
  });
  S.pop = await render(0.3, (c, d) => { tone(c, d, 880, 0, 0.005, 0.16, 0.5, "sine", 620); tone(c, d, 1320, 0.012, 0.005, 0.14, 0.25); });
  S.micOn = await render(0.3, (c, d) => { tone(c, d, 440, 0, 0.01, 0.1, 0.5); tone(c, d, 587, 0.11, 0.01, 0.13, 0.5); });
  S.micOff = await render(0.3, (c, d) => { tone(c, d, 587, 0, 0.01, 0.1, 0.5); tone(c, d, 440, 0.11, 0.01, 0.13, 0.5); });
  S.voice = await render(0.9, (c, d) => { [523.25, 659.25, 783.99].forEach((f, i) => { tone(c, d, f, i * 0.05, 0.01, 0.7, 0.32); tone(c, d, f * 2, i * 0.05, 0.01, 0.4, 0.07); }); });
  S.shimmer = await render(1.0, (c, d) => { [2093, 2637, 3136, 3951, 2349, 3520, 4186].forEach((f, i) => tone(c, d, f, i * 0.06, 0.01, 0.5, 0.13)); tone(c, d, 1046, 0, 0.1, 0.6, 0.18, "triangle"); });
  S.success = await render(1.1, (c, d) => { [[392, 0], [493.88, 0.12], [587.33, 0.24]].forEach(([f, t]) => { tone(c, d, f, t, 0.01, 0.8, 0.3); tone(c, d, f * 2, t, 0.01, 0.4, 0.06); }); });
  S.bell = await render(3.2, (c, d) => bell(c, d, 330, 0, 2.8, 0.7, [1, 2.0, 2.41, 3.02, 4.17, 5.43]));
  S.tick = await render(0.14, (c, d) => { tone(c, d, 1100, 0, 0.003, 0.08, 0.5, "sine", 880); tone(c, d, 1650, 0, 0.003, 0.04, 0.2); });
  S.click = await render(0.09, (c, d) => { tone(c, d, 1900, 0, 0.002, 0.04, 0.4, "triangle", 1500); });
  S.error = await render(0.55, (c, d) => { tone(c, d, 196, 0, 0.06, 0.4, 0.45, "sine", 165); tone(c, d, 392, 0, 0.06, 0.25, 0.08); });
  // ---- Kenney originals ----
  for (const [name, b64, max] of k) {
    const buf = await new OfflineAudioContext(1, 1, SR).decodeAudioData(Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0)).buffer);
    let d = buf.getChannelData(0); if (buf.numberOfChannels > 1) { const r = buf.getChannelData(1), m = new Float32Array(d.length); for (let i = 0; i < d.length; i++) m[i] = (d[i] + r[i]) / 2; d = m; }
    let a = 0; while (a < d.length && Math.abs(d[a]) < 0.01) a++; a = Math.max(0, a - Math.round(SR * 0.005));       // trim leading silence
    let e = Math.min(d.length, a + Math.round(SR * max)); while (e > a && Math.abs(d[e - 1]) < 0.003) e--;           // trim trailing silence + cap length
    S[name] = d.slice(a, e);
  }
  const outO = {}; for (const [n, d] of Object.entries(S)) outO[n] = Array.from(fade(norm(d), n === "ambience" ? 40 : 15), (v) => Math.round(v * 32767));
  return outO;
}, { SR, k: KENNEY.map(([n, f, m]) => [n, fs.readFileSync(path.join(kn, f)).toString("base64"), m]) });
await browser.close();

const wav = (samples) => { const b = Buffer.alloc(44 + samples.length * 2); b.write("RIFF", 0); b.writeUInt32LE(36 + samples.length * 2, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(samples.length * 2, 40); samples.forEach((v, i) => b.writeInt16LE(v, 44 + i * 2)); return b; };
let total = 0;
for (const [name, samples] of Object.entries(result)) {
  const w = path.join(tmp, name + ".wav"); fs.writeFileSync(w, wav(samples));
  execFileSync("afconvert", ["-f", "m4af", "-d", "aac", "-b", "56000", "-s", "3", w, path.join(out, name + ".m4a")]);
  total += fs.statSync(path.join(out, name + ".m4a")).size;
  console.log(name.padEnd(9), (samples.length / SR).toFixed(2) + "s", fs.statSync(path.join(out, name + ".m4a")).size + " B");
}
for (const [name, f] of KENNEY) { fs.copyFileSync(path.join(kn, f), path.join(out, name + ".ogg")); total += fs.statSync(path.join(out, name + ".ogg")).size; }
console.log("total:", Math.round(total / 1024) + " KB (m4a + ogg)");
