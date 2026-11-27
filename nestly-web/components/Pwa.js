"use client";
// PWA bits: offline bar, "Update available" bar, Install button, service worker.
import { useEffect, useState } from "react";

// true when a form is being filled in or a pop-up is open (never interrupt those)
const formInProgress = () => !!document.querySelector("form[data-dirty], .modal");

export function PwaBars() {
  const [offline, setOffline] = useState(false);
  const [reg, setReg] = useState(null);          // set when an update is waiting
  useEffect(() => {
    const on = () => setOffline(!navigator.onLine);
    on(); window.addEventListener("online", on); window.addEventListener("offline", on);
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      let reloading = false;
      navigator.serviceWorker.addEventListener("controllerchange", () => { if (!reloading) { reloading = true; location.reload(); } });
      navigator.serviceWorker.register("/sw.js").then((r) => {
        if (r.waiting && navigator.serviceWorker.controller) setReg(r);
        r.addEventListener("updatefound", () => {
          const nw = r.installing;
          nw.addEventListener("statechange", () => { if (nw.state === "installed" && navigator.serviceWorker.controller) setReg(r); });
        });
        setInterval(() => r.update().catch(() => {}), 30 * 60 * 1000);
      }).catch((e) => console.warn("Service worker not registered:", e));
    }
    return () => { window.removeEventListener("online", on); window.removeEventListener("offline", on); };
  }, []);
  function refresh() {
    if (formInProgress() && !confirm("You're in the middle of something (a form or booking). Refreshing may lose it. Refresh anyway?")) return;
    if (reg && reg.waiting) reg.waiting.postMessage("SKIP_WAITING");
  }
  return (
    <>
      {offline && <div className="bar bar-warn">You are offline. You can browse what&apos;s loaded, but sending enquiries, booking visits and publishing need a connection.</div>}
      {reg && <div className="bar bar-info"><span>Update available.</span> <button className="btn btn-small" onClick={refresh}>Refresh</button></div>}
    </>
  );
}

export function InstallButton() {
  const [evt, setEvt] = useState(null), [hint, setHint] = useState("");
  useEffect(() => {
    const onPrompt = (e) => { e.preventDefault(); setEvt(e); };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", () => setEvt(null));
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent), standalone = window.matchMedia("(display-mode: standalone)").matches;
    setHint(standalone ? "" : ios ? "To install on iPhone/iPad: tap Share, then Add to Home Screen." : "Install is available in supported browsers (Chrome, Edge, Android).");
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);
  return (
    <>
      {evt && <button className="btn btn-small btn-ghost" onClick={async () => { evt.prompt(); await evt.userChoice; setEvt(null); }}>Install app</button>}{" "}
      <small>{hint}</small>
    </>
  );
}
