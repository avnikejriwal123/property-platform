// "Step in" transition: the photo grows from where it is (a card, a button) to full screen through the SAME
// arch-doorway shape used in the intro (about 400 ms). Falls back to a normal click when motion is reduced.
const ARCH = "50% 50% 0 0 / 38% 38% 0 0";

export function stepIn(from, bg, onDone) {
  const reduce = typeof window === "undefined" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduce || !from || !from.getBoundingClientRect) { onDone && onDone(); return { dismiss() {} }; }
  const r = from.getBoundingClientRect(), vw = window.innerWidth, vh = window.innerHeight;
  const clone = document.createElement("div");
  clone.className = "stepin";
  Object.assign(clone.style, { position: "fixed", left: r.left + "px", top: r.top + "px", width: r.width + "px", height: r.height + "px", zIndex: 150, pointerEvents: "none", overflow: "hidden",
    background: (bg ? `center / cover no-repeat url("${bg}")` : "var(--c-primary)"), borderRadius: ARCH });
  document.body.appendChild(clone);
  const a = clone.animate([{ left: r.left + "px", top: r.top + "px", width: r.width + "px", height: r.height + "px", borderRadius: ARCH },
    { left: "0px", top: "0px", width: vw + "px", height: vh + "px", borderRadius: "0% 0% 0 0 / 0% 0% 0 0" }], { duration: 600, easing: "cubic-bezier(.65,.05,.36,1)", fill: "forwards" });
  const handle = {
    dismiss() { const f = clone.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 250, fill: "forwards" }); f.onfinish = () => clone.remove(); },
    el: clone,
  };
  a.onfinish = () => { onDone && onDone(); };
  setTimeout(() => clone.isConnected && handle.dismiss(), 5000);     // safety: never leave it on screen
  return handle;
}

// ---- Opening a listing: the card photo grows into the listing page's top photo; Back shrinks it into its card ----
// (The browser View Transitions API froze the page while Next.js was loading the route, so we use the clone morph below:
//  600 ms, power3.inOut-style ease, arch corners flattening as the photo grows.)
const USE_VIEW_TRANSITIONS = false;
const EASE = "cubic-bezier(.65,.05,.36,1)";

export function morphOpen(wrapEl, bgUrl, go) {
  const html = document.documentElement;
  html.classList.add("vt-active"); html.classList.remove("vt-back"); setTimeout(() => html.classList.remove("vt-active"), 3500);   // the page's text rises softly after the photo lands
  if (USE_VIEW_TRANSITIONS && document.startViewTransition) { /* kept for later: see git history */ }
  stepIn(wrapEl, bgUrl, go);
}

// Back: a full-screen copy of the photo shrinks into its card in the list (and the list is at the same scroll position)
export function morphBack(id, restore) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const hero = document.querySelector(".gallery .main"); if (!hero || !hero.src) return;
  const vw = window.innerWidth, vh = window.innerHeight, clone = document.createElement("div");
  clone.className = "stepin";
  Object.assign(clone.style, { position: "fixed", left: "0px", top: "0px", width: vw + "px", height: vh + "px", zIndex: 150, pointerEvents: "none", overflow: "hidden", background: `center / cover no-repeat url("${hero.src}")`, borderRadius: "0" });
  document.body.appendChild(clone);
  const t0 = Date.now();
  (function wait() {
    const card = document.querySelector(`.pcard[data-id="${id}"] .strip-wrap`), img = card && card.querySelector("img.ld");
    if (card && img) {
      restore && restore();
      requestAnimationFrame(() => {
        const r = card.getBoundingClientRect(), arch = card.parentElement.classList.contains("featured") ? ARCH : "12px";
        if (r.bottom < 0 || r.top > vh) { clone.remove(); return; }
        const a = clone.animate([{ left: "0px", top: "0px", width: vw + "px", height: vh + "px", borderRadius: "0px" }, { left: r.left + "px", top: r.top + "px", width: r.width + "px", height: r.height + "px", borderRadius: arch }], { duration: 600, easing: EASE, fill: "forwards" });
        a.onfinish = () => { const f = clone.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, fill: "forwards" }); f.onfinish = () => clone.remove(); };
      });
    } else if (Date.now() - t0 > 2500) clone.remove(); else requestAnimationFrame(wait);
  })();
  setTimeout(() => clone.isConnected && clone.remove(), 5000);
}
