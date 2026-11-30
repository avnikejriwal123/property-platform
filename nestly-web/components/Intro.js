"use client";
// "Welcome home" intro: carved haveli doors swing open onto a sunlit courtyard (aangan), then fade into the homepage.
// Pure inline SVG + CSS + the Web Animations API. No video, no libraries.
//
// Modes (decided by a tiny script in <head> that sets <html data-intro="...">, so there is no flash of the page):
//   full  = first visit in this browser session (about 2.8 s)      short = returning visitor, new session (0.8 s)
//   none  = same session / deep link                              ?intro=1 always forces "full"
// Prefers-reduced-motion: the whole intro becomes a 300 ms fade.
import { useEffect, useRef } from "react";

const BRASS = "#C9A24B", WOOD = "#6B4331", WOOD2 = "#7C4F3A", CARVE = "#A56F52";

// one door leaf (side = "l" | "r"): arched outer corner, carved panels, brass studs, ring handle
function Leaf({ side }) {
  const l = side === "l";
  const body = l ? "M0 310V100A100 100 0 0 1 100 0V310Z" : "M100 310V100A100 100 0 0 0 0 0V310Z";
  const studs = [];
  for (let y = 30; y <= 290; y += 32) for (const x of [10, 90]) studs.push(<circle key={x + "-" + y} cx={x} cy={y} r="2.6" fill={BRASS} />);
  const x0 = l ? 14 : 8;
  return (
    <svg viewBox="0 0 100 310" preserveAspectRatio="none" className={"leaf " + side} aria-hidden="true">
      <path d={body} fill={WOOD} />
      <rect x={x0} y="130" width="78" height="70" rx="6" fill={WOOD2} stroke={CARVE} strokeWidth="1.4" />
      <rect x={x0} y="212" width="78" height="84" rx="6" fill={WOOD2} stroke={CARVE} strokeWidth="1.4" />
      <path d={l ? "M14 118A74 74 0 0 1 88 44V118Z" : "M92 118A74 74 0 0 0 18 44V118Z"} fill={WOOD2} stroke={CARVE} strokeWidth="1.4" />
      <path d={`M${x0 + 39} 142l22 23-22 23-22-23z`} fill="none" stroke={CARVE} strokeWidth="1.6" />
      <path d={`M${x0 + 39} 232l20 22-20 22-20-22z`} fill="none" stroke={CARVE} strokeWidth="1.6" />
      <circle cx={l ? 88 : 12} cy="190" r="5" fill="none" stroke={BRASS} strokeWidth="2.2" />
      {studs}
    </svg>
  );
}

function Toran() {
  const beads = [], leaves = [];
  for (let i = 0; i <= 14; i++) {
    const t = i / 14, x = 70 + t * 260, y = 128 + Math.sin(t * Math.PI) * 26;
    beads.push(<circle key={"b" + i} cx={x} cy={y} r="5.2" fill={i % 2 ? "#F0B13E" : "#E58A2B"} />);
    if (i % 2 === 0 && i > 0 && i < 14) leaves.push(<path key={"l" + i} d={`M${x - 5} ${y + 4}q5 24 10 0z`} fill="#7E9470" />, <circle key={"d" + i} cx={x} cy={y + 30} r="4" fill="#F0B13E" />);
  }
  return (
    <svg className="toran" viewBox="0 0 400 200" aria-hidden="true">
      <path d={`M70 128Q200 ${128 + 52} 330 128`} fill="none" stroke="#7E9470" strokeWidth="2" />
      {leaves}{beads}
    </svg>
  );
}

