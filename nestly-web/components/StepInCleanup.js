"use client";
// After a "Step in" transition the new page is open: fade the growing photo away.
import { useEffect } from "react";
import { usePathname } from "next/navigation";

export default function StepInCleanup() {
  const path = usePathname();
  useEffect(() => {
    const t = setTimeout(() => document.querySelectorAll(".stepin").forEach((el) => {
      const a = el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 250, fill: "forwards" });
      a.onfinish = () => el.remove();
      setTimeout(() => el.remove(), 600);
    }), 180);
    return () => clearTimeout(t);
  }, [path]);
  return null;
}
