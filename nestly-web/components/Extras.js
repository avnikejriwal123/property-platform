"use client";
// Small keyboard and tab touches: "/" jumps to the search bar; when the tab is in the background the title becomes a gentle nudge.
import { useEffect } from "react";

export default function Extras() {
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target, tag = t && t.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (t && t.isContentEditable)) return;
      const box = document.querySelector(".searchbar input");
      if (box) { e.preventDefault(); box.focus(); box.scrollIntoView({ block: "center", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); }
    };
    let real = document.title;
    const onVis = () => { if (document.hidden) { real = document.title; document.title = "Your next home is waiting · Aangan"; } else document.title = real; };
    window.addEventListener("keydown", onKey); document.addEventListener("visibilitychange", onVis);
    return () => { window.removeEventListener("keydown", onKey); document.removeEventListener("visibilitychange", onVis); };
  }, []);
  return null;
}