function Courtyard() {
  const petals = Array.from({ length: 12 }, (_, i) => <ellipse key={i} cx="165" cy="448" rx="8" ry="26" fill="none" stroke="#C4704F" strokeWidth="1.2" opacity=".55" transform={`rotate(${i * 30} 165 448) translate(0 -10)`} />);
  return (
    <>
      <svg className="L far" viewBox="0 0 400 500" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs>
          <radialGradient id="sun" cx="50%" cy="38%" r="70%"><stop offset="0" stopColor="#FFF1CC" /><stop offset=".55" stopColor="#F6E3BE" /><stop offset="1" stopColor="#EADFCF" /></radialGradient>
          <linearGradient id="flr" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#EBDBBE" /><stop offset="1" stopColor="#DDC9A5" /></linearGradient>
        </defs>
        <rect width="400" height="500" fill="url(#sun)" />
        <rect y="150" width="400" height="190" fill="#E8D8BC" />
        {[0, 1, 2].map((i) => <path key={i} d={`M${40 + i * 120} 340V232a40 40 0 0 1 80 0V340Z`} fill={i === 1 ? "#D2B88F" : "#DCC7A3"} />)}
        <path d="M0 340h400v160H0z" fill="url(#flr)" />
        <ellipse cx="165" cy="448" rx="105" ry="26" fill="none" stroke="#C4704F" strokeWidth="1.4" opacity=".5" />
        <ellipse cx="165" cy="448" rx="68" ry="17" fill="none" stroke="#8A9A7B" strokeWidth="1.4" opacity=".7" />
        <ellipse cx="165" cy="448" rx="30" ry="8" fill="#C4704F" opacity=".18" />
        {petals}
        {[-125, -95, 95, 125].map((dx) => <circle key={dx} cx={165 + dx} cy="450" r="2.6" fill="#C4704F" opacity=".6" />)}
        <rect x="262" y="414" width="64" height="26" rx="3" fill="#C98F6B" /><rect x="258" y="408" width="72" height="8" rx="3" fill="#D8A27C" />
        <path d="M280 408h30l-4-22h-22z" fill="#B65D3E" />
        {[[-16, -2, 8], [-8, -10, 9], [4, -14, 9], [14, -8, 8], [-14, -14, 7], [0, -22, 8], [12, -20, 7], [20, -2, 7], [-20, -8, 6]].map(([dx, dy, r], i) => <circle key={i} cx={295 + dx} cy={374 + dy} r={r} fill={i % 2 ? "#7E9470" : "#8A9A7B"} />)}
        <path d="M295 386V366" stroke="#6E8262" strokeWidth="2" />
      </svg>
      <svg className="L mid" viewBox="0 0 400 500" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <path d="M-10 500V200a70 70 0 0 1 140 0V500Z" fill="#B8977A" opacity=".45" />
        <path d="M270 500V200a70 70 0 0 1 140 0V500Z" fill="#B8977A" opacity=".45" />
      </svg>
      <svg className="L rays" viewBox="0 0 400 500" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <path d="M120 0L250 0 330 500 60 500Z" fill="#FFE9B0" opacity=".34" /><path d="M200 0L280 0 400 500 250 500Z" fill="#FFE9B0" opacity=".2" />
      </svg>
    </>
  );
}

