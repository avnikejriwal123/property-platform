"use client";
// "Welcome home" intro (about 5 seconds): carved haveli doors swing open slowly onto a sunlit courtyard (aangan), then fade into the homepage.
//
// How it stays smooth:
//  - the art is PRE-RENDERED to small WebP layers (public/intro, made by tools/intro-layers.mjs): no detailed vectors are redrawn per frame
//  - ONLY transform and opacity are animated (one GSAP master timeline); will-change is on only while it plays
//  - before anything moves we wait (max 800 ms) for fonts and decode all the images, so nothing pops in
//  - the listing grid is built only once the doors are open (Browse waits for the "aangan:intro-open" event)
//
// Modes (set before first paint by the little script in <head>, <html data-intro="...">):
//   full  = every visit to the homepage: closed doors + a "Step in" nameplate. Tap "Step in" = full intro WITH sound (the doors wait for the tap)
//   short = returning visitor, new session: a 0.8 s silent door-open      none = same session / deep link      ?intro=1 forces full
// prefers-reduced-motion: the intro becomes a 300 ms fade.
import { useEffect, useRef } from "react";
import { preloadSounds, unlockSound, soundReady, play, startCreak, startCourtyard, stopAllSounds } from "@/lib/sound";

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
    let early = false, gs = null, tl = null, loops = [], started = false, ended = false, gate = null, sound = false, dead = false, creak = null, yard = null;

    function end() {
      if (ended) return; ended = true;
      clearTimeout(gate); loops.forEach((t) => t && t.kill());
      if (gs) gs.set(qa(".L, .doorwrap, .leaf, .plate, .toran, .dust, .tod"), { clearProps: "willChange" });    // will-change only while animating
      html.classList.remove("intro-wait", "intro-on"); delete html.dataset.introMode;
      performance.mark("intro-end");
      window.dispatchEvent(new Event("aangan:intro-open"));
      const si = document.querySelector(".searchbar input");
      if (si && !window.matchMedia("(pointer: coarse)").matches) si.focus({ preventScroll: true });   // (on touch phones: no keyboard pop-up)
    }
    function fadeOut(ms) {            // simple fade (reduced motion, skip)
      html.classList.remove("intro-wait"); window.dispatchEvent(new Event("aangan:intro-open"));
      const a = el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: ms, easing: "ease-out", fill: "forwards" });
      a.onfinish = end; setTimeout(end, ms + 120);
    }
    function skip() {
      if (ended) return; stopAllSounds(0.2);
      if (tl) tl.kill(); clearTimeout(gate);
      if (gs) { gs.to(el, { opacity: 0, duration: 0.2, ease: "power1.out", onComplete: end }); html.classList.remove("intro-wait"); window.dispatchEvent(new Event("aangan:intro-open")); setTimeout(end, 400); }
      else fadeOut(200);
    }

    // ---- the one master timeline ----
    function build() {
      const L = q(".leaf.l"), R = q(".leaf.r"), doorwrap = q(".doorwrap"), mid = q(".mid"), far = q(".far"), rays = q(".rays"), plate = q(".plate"), hint = q(".intro-hint"), latch = q(".latch"), dust = q(".dust"), toran = q(".toran"), glint = q(".glint"), skipBtn = q(".intro-skip"), diya = q(".diya"), tod = q(".tod");
      gs.set([L, R, doorwrap, mid, far, rays, plate, dust, tod], { willChange: "transform, opacity" });
      tl = gs.timeline({ defaults: { ease: "power2.inOut" }, onComplete: end, onUpdate: () => {
        // the creak follows the speed of the doors: louder while they move fast, fading as they settle
        if (!creak) return; const a = Math.abs(gs.getProperty(L, "rotationY")), t = tl.time(), dt = Math.max(0.001, t - (build.t || t));
        const v = Math.abs(a - (build.a ?? a)) / dt; build.a = a; build.t = t; build.v = (build.v || 0) * 0.7 + v * 0.3; creak.level(build.v / 70);
      } });
      // 0.0 - 0.8  the closed door fades in; the toran sways; a slow glint sweeps across the nameplate; Skip appears at 0.5
      tl.fromTo(doorwrap, { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.8, ease: "power2.out" }, 0)
        .fromTo(plate, { opacity: 0 }, { opacity: 1, duration: 0.7, ease: "power2.out" }, 0.1)
        .fromTo(glint, { xPercent: -140 }, { xPercent: 260, duration: 1.4, ease: "sine.inOut" }, 0.3)
        .to(skipBtn, { opacity: 1, duration: 0.3 }, 0.5);
      if (diya) tl.fromTo(diya, { opacity: 0 }, { opacity: 1, duration: 0.6 }, 0.3);
      tl.addLabel("gate", 0.8).call(() => { tl.pause(); armGate(); }, null, 0.8);
      if (mode === "short") return;                                    // (the short version has its own tiny timeline, see run())
      // 0.8 - 1.4  the latch lifts with a small jiggle, and clicks
      tl.call(() => sound && play("latch", { intro: true, gain: 0.9 }), null, 0.85)
        .to(latch, { y: -8, rotation: -18, duration: 0.2, ease: "power2.out" }, 0.85)
        .to(latch, { rotation: -8, duration: 0.07, yoyo: true, repeat: 3, ease: "sine.inOut" }, 1.05)
        .to(hint, { opacity: 0, duration: 0.2 }, 0.8).to(plate, { opacity: 0, scale: 0.97, duration: 0.4, ease: "power1.out" }, 1.0)
        .to(latch, { opacity: 0, duration: 0.25 }, 1.15);
      // 1.4 - 3.4  the doors open SLOWLY, like heavy old wood: hesitate, a tiny catch a third of the way, a smooth swing, a soft settle
      const T = 1.4, door = (node, sgn) => {
        const steps = [[4, 0.25, "power1.in"], [6, 0.2, "none"], [30, 0.4, "power1.out"], [29, 0.1, "sine.inOut"], [94, 0.8, "power2.inOut"], [100, 0.25, "sine.out"]];   // hesitate, a tiny catch a third of the way, smooth swing, soft settle
        let at = T; steps.forEach(([deg, dur, ease]) => { tl.to(node, { rotationY: sgn * deg, duration: dur, ease }, at); at += dur; });
      };
      door(L, 1); door(R, -1);
      tl.call(() => { if (sound) { creak = startCreak(2.0); } }, null, T)
        .call(() => { if (sound) play("thud", { intro: true, gain: 0.8, rate: 0.8 }); creak && creak.stop(0.5); }, null, 3.3)
        .to(rays, { opacity: 1, scale: 1.08, duration: 2.0, ease: "sine.inOut" }, T)              // light spreads through the gap as they open
        .to(dust, { opacity: 1, duration: 0.8, ease: "sine.out" }, 2.6)
        .call(() => window.dispatchEvent(new Event("aangan:intro-open")), null, 3.4);           // doors are open: now the page behind may build its grid
      // 3.0 - 4.4  we glide into the sunlit courtyard (slow zoom); birdsong rises
      const C = 3.0;
      tl.call(() => { if (sound) yard = startCourtyard(0.55, 1.4); }, null, C)
        .to(doorwrap, { scale: 3.4, duration: 1.4 }, C).to(doorwrap, { opacity: 0, duration: 0.5, ease: "power1.in" }, C + 0.9)
        .to(mid, { scale: 1.9, duration: 1.4 }, C).to(far, { scale: 1.3, duration: 1.4 }, C).to(rays, { scale: 1.7, duration: 1.4 }, C).to(dust, { scale: 1.6, duration: 1.4 }, C);
      // if the data is slow, hold calmly on the courtyard with a soft loader
      tl.call(() => {
        if (window.__aanganHomes === true) return;
        tl.pause(); q(".intro-loader").classList.add("on");
        const t0 = Date.now(), iv = setInterval(() => { if (window.__aanganHomes === true || Date.now() - t0 > 8000) { clearInterval(iv); q(".intro-loader").classList.remove("on"); tl.resume(); } }, 100);
      }, null, 4.3);
      // 4.4 - 5.2  the courtyard cross-fades into the homepage while the search bar appears and the cards rise
      tl.call(() => { html.classList.remove("intro-wait"); yard && yard.fadeOut(3); }, null, 4.4)
        .to(el, { opacity: 0, duration: 0.8, ease: "sine.inOut" }, 4.4);
      // small loops on separate layers: the toran sways, the dust floats, the diya flickers
      loops.push(gs.to(toran, { rotation: 1.4, duration: 1.4, yoyo: true, repeat: -1, ease: "sine.inOut", transformOrigin: "50% 0" }));
      qa(".dust i").forEach((d, i) => loops.push(gs.to(d, { y: -34 - (i % 4) * 10, x: (i % 2 ? 1 : -1) * (8 + (i % 3) * 4), opacity: 0.35, duration: 2.4 + (i % 5) * 0.4, yoyo: true, repeat: -1, ease: "sine.inOut" })));
      if (diya) loops.push(gs.to(q(".diya .flame"), { scale: 1.12, opacity: 0.85, duration: 0.45, yoyo: true, repeat: -1, ease: "sine.inOut", transformOrigin: "50% 100%" }));
      window.__aanganIntro = { tl };                                    // (so the timeline can be inspected / scrubbed in testing)
    }

    function armGate() {              // the doors wait, closed, for the "Step in" tap (browsers only allow sound after a tap). Skip is always there.
      if (started || ended) return;
      gs.to(q(".intro-hint"), { opacity: 1, duration: 0.5 }); el.classList.add("gate"); el.dataset.ready = "1";
      if (early) enter();             // the visitor already tapped while the door was still fading in
    }
    function run(withSound) {
      if (started || ended) return; started = true; sound = withSound; clearTimeout(gate); el.classList.remove("gate");
      performance.mark("intro-go"); gs.killTweensOf([q(".intro-hint")]);
      tl.play();
    }

    const watchdog = setTimeout(() => { if (!started && !ended && !el.classList.contains("gate")) fadeOut(300); }, 7000);   // something stalled: show the page rather than a blank screen
    (async () => {
      if (reduce) { el.classList.add("reduce"); fadeOut(300); return; }
      if (mode === "full") preloadSounds();                                   // fetch + decode the sounds while the doors wait
      gs = await loadGsap(); if (ended || dead) return;
      if (!gs) { fadeOut(300); return; }
      await Promise.race([Promise.all([document.fonts ? document.fonts.ready : null, ...qa("img").map((i) => i.decode().catch(() => {}))]), new Promise((r) => setTimeout(r, 800))]);   // no pop-in
      if (ended || dead) return;
      if (mode === "short") {
        const L = q(".leaf.l"), R = q(".leaf.r"), rays = q(".rays"), plate = q(".plate");
        started = true; performance.mark("intro-go");
        tl = gs.timeline({ onComplete: end }).set(q(".doorwrap"), { opacity: 1, y: 0 }, 0).to(L, { rotationY: 98, duration: 0.45, ease: "power2.out" }, 0).to(R, { rotationY: -98, duration: 0.45, ease: "power2.out" }, 0)
          .to(plate, { opacity: 0, duration: 0.2 }, 0).to(rays, { opacity: 1, duration: 0.4 }, 0).to(q(".intro-skip"), { opacity: 1, duration: 0.2 }, 0)
          .call(() => { html.classList.remove("intro-wait"); window.dispatchEvent(new Event("aangan:intro-open")); }, null, 0.3).to(el, { opacity: 0, duration: 0.35, ease: "sine.inOut" }, 0.45);
        return;
      }
      build(); tl.play(0);
    })();

    let lastTap = 0, tapTimer = null;
    const enter = async () => {
      if (started || ended) return;
      if (!gs || !el.classList.contains("gate")) { early = true; unlockSound(); return; }   // tapped a little early: start as soon as the door is ready
      early = false;
      await unlockSound();                                                   // the tap unlocks audio (browser rule)
      await Promise.race([soundReady(), new Promise((r) => setTimeout(r, 600))]);
      run(true);
    };
    const knock = async () => {                                              // little easter egg: double-tap the closed door
      await unlockSound();
      play("tok", { intro: true, rate: 0.8, gain: 0.9, allowOverlap: true }); play("tok", { intro: true, rate: 0.72, gain: 0.8, delay: 0.24, allowOverlap: true });
      gs && gs.fromTo(q(".doorwrap"), { x: 0 }, { x: 3, duration: 0.05, yoyo: true, repeat: 3, ease: "sine.inOut", clearProps: "x" });
    };
    const onDown = (e) => {
      if (e.target.closest(".intro-skip") || e.target.closest(".plate")) return;
      if (started) { skip(); return; }
      if (ended) return;
      const now = Date.now();
      if (now - lastTap < 320) { clearTimeout(tapTimer); lastTap = 0; knock(); }
      else { lastTap = now; clearTimeout(tapTimer); tapTimer = setTimeout(enter, 320); }
    };
    const onKey = (e) => {
      if (e.key === "Escape") { skip(); return; }
      if ((e.key === "Enter" || e.key === " ") && !e.target.closest?.(".intro-skip, .plate")) { e.preventDefault(); started ? skip() : enter(); }
    };
    el.addEventListener("pointerdown", onDown); window.addEventListener("keydown", onKey);
    el.__enter = enter; el.__skip = skip;
    return () => { dead = true; el.removeEventListener("pointerdown", onDown); window.removeEventListener("keydown", onKey); clearTimeout(gate); clearTimeout(tapTimer); clearTimeout(watchdog); };
  }, []);

  const name = typeof window !== "undefined" ? (() => { try { return localStorage.getItem("aangan_name") || ""; } catch { return ""; } })() : "";
  return (
    <div className="intro" ref={root}>
      <div className="intro-stage">
        <div className="layers" aria-hidden="true">
          {layer("far", "L far")}{layer("mid", "L mid")}{layer("rays", "L rays")}<div className="tod" />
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
          <b>Aangan</b><span suppressHydrationWarning>{name ? `Welcome back, ${name}` : "Step in before you move in"}</span><em>Step in</em><i className="glint" />
          <svg className="diya" viewBox="0 0 40 40" aria-hidden="true"><path className="flame" d="M20 6c4 6 6 9 6 12a6 6 0 0 1-12 0c0-3 2-6 6-12z" fill="#FFB02E" /><path d="M8 26h24c0 6-5 9-12 9S8 32 8 26z" fill="#9A4A2B" /></svg>
        </button>
        <p className="intro-hint" aria-hidden="true">Tap “Step in” to open the doors</p>
      </div>
      <button className="intro-skip" onClick={(e) => { e.stopPropagation(); root.current.__skip && root.current.__skip(); }}>Skip</button>
    </div>
  );
}
