"use client";
// "Welcome home" intro: carved haveli doors swing open onto a sunlit courtyard (aangan), then fade into the homepage.
//
// How it stays smooth:
//  - the art is PRE-RENDERED to small WebP layers (public/intro, made by tools/intro-layers.mjs): no detailed vectors are redrawn per frame
//  - ONLY transform and opacity are animated (one GSAP master timeline); will-change is on only while it plays
//  - before anything moves we wait (max 800 ms) for fonts and decode all the images, so nothing pops in
//  - the listing grid is built only once the doors are open (Browse waits for the "aangan:intro-open" event)
//
// Modes (set before first paint by the little script in <head>, <html data-intro="...">):
//   full  = first visit this session: closed doors + a "Step in" nameplate. Tap = full intro WITH sound; no tap in 3 s = opens silently
//   short = returning visitor, new session: a 0.8 s silent door-open      none = same session / deep link      ?intro=1 forces full
// prefers-reduced-motion: the intro becomes a 300 ms fade.
import { useEffect, useRef } from "react";
import { preloadSounds, unlockSound, soundReady, play, stopAllSounds } from "@/lib/sound";

const layer = (n, cls) => <img className={cls} src={`/intro/${n}-1x.webp`} srcSet={`/intro/${n}-1x.webp 1x, /intro/${n}-2x.webp 2x`} alt="" decoding="async" draggable="false" />;
const DUST = Array.from({ length: 12 }, (_, i) => ({ x: 30 + ((i * 37) % 44), y: 40 + ((i * 53) % 40), s: 3 + (i % 3) * 1.5 }));

function loadGsap() {
  return new Promise((res) => {
    if (window.gsap) return res(window.gsap);
    const t0 = Date.now(), iv = setInterval(() => { if (window.gsap) { clearInterval(iv); res(window.gsap); } else if (Date.now() - t0 > 2000) { clearInterval(iv); res(null); } }, 20);
  });
}