export default function Intro() {
  const root = useRef(null);
  useEffect(() => {
    const html = document.documentElement, mode = html.dataset.intro || html.dataset.introMode;   // (the 2nd value covers React dev double-run)
    html.dataset.introMode = mode || "";
    const finish = () => { performance.mark("intro-none"); html.removeAttribute("data-intro"); html.classList.remove("intro-wait", "intro-on"); delete html.dataset.introMode; };
    if (!mode || mode === "none") { finish(); return; }
    try { sessionStorage.setItem("aangan_intro_seen", "1"); localStorage.setItem("aangan_visited", "1"); } catch {}
    const el = root.current, q = (s) => el.querySelector(s);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const E = "cubic-bezier(.22,.61,.36,1)";
    const anims = []; let ended = false, timer = null;
    const go = (node, kf, opt) => { const a = node.animate(kf, { fill: "forwards", easing: E, ...opt }); anims.push(a); return a; };
    html.classList.add("intro-wait", "intro-on");
    performance.mark("intro-start:" + mode);       // (lets us measure the intro length)
    html.removeAttribute("data-intro");                        // our own overlay now covers the page

    function leave(ms = 600) {                                  // fade the overlay away and reveal the homepage
      if (ended) return; ended = true;
      html.classList.remove("intro-wait");
      const a = el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: ms, easing: E, fill: "forwards" });
      let done = false;
      const end = () => {
        if (done) return; done = true;
        html.classList.remove("intro-on"); delete html.dataset.introMode; performance.mark("intro-end");
        const si = document.querySelector(".searchbar input");
        if (si && !window.matchMedia("(pointer: coarse)").matches) si.focus({ preventScroll: true });   // (touch phones: no keyboard pop-up)
      };
      a.onfinish = end; setTimeout(end, ms + 120);                // the timer is a safety net if the browser pauses animations
    }
    function skip() { if (ended) return; anims.forEach((a) => a.cancel()); clearTimeout(timer); leave(reduce ? 300 : 200); }
    const onKey = (e) => { if (["Enter", "Escape", " "].includes(e.key)) { e.preventDefault(); skip(); } };
    window.addEventListener("pointerdown", skip, { once: true }); window.addEventListener("keydown", onKey);

    if (reduce) { el.classList.add("reduce"); leave(300); }
    else if (mode === "short") {
      go(q(".leaf.l"), [{ transform: "rotateY(0)" }, { transform: "rotateY(98deg)" }], { duration: 450 });
      go(q(".leaf.r"), [{ transform: "rotateY(0)" }, { transform: "rotateY(-98deg)" }], { duration: 450 });
      go(q(".plate"), [{ opacity: 1 }, { opacity: 0 }], { duration: 200 });
      timer = setTimeout(() => leave(350), 450);
    } else {
      // 0 - 0.5 s  the doors fade in
      go(q(".doorwrap"), [{ opacity: 0, transform: "translateY(10px)" }, { opacity: 1, transform: "none" }], { duration: 500 });
      // 0.5 - 1.4 s  the doors swing inward, sunlight spills through
      go(q(".leaf.l"), [{ transform: "rotateY(0)" }, { transform: "rotateY(100deg)" }], { duration: 900, delay: 500 });
      go(q(".leaf.r"), [{ transform: "rotateY(0)" }, { transform: "rotateY(-100deg)" }], { duration: 900, delay: 500 });
      go(q(".plate"), [{ opacity: 1 }, { opacity: 0 }], { duration: 300, delay: 500 });
      go(q(".rays"), [{ opacity: 0 }, { opacity: 1 }], { duration: 900, delay: 500 });
      // 1.4 - 2.2 s  move forward through the doorway; three layers move at different speeds (parallax)
      go(q(".doorwrap"), [{ transform: "scale(1)", opacity: 1 }, { transform: "scale(3.4)", opacity: 0.0 }], { duration: 800, delay: 1400, composite: "replace" });
      go(q(".mid"), [{ transform: "scale(1)" }, { transform: "scale(1.9)" }], { duration: 800, delay: 1400 });
      go(q(".far"), [{ transform: "scale(1)" }, { transform: "scale(1.3)" }], { duration: 800, delay: 1400 });
      go(q(".rays"), [{ transform: "scale(1)" }, { transform: "scale(1.6)" }], { duration: 800, delay: 1400 });
      // 2.2 - 2.8 s  fade into the homepage (if the data is slow, hold calmly on the courtyard with a soft loader)
      timer = setTimeout(() => {
        const ready = () => window.__aanganHomes === true;
        if (ready()) return leave(600);
        q(".intro-loader").classList.add("on");
        const t0 = Date.now(), iv = setInterval(() => { if (ready() || Date.now() - t0 > 8000) { clearInterval(iv); leave(600); } }, 100);
      }, 2200);
    }
    return () => { window.removeEventListener("pointerdown", skip); window.removeEventListener("keydown", onKey); clearTimeout(timer); };
  }, []);

  return (
    <div className="intro" ref={root}>
      <div className="intro-stage" aria-hidden="true">
        <Courtyard />
        <div className="doorwrap">
          <svg className="wall" viewBox="0 0 400 500" preserveAspectRatio="xMidYMid slice"><path fillRule="evenodd" d="M-200 -200H600V700H-200ZM100 440V230a100 100 0 0 1 200 0V440Z" fill="#EADFCF" /><path d="M96 440V230a104 104 0 0 1 208 0V440" fill="none" stroke="#B99A76" strokeWidth="6" /></svg>
          <div className="leaves"><Leaf side="l" /><Leaf side="r" /></div>
          <div className="plate"><b>Aangan</b><span>Step in before you move in</span></div>
          <Toran />
        </div>
        <div className="intro-loader"><i /><i /><i /></div>
      </div>
      <button className="intro-skip" onClick={(e) => { e.stopPropagation(); window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })); }}>Skip</button>
    </div>
  );
}
