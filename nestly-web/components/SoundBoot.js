"use client";
// Loads the sounds when the browser is idle, unlocks audio on the first tap, and shows the speaker (mute) button in the nav.
import { useEffect, useState } from "react";
import { preloadSounds, installUnlock, isMuted, setMuted, onMuteChange, play } from "@/lib/sound";

export function SoundBoot() {
  useEffect(() => {
    installUnlock();
    const run = () => preloadSounds();
    if ("requestIdleCallback" in window) requestIdleCallback(run, { timeout: 2500 }); else setTimeout(run, 1200);
  }, []);
  return null;
}

export function SoundToggle() {
  const [muted, setM] = useState(false);
  useEffect(() => { try { setM(localStorage.getItem("aangan_sound") === "off"); } catch {} return onMuteChange(setM); }, []);
  return (
    <button className="sound-btn" onClick={() => { setMuted(!muted); if (muted) setTimeout(() => play("tok", { gain: 0.5 }), 60); }} aria-pressed={!muted} aria-label={muted ? "Turn sound on" : "Turn sound off"} title={muted ? "Sound is off" : "Sound is on"}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M11 5L6 9H3v6h3l5 4z" fill="currentColor" stroke="none" />
        {muted ? <path d="M16 9l5 6M21 9l-5 6" /> : <><path d="M15.5 8.5a5 5 0 0 1 0 7" /><path d="M18.5 5.5a9 9 0 0 1 0 13" /></>}
      </svg>
    </button>
  );
}
