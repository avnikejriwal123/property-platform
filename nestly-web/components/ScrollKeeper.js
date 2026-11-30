"use client";
// "Back" returns to the same scroll position in the list: remember the scroll per URL, restore it once the cards exist.
import { useEffect } from "react";

export default function ScrollKeeper() {
  useEffect(() => {
    if ("scrollRestoration" in history) history.scrollRestoration = "manual";   // we restore it ourselves, after the list has loaded
    let t;
    const save = () => { try { sessionStorage.setItem("aangan_scroll:" + location.pathname + location.search, String(window.scrollY)); } catch {} };
    const onScroll = () => { clearTimeout(t); t = setTimeout(save, 120); };
    const onPop = () => { window.__aanganBack = Date.now(); };
    window.addEventListener("scroll", onScroll, { passive: true }); window.addEventListener("popstate", onPop);
    return () => { window.removeEventListener("scroll", onScroll); window.removeEventListener("popstate", onPop); clearTimeout(t); };
  }, []);
  return null;
}
export function restoreScroll() {
  if (!window.__aanganBack || Date.now() - window.__aanganBack > 6000) return;
  window.__aanganBack = 0;
  let y = 0; try { y = Number(sessionStorage.getItem("aangan_scroll:" + location.pathname + location.search)) || 0; } catch {}
  if (y > 0) requestAnimationFrame(() => window.scrollTo(0, y));
}