export default function Intro() {
  const root = useRef(null);
  useEffect(() => {
    const html = document.documentElement, mode = html.dataset.intro || html.dataset.introMode;   // (2nd value covers React dev double-run)
    html.dataset.introMode = mode || "";
    const finishNone = () => { html.removeAttribute("data-intro"); html.classList.remove("intro-wait", "intro-on"); delete html.dataset.introMode; window.dispatchEvent(new Event("aangan:intro-open")); };
    if (!mode || mode === "none") { finishNone(); return; }
    html.classList.add("intro-wait", "intro-on"); html.removeAttribute("data-intro");   // our own overlay now covers the page
    performance.mark("intro-start:" + mode);

    const el = root.current, q = (s) => el.querySelector(s), qa = (s) => [...el.querySelectorAll(s)];
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let gs = null, tl = null, sway = null, started = false, ended = false, gate = null, sound = false, dead = false;
    const tweens = [];

    function end() {
      if (ended) return; ended = true;
      clearTimeout(gate); tweens.forEach((t) => t && t.kill()); sway && sway.kill();
      if (gs) gs.set(qa(".L, .doorwrap, .leaf, .plate, .toran, .dust"), { clearProps: "willChange" });    // will-change only while animating
      html.classList.remove("intro-wait", "intro-on"); delete html.dataset.introMode;
      performance.mark("intro-end");
      window.dispatchEvent(new Event("aangan:intro-open"));
      const si = document.querySelector(".searchbar input");
      if (si && !window.matchMedia("(pointer: coarse)").matches) si.focus({ preventScroll: true });   // (on touch phones: no keyboard pop-up)
    }
    function fadeOut(ms) {            // simple fade (reduced motion, skip)
      html.classList.remove("intro-wait"); window.dispatchEvent(new Event("aangan:intro-open"));
      const a = el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: ms, easing: "ease-out", fill: "forwards" });
      a.onfinish = end; setTimeout(end, ms + 120);                // (timer = safety net if the browser pauses animations)
    }
    function skip() {
      if (ended) return; stopAllSounds(0.2);
      if (tl) tl.kill(); clearTimeout(gate);
      if (gs) { gs.to(el, { opacity: 0, duration: 0.2, ease: "power1.out", onComplete: end }); html.classList.remove("intro-wait"); window.dispatchEvent(new Event("aangan:intro-open")); setTimeout(end, 400); }
      else fadeOut(200);
    }

    function run(withSound) {
      if (started || ended) return; started = true; sound = withSound; clearTimeout(gate);
      performance.mark("intro-go");
      const L = q(".leaf.l"), R = q(".leaf.r"), doorwrap = q(".doorwrap"), mid = q(".mid"), far = q(".far"), rays = q(".rays"), plate = q(".plate"), hint = q(".intro-hint"), latch = q(".latch"), dust = q(".dust"), toran = q(".toran");
      gs.set([L, R, doorwrap, mid, far, rays, plate, dust], { willChange: "transform, opacity" });
      gs.killTweensOf([hint, plate, latch]);
      const S = (n, o) => { if (sound) play(n, { intro: true, ...o }); };
      tl = gs.timeline({ defaults: { ease: "power2.inOut" }, onComplete: end });
      if (mode === "short") {
        tl.to(L, { rotationY: 98, duration: 0.45, ease: "power2.out" }, 0).to(R, { rotationY: -98, duration: 0.45, ease: "power2.out" }, 0)
          .to(plate, { opacity: 0, duration: 0.2 }, 0).to(rays, { opacity: 1, duration: 0.4 }, 0)
          .call(() => { html.classList.remove("intro-wait"); window.dispatchEvent(new Event("aangan:intro-open")); }, null, 0.3)
          .to(el, { opacity: 0, duration: 0.35, ease: "sine.inOut" }, 0.45);
        return;
      }
      // anticipation: the latch lifts with a tiny jiggle
      tl.call(() => S("latch"), null, 0)
        .to(latch, { y: -8, rotation: -18, duration: 0.14, ease: "power2.out" }, 0)
        .to(latch, { rotation: -8, duration: 0.05, yoyo: true, repeat: 3, ease: "sine.inOut" }, 0.14)
        .to(hint, { opacity: 0, duration: 0.15 }, 0).to(latch, { opacity: 0, duration: 0.25, ease: "power1.out" }, 0.4).to(plate, { opacity: 0, scale: 0.97, duration: 0.3, ease: "power1.out" }, 0.18);
      // the doors swing open with a soft ease, then settle (no bounce)
      tl.call(() => { S("creak"); S("door", { gain: 0.55, delay: 0.1 }); }, null, 0.3)
        .to(L, { rotationY: 96, duration: 1.0 }, 0.3).to(L, { rotationY: 100, duration: 0.3, ease: "sine.out" }, ">")
        .to(R, { rotationY: -96, duration: 1.0 }, 0.3).to(R, { rotationY: -100, duration: 0.3, ease: "sine.out" }, "<-0.3");
      // sunlight blooms as the doors part; dust specks drift in the light
      tl.to(rays, { opacity: 1, scale: 1.08, duration: 1.1, ease: "sine.out" }, 0.4).to(dust, { opacity: 1, duration: 0.6, ease: "sine.out" }, 0.6);
      // the camera glides forward (slow start, glide, slow finish); layers move at different speeds
      const cam = 1.25;
      tl.call(() => S("whoosh"), null, cam - 0.15)
        .call(() => window.dispatchEvent(new Event("aangan:intro-open")), null, cam - 0.1)       // doors are open: now the page behind may build its grid
        .to(doorwrap, { scale: 3.4, duration: 1.0 }, cam).to(doorwrap, { opacity: 0, duration: 0.35, ease: "power1.in" }, cam + 0.65)
        .to(mid, { scale: 1.9, duration: 1.0 }, cam).to(far, { scale: 1.3, duration: 1.0 }, cam).to(rays, { scale: 1.7, duration: 1.0 }, cam).to(dust, { scale: 1.6, duration: 1.0 }, cam);
      // if the data is slow, hold calmly on the courtyard with a soft loader
      tl.call(() => {
        if (window.__aanganHomes === true) return;
        tl.pause(); q(".intro-loader").classList.add("on");
        const t0 = Date.now(), iv = setInterval(() => { if (window.__aanganHomes === true || Date.now() - t0 > 8000) { clearInterval(iv); q(".intro-loader").classList.remove("on"); tl.resume(); } }, 100);
      }, null, cam + 0.7);
      // the courtyard cross-fades into the homepage while the listing cards rise in
      tl.call(() => { html.classList.remove("intro-wait"); S("ambience"); }, null, cam + 0.8)
        .to(el, { opacity: 0, duration: 0.6, ease: "sine.inOut" }, cam + 0.8);
      // small separate layers that loop while the intro plays: the toran sways, the dust floats
      sway = gs.to(toran, { rotation: 1.4, duration: 1.2, yoyo: true, repeat: -1, ease: "sine.inOut", transformOrigin: "50% 0" });
      qa(".dust i").forEach((d, i) => tweens.push(gs.to(d, { y: -34 - (i % 4) * 10, x: (i % 2 ? 1 : -1) * (8 + (i % 3) * 4), opacity: 0.35, duration: 2.2 + (i % 5) * 0.4, yoyo: true, repeat: -1, ease: "sine.inOut" })));
    }

    (async () => {
      if (reduce) { el.classList.add("reduce"); fadeOut(300); return; }
      if (mode === "full") preloadSounds();                                   // fetch + decode the sounds while the doors wait
      gs = await loadGsap(); if (ended || dead) return;
      if (!gs) { fadeOut(300); return; }
      // no pop-in: wait (max 800 ms) for fonts and decode every image first
      const imgs = qa("img");
      await Promise.race([Promise.all([document.fonts ? document.fonts.ready : null, ...imgs.map((i) => i.decode().catch(() => {}))]), new Promise((r) => setTimeout(r, 800))]);
      if (ended || dead) return;
      gs.to(q(".doorwrap"), { opacity: 1, y: 0, duration: 0.5, ease: "power2.out" });
      gs.to(q(".plate"), { opacity: 1, duration: 0.5, ease: "power2.out" });
      if (mode === "short") { run(false); return; }
      // first visit: closed doors wait for a tap ("Step in"); no tap in 3 s = they open on their own, silently
      gs.to(q(".intro-hint"), { opacity: 1, duration: 0.5, delay: 0.4 });
      el.classList.add("gate");
      gate = setTimeout(() => run(false), 3000);
      el.dataset.ready = "1";
    })();

    const enter = async () => {
      if (started || ended || !gs) return;
      const t0 = Date.now(); await unlockSound();                              // the tap unlocks audio (browser rule)
      await Promise.race([soundReady(), new Promise((r) => setTimeout(r, 600))]);
      run(true);
    };
    const onDown = (e) => { if (e.target.closest(".intro-skip")) return; if (!started) { if (el.classList.contains("gate")) enter(); } else skip(); };
    const onKey = (e) => {
      if (e.key === "Escape") { skip(); return; }
      if ((e.key === "Enter" || e.key === " ") && !e.target.closest?.(".intro-skip, .plate")) { e.preventDefault(); started ? skip() : (el.classList.contains("gate") && enter()); }
    };
    el.addEventListener("pointerdown", onDown); window.addEventListener("keydown", onKey);
    el.__enter = enter; el.__skip = skip;
    return () => { dead = true; el.removeEventListener("pointerdown", onDown); window.removeEventListener("keydown", onKey); clearTimeout(gate); };
  }, []);

  return (
    <div className="intro" ref={root}>
      <div className="intro-stage">
        <div className="layers" aria-hidden="true">
          {layer("far", "L far")}{layer("mid", "L mid")}{layer("rays", "L rays")}
          <div className="dust">{DUST.map((d, i) => <i key={i} style={{ left: d.x + "%", top: d.y + "%", width: d.s, height: d.s }} />)}</div>
          <div className="doorwrap">
            {layer("wall", "wall")}
            <div className="leaves">{layer("leaf-l", "leaf l")}{layer("leaf-r", "leaf r")}</div>
            <i className="latch" />
            {layer("toran", "toran")}
          </div>
          <div className="intro-loader"><i /><i /><i /></div>
        </div>
        {/* the nameplate IS the button on first visits: "Step in" */}
        <button className="plate" onClick={(e) => { e.stopPropagation(); root.current.__enter && root.current.__enter(); }} tabIndex={0}>
          <b>Aangan</b><span>Step in before you move in</span><em>Step in</em>
        </button>
        <p className="intro-hint" aria-hidden="true">Tap to enter</p>
      </div>
      <button className="intro-skip" onClick={(e) => { e.stopPropagation(); root.current.__skip && root.current.__skip(); }}>Skip</button>
    </div>
  );
}
