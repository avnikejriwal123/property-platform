"use client";
// Virtual tour from real photos (tour_scenes). Uses Pannellum (loaded from a CDN, fixed version).
//  - wide photos  -> "partial panorama": we work out how wide the photo is from its shape, so nothing looks stretched
//  - full 360 (2:1) images -> normal 360° mode
// If the viewer can't load, the photos are shown as a plain gallery instead.
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { friendlyError } from "@/lib/format";
import { Msg } from "./ui";

const VFOV = 70;                                  // assumed vertical field of view of a room photo, in degrees
const deg = (r) => (r * 180) / Math.PI;
const rad = (d) => (d * Math.PI) / 180;
export const isPixabay = (u) => /\/property-images\/demo\//.test(String(u || "")) && !/\/demo\/fillers\//.test(String(u || ""));   // fillers are our own photos
export function PixabayCredit() {
  return <p className="small muted" style={{ marginTop: 6 }}>Images from <a href="https://pixabay.com" target="_blank" rel="noopener noreferrer">Pixabay</a>.</p>;
}

function measure(url) {                            // find out how wide/tall the picture is
  return new Promise((resolve) => {
    const img = new Image();
    const t = setTimeout(() => resolve(null), 15000);
    img.onload = () => { clearTimeout(t); resolve(img.naturalWidth / img.naturalHeight); };
    img.onerror = () => { clearTimeout(t); resolve(null); };
    img.src = url;
  });
}

function sceneConfig(s, ratio, ids) {
  const full = s.is_full_360 && Math.abs(ratio - 2) < 0.05;
  const cfg = { type: "equirectangular", panorama: s.image_url, title: s.room_name, yaw: Number(s.initial_yaw) || 0, hotSpots: [] };
  let half = 180;
  if (full) { cfg.hfov = 100; cfg.minHfov = 50; cfg.maxHfov = 120; }
  else {
    const haov = Math.min(360, deg(2 * Math.atan(ratio * Math.tan(rad(VFOV / 2)))));
    half = haov / 2;
    Object.assign(cfg, { haov, vaov: VFOV, vOffset: 0, minYaw: -half, maxYaw: half, minPitch: -VFOV / 2, maxPitch: VFOV / 2,
      hfov: Math.max(40, haov * 0.75), minHfov: Math.max(30, haov * 0.4), maxHfov: haov, yaw: Math.max(-half + 5, Math.min(half - 5, Number(s.initial_yaw) || 0)) });
  }
  (s.hotspots || []).filter((h) => ids.has(h.target_scene_id)).forEach((h) => {
    const yaw = full ? Number(h.yaw) || 0 : Math.max(-half + 8, Math.min(half - 8, Number(h.yaw) || 0));     // keep arrows inside a partial photo
    cfg.hotSpots.push({ type: "scene", sceneId: h.target_scene_id, yaw, pitch: Number(h.pitch) || 0, text: h.label || "Go" });
  });
  return cfg;
}

export default function VirtualTour({ propertyId, photos = [], onEmpty }) {
  const [scenes, setScenes] = useState(null), [err, setErr] = useState(null), [current, setCurrent] = useState(null), [failed, setFailed] = useState(false);
  const viewRef = useRef(null), viewer = useRef(null);
  const load = () => { setErr(null); api("GET", `/properties/${propertyId}/scenes`).then((r) => { setScenes(r); if (!r.length && onEmpty) onEmpty(); }).catch((e) => setErr(friendlyError(e))); };
  useEffect(load, [propertyId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!scenes || !scenes.length) return;
    let stop = false, tries = 0;
    (async () => {
      const ratios = await Promise.all(scenes.map((s) => measure(s.image_url)));
      if (stop) return;
      if (ratios.some((r) => !r)) { setFailed(true); return; }                       // a picture didn't load -> gallery
      while (!window.pannellum) { if (stop) return; if (++tries > 80) { setFailed(true); return; } await new Promise((r) => setTimeout(r, 100)); }
      const ids = new Set(scenes.map((s) => s.id)), cfgs = {};
      scenes.forEach((s, i) => { cfgs[s.id] = sceneConfig(s, ratios[i], ids); });
      try {
        viewer.current = window.pannellum.viewer(viewRef.current, {
          default: { firstScene: scenes[0].id, sceneFadeDuration: 700, autoLoad: true, showFullscreenCtrl: true, showZoomCtrl: true, mouseZoom: true, compass: false, orientationOnByDefault: false },
          scenes: cfgs });
        setCurrent(scenes[0].id);
        viewer.current.on("scenechange", (id) => setCurrent(id));
        viewer.current.on("error", () => setFailed(true));
      } catch { setFailed(true); }
    })();
    return () => { stop = true; try { viewer.current && viewer.current.destroy(); } catch {} viewer.current = null; };
  }, [scenes]);

  if (err) return <Msg kind="err" text={"Couldn't load the virtual tour: " + err} onRetry={load} />;
  if (!scenes) return <div className="spinner">Loading tour…</div>;
  if (!scenes.length) return null;
  if (failed) return (
    <div><p className="muted">The interactive tour couldn&apos;t load, so here are the photos instead.</p>
      <div className="thumbs">{scenes.map((s) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={s.id} src={s.image_url} alt={s.room_name} title={s.room_name} />))}</div></div>
  );
  return (
    <div className="tour">
      <div ref={viewRef} className="pano-view" />
      <div className="tour-rooms">
        {scenes.map((s) => (
          <button type="button" key={s.id} className={"room-btn" + (current === s.id ? " on" : "")}
            onClick={() => viewer.current && viewer.current.loadScene(s.id)}>{s.room_name}</button>
        ))}
      </div>
      <p className="small muted">Drag or swipe to look around · scroll or pinch to zoom · tap the arrows to walk into the next room · ⛶ for full screen. On a phone you can also turn on motion control (the compass-style button) and move your phone to look around.</p>
    </div>
  );
}
