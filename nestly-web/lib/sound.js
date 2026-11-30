// Sound: subtle and warm. Web Audio API, every sound is fetched and DECODED ahead of time so it plays instantly.
// Rules: starts only after the visitor's first tap/key (browser rule); a speaker button in the nav mutes (remembered in
// localStorage); silent when the tab is hidden; the same sound never stacks on itself; sound is decoration only.
// Intro sounds play at full level; UI sounds are quiet (about -20 dB relative to the intro).
const NAMES = ["latch", "creak", "door", "whoosh", "ambience", "stepin", "pop", "tick", "click", "micOn", "micOff", "voice", "shimmer", "success", "bell", "error"];
const OGG_ONLY_FALLBACK = new Set(["latch", "creak", "door"]);   // the Kenney originals also ship as .ogg
const UI_GAIN = 0.1;          // -20 dB
const KEY = "aangan_sound";

let ctx = null, master = null, started = false, muted = false, unlocked = false;
const buffers = {}, playing = {}, listeners = new Set();
let readyDone = () => {};
const ready = new Promise((res) => { readyDone = res; });
export const soundReady = () => ready;

function pickExt() {
  const a = typeof Audio !== "undefined" ? new Audio() : null;
  return a && a.canPlayType('audio/mp4; codecs="mp4a.40.2"') ? "m4a" : "ogg";
}

// Create the (suspended) audio context and decode every file. Called when the browser is idle after load.
export async function preloadSounds() {
  if (started || typeof window === "undefined") return; started = true;
  try { muted = localStorage.getItem(KEY) === "off"; } catch {}
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return readyDone();
  window.__aanganSound = () => ({ state: ctx && ctx.state, decoded: Object.keys(buffers).length, muted, playing: Object.keys(playing).filter((k) => playing[k].until > ctx.currentTime) });   // (for testing)
  ctx = new AC(); master = ctx.createGain(); master.gain.value = 1; master.connect(ctx.destination);
  let ext = pickExt();
  await Promise.all(NAMES.map(async (n) => {
    try {
      let e = ext; if (e === "ogg" && !OGG_ONLY_FALLBACK.has(n)) return;     // (synthesised sounds have no .ogg; Chrome/Safari/Firefox all play m4a)
      const r = await fetch(`/sounds/${n}.${e}`); if (!r.ok) return;
      buffers[n] = await ctx.decodeAudioData(await r.arrayBuffer());
    } catch {}
  }));
  readyDone();
}

// The first tap/key anywhere unlocks audio (browsers refuse sound before that)
export function unlockSound() {
  if (!ctx) return Promise.resolve(); unlocked = true;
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

// play("pop")  /  play("latch", { intro: true })  /  play("ambience", { intro: true, delay: 0.2 })
// For now only the door sounds are allowed (everything else is muted)
const ALLOWED = new Set(["latch", "creak", "door"]);
export function play(name, opt = {}) {
  if (!ALLOWED.has(name)) return null;
  if (muted || !ctx || !buffers[name] || document.hidden || ctx.state !== "running") return null;
  const now = ctx.currentTime;
  if (playing[name] && playing[name].until > now) return null;                 // never stack the same sound on itself
  const src = ctx.createBufferSource(); src.buffer = buffers[name]; if (opt.rate) src.playbackRate.value = opt.rate;
  const g = ctx.createGain(); g.gain.value = (opt.intro ? 1 : UI_GAIN) * (opt.gain ?? 1);
  src.connect(g).connect(master);
  const at = now + (opt.delay || 0); src.start(at);
  const dur = buffers[name].duration / (opt.rate || 1);
  playing[name] = { until: at + dur, g, src };
  if (opt.tap && /Android/i.test(navigator.userAgent) && navigator.vibrate) { try { navigator.vibrate(10); } catch {} }   // tiny buzz on taps that have a sound
  return src;
}
export function stopAllSounds(fade = 0.15) {
  if (!ctx) return; const t = ctx.currentTime;
  Object.values(playing).forEach((p) => { try { p.g.gain.cancelScheduledValues(t); p.g.gain.setValueAtTime(p.g.gain.value, t); p.g.gain.linearRampToValueAtTime(0, t + fade); p.src.stop(t + fade + 0.02); } catch {} });
}
export const sfx = {                       // the UI sounds, by event
  stepIn: () => play("stepin", { tap: true }), heart: () => play("pop", { tap: true }), compare: (on) => play("tick", { tap: true, rate: on ? 1 : 0.85 }),
  chip: () => play("click"), micStart: () => play("micOn", { tap: true }), micStop: () => play("micOff"), voiceResult: () => play("voice"),
  reveal: () => play("shimmer"), verifyTick: () => play("tick", { rate: 1.15 }), success: () => play("success"), bell: () => play("bell"), error: () => play("error"),
};
