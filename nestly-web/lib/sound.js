// Sound: warm and subtle. Real CC0 recordings only (see docs/SOUNDS.md), played with the Web Audio API.
// Rules: every file is fetched and DECODED ahead of time (instant playback); sound starts only after the visitor's first tap/key
// (a browser rule); the speaker button in the nav mutes (remembered); silent when the tab is hidden; the same sound never stacks;
// every sound has a short fade in/out so nothing clicks or pops. Sound is decoration only.
const NAMES = ["latch", "creak1", "creak2", "creak3", "thud", "courtyard", "tok", "whoosh", "chime", "bell"];
const OGG_FALLBACK = false;              // AAC (.m4a) plays everywhere we support; originals are in docs/SOUNDS.md
const UI_GAIN = 0.1;                     // UI sounds are about -20 dB under the intro
const KEY = "aangan_sound";

let ctx = null, master = null, started = false, muted = false, readyDone = () => {};
const buffers = {}, playing = {}, listeners = new Set(), live = new Set();
const ready = new Promise((res) => { readyDone = res; });
export const soundReady = () => ready;

export async function preloadSounds() {
  if (started || typeof window === "undefined") return; started = true;
  try { muted = localStorage.getItem(KEY) === "off"; } catch {}
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return readyDone();
  ctx = new AC(); master = ctx.createGain(); master.gain.value = 1; master.connect(ctx.destination);
  window.__aanganSound = () => ({ state: ctx && ctx.state, decoded: Object.keys(buffers).length, muted });   // (for testing)
  await Promise.all(NAMES.map(async (n) => {
    try { const r = await fetch(`/sounds/${n}.m4a`); if (r.ok) buffers[n] = await ctx.decodeAudioData(await r.arrayBuffer()); } catch {}
  }));
  readyDone();
}

export function unlockSound() {
  if (!ctx) return Promise.resolve();
  return ctx.state === "running" ? Promise.resolve() : ctx.resume().catch(() => {});
}
export function installUnlock() {
  if (typeof window === "undefined") return;
  const go = () => { unlockSound(); window.removeEventListener("pointerdown", go, true); window.removeEventListener("keydown", go, true); };
  window.addEventListener("pointerdown", go, true); window.addEventListener("keydown", go, true);
  document.addEventListener("visibilitychange", () => { if (document.hidden) stopAllSounds(0.05); });
}

export const isMuted = () => muted;
export function setMuted(v) {
  muted = !!v; try { localStorage.setItem(KEY, v ? "off" : "on"); } catch {}
  if (muted) stopAllSounds(0.05);
  listeners.forEach((f) => f(muted));
}
export const onMuteChange = (f) => { listeners.add(f); return () => listeners.delete(f); };

const ok = (name) => !muted && ctx && buffers[name] && !document.hidden && ctx.state === "running";

// One-shot: play("tok", { intro: true, rate: 0.9, gain: 0.8, delay: 0.1, tap: true })
export function play(name, opt = {}) {
  if (!ok(name)) return null;
  const now = ctx.currentTime;
  if (playing[name] && playing[name].until > now && !opt.allowOverlap) return null;           // never stack the same sound on itself
  const src = ctx.createBufferSource(); src.buffer = buffers[name]; src.playbackRate.value = opt.rate || 1;
  const g = ctx.createGain(); g.gain.value = (opt.intro ? 1 : UI_GAIN) * (opt.gain ?? 1);
  src.connect(g).connect(master);
  const at = now + (opt.delay || 0); src.start(at);
  playing[name] = { until: at + buffers[name].duration / (opt.rate || 1), g, src }; live.add(playing[name]);
  if (opt.tap && /Android/i.test(navigator.userAgent) && navigator.vibrate) { try { navigator.vibrate(10); } catch {} }
  return src;
}

// The door creak: heavy old wood. Three real creaks are chained across the whole swing (slower and deeper: rate 0.85) and the
// loudness follows the door's speed: creak.level(0..1) is called every frame by the intro timeline.
export function startCreak(seconds = 2) {
  if (!ok("creak1")) return { level() {}, stop() {} };
  const g = ctx.createGain(); g.gain.value = 0; g.connect(master);
  const names = ["creak1", "creak2", "creak3"], rate = 0.85; let t = ctx.currentTime, i = 0; const srcs = [], end = t + seconds;
  while (t < end) {
    const b = buffers[names[i % 3]], s = ctx.createBufferSource(); s.buffer = b; s.playbackRate.value = rate; s.connect(g); s.start(t); srcs.push(s);
    t += (b.duration / rate) * 0.8; i++;                                  // overlap a little so the wood never goes quiet between creaks
  }
  const c = { level: (v) => { g.gain.setTargetAtTime(Math.max(0, Math.min(1, v)) * 0.85, ctx.currentTime, 0.06); },
    stop: (fade = 0.2) => { const n = ctx.currentTime; g.gain.cancelScheduledValues(n); g.gain.setValueAtTime(g.gain.value, n); g.gain.linearRampToValueAtTime(0, n + fade); srcs.forEach((s) => { try { s.stop(n + fade + 0.05); } catch {} }); } };
  live.add({ g, src: { stop() { c.stop(0.05); } } });
  return c;
}
// Courtyard birdsong: fades in, then fades out slowly (fadeOut(3) = over 3 seconds)
export function startCourtyard(level = 0.55, fadeIn = 1.4) {
  if (!ok("courtyard")) return { fadeOut() {} };
  const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = buffers.courtyard; s.loop = true; s.connect(g).connect(master);
  const n = ctx.currentTime; g.gain.setValueAtTime(0.0001, n); g.gain.linearRampToValueAtTime(level, n + fadeIn); s.start(n);
  const c = { fadeOut: (secs = 3) => { const t = ctx.currentTime; g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0, t + secs); try { s.stop(t + secs + 0.1); } catch {} } };
  live.add({ g, src: { stop() { c.fadeOut(0.2); } } });
  return c;
}

export function stopAllSounds(fade = 0.15) {
  if (!ctx) return; const t = ctx.currentTime;
  live.forEach((p) => { try { p.g.gain.cancelScheduledValues(t); p.g.gain.setValueAtTime(p.g.gain.value, t); p.g.gain.linearRampToValueAtTime(0, t + fade); p.src.stop && p.src.stop(t + fade + 0.02); } catch {} });
  live.clear();
}

// The three UI sounds (very quiet). Everything else in the app is silent.
export const sfx = {
  stepIn: () => { play("tok", { tap: true }); play("whoosh", { delay: 0.04, gain: 0.7 }); },          // soft wooden tok + air whoosh
  heart: () => play("chime", { tap: true }),                                                          // favourite
  bell: () => play("bell", { rate: 0.9 }),                                                            // visit booked
  compare() {}, chip() {}, micStart() {}, micStop() {}, voiceResult() {}, reveal() {}, verifyTick() {}, success() {}, error() {},
};
