// Builds nestly-web/public/sounds/*.m4a (+ the original .ogg files) from REAL CC0 recordings only (no synthesised sounds).
// Sources: Kenney "RPG Audio" + "Interface Sounds" (CC0, kenney.nl) and "Ambient Bird Sounds" by isaiah658 (CC0, opengameart.org).
// Each recording is decoded, trimmed, peak-normalised, given a short fade in/out and encoded to AAC (.m4a).
//   node tools/sounds-build.mjs <dir>     (dir has rpg/OGG, ui/Audio and birds.ogg, see docs/SOUNDS.md)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { chromium } from "./perf/node_modules/playwright/index.mjs";

const kn = process.argv[2] || "/tmp/kn";
const out = fileURLToPath(new URL("../nestly-web/public/sounds/", import.meta.url));
fs.mkdirSync(out, { recursive: true });
const tmp = fs.mkdtempSync("/tmp/snd-");
// [our name, file, max seconds, start offset seconds, fade-out ms]
const SRC = [
  ["latch", "rpg/OGG/metalLatch.ogg", 0.6, 0, 40], ["creak1", "rpg/OGG/creak1.ogg", 1.6, 0, 120], ["creak2", "rpg/OGG/creak2.ogg", 1.6, 0, 120], ["creak3", "rpg/OGG/creak3.ogg", 1.6, 0, 120],
  ["thud", "rpg/OGG/doorClose_2.ogg", 1.2, 0, 80], ["courtyard", "birds.ogg", 12, 0, 600],
  ["tok", "rpg/OGG/bookPlace1.ogg", 0.5, 0, 40], ["whoosh", "rpg/OGG/clothBelt.ogg", 0.8, 0, 160],
  ["chime", "ui/Audio/confirmation_002.ogg", 0.6, 0, 150], ["bell", "rpg/OGG/metalPot1.ogg", 1.4, 0, 450],
];
const SR = 44100;
const browser = await chromium.launch({ executablePath: path.join(process.env.HOME, "Library/Caches/ms-playwright/chromium-1148/chrome-mac/Chromium.app/Contents/MacOS/Chromium"), headless: false, args: ["--headless=new"] });
const page = await browser.newPage(); await page.goto("about:blank");
const result = await page.evaluate(async ({ SR, k }) => {
  const out = {};
  for (const [name, b64, max, off, fo] of k) {
    const buf = await new OfflineAudioContext(1, 1, SR).decodeAudioData(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)).buffer);
    let d = buf.getChannelData(0); if (buf.numberOfChannels > 1) { const r = buf.getChannelData(1), m = new Float32Array(d.length); for (let i = 0; i < d.length; i++) m[i] = (d[i] + r[i]) / 2; d = m; }
    const rate = buf.sampleRate; let a = Math.round(off * rate); while (a < d.length && Math.abs(d[a]) < 0.004) a++; a = Math.max(0, a - Math.round(rate * 0.004));
    let e = Math.min(d.length, a + Math.round(max * rate)); while (e > a && Math.abs(d[e - 1]) < 0.002) e--;
    let s = Float32Array.from(d.slice(a, e)); let m = 1e-9; for (const v of s) m = Math.max(m, Math.abs(v)); const g = 0.8 / m;
    const fi = Math.round(rate * 0.015), fout = Math.round(rate * fo / 1000);
    for (let i = 0; i < s.length; i++) { let v = s[i] * g; if (i < fi) v *= i / fi; const t = s.length - 1 - i; if (t < fout) v *= t / fout; s[i] = v; }
    out[name] = { rate, secs: s.length / rate, pcm: Array.from(s, (v) => Math.round(v * 32767)) };
  }
  return out;
}, { SR, k: SRC.map(([n, f, m, o, fo]) => [n, fs.readFileSync(path.join(kn, f)).toString("base64"), m, o, fo]) });
await browser.close();

const wav = (samples, rate) => { const b = Buffer.alloc(44 + samples.length * 2); b.write("RIFF", 0); b.writeUInt32LE(36 + samples.length * 2, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(samples.length * 2, 40); samples.forEach((v, i) => b.writeInt16LE(v, 44 + i * 2)); return b; };
let total = 0;
for (const [name, r] of Object.entries(result)) {
  const w = path.join(tmp, name + ".wav"); fs.writeFileSync(w, wav(r.pcm, r.rate));
  execFileSync("afconvert", ["-f", "m4af", "-d", "aac", "-b", "64000", "-s", "3", w, path.join(out, name + ".m4a")]);
  const size = fs.statSync(path.join(out, name + ".m4a")).size; total += size;
  console.log(name.padEnd(10), r.secs.toFixed(2) + "s", size + " B");
}
console.log("total:", Math.round(total / 1024) + " KB");
