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
    { left: "0px", top: "0px", width: vw + "px", height: vh + "px", borderRadius: "0% 0% 0 0 / 0% 0% 0 0" }], { duration: 400, easing: "cubic-bezier(.22,.61,.36,1)", fill: "forwards" });
  const handle = {
    dismiss() { const f = clone.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 250, fill: "forwards" }); f.onfinish = () => clone.remove(); },
    el: clone,
  };
  a.onfinish = () => { onDone && onDone(); };
  setTimeout(() => clone.isConnected && handle.dismiss(), 5000);     // safety: never leave it on screen
  return handle;
}
