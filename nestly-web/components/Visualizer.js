"use client";
// "Visualize this home": pick a room photo + a style (+ wall colour or a short wish), get an AI concept with a before/after slider.
// Sale homes: walls, floors, ceiling, cabinets, furniture and decor can change. Rent homes: only movable things (renter-friendly).
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useApp } from "./AppProvider";
import { api } from "@/lib/api";
import { friendlyError } from "@/lib/format";
import { sfx } from "@/lib/sound";

export const STYLES = [["premium", "Premium"], ["minimal", "Minimal"], ["boho", "Boho"], ["traditional_indian", "Traditional Indian"], ["scandinavian", "Scandinavian"], ["modern_luxury", "Modern Luxury"]];
// two colours per style: a tiny preview on each style button
const STYLE_DOTS = { premium: ["#7A5C3E", "#D9C3A0"], minimal: ["#E6E2DA", "#A9A397"], boho: ["#B5651D", "#7C8F5C"], traditional_indian: ["#8C2F1B", "#D4A94F"], scandinavian: ["#F1EFEA", "#9DB4C0"], modern_luxury: ["#2B2B2E", "#C9A24B"] };
export const COLOURS = [["warm_white", "Warm White", "#f3ece0"], ["sage_green", "Sage Green", "#a9bfa3"], ["terracotta", "Terracotta", "#c2714f"], ["powder_blue", "Powder Blue", "#b8cfe0"], ["dusty_pink", "Dusty Pink", "#d9aeb0"], ["charcoal", "Charcoal", "#3b3f42"]];
const ROOM_LABEL = { living: "Living room", bedroom: "Bedroom", kitchen: "Kitchen" };

// the room a photo shows, from its file name (the same rule the pre-made small copies use)
export function roomOf(url) { const f = String(url).split("/").pop().toLowerCase(); return /^living/.test(f) ? "living" : /^bedroom/.test(f) ? "bedroom" : /^kitchen/.test(f) ? "kitchen" : null; }

function BeforeAfter({ before, after }) {
  const [pos, setPos] = useState(50);
  // drag the handle (or anywhere on the picture) with a finger or mouse; the slider below does the same for keyboards
  const drag = (e) => { const r = e.currentTarget.getBoundingClientRect(); setPos(Math.max(0, Math.min(100, ((e.clientX - r.left) / r.width) * 100))); };
  return (
    <div className="ba">
      <div className="ba-stage" onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); drag(e); }} onPointerMove={(e) => e.buttons && drag(e)}>
        <img src={after} alt="After: the AI redesign" />
        <div className="ba-before" style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }}><img src={before} alt="Before: the original photo" /></div>
        <div className="ba-line" style={{ left: pos + "%" }} aria-hidden="true"><span className="ba-handle"><svg width="18" height="18" viewBox="0 0 18 18"><path d="M6 4L2 9l4 5M12 4l4 5-4 5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg></span></div>
        <span className="ba-tag l">Before</span><span className="ba-tag r">After</span>
      </div>
      <input className="ba-range" type="range" min="0" max="100" value={pos} onChange={(e) => setPos(Number(e.target.value))} aria-label="Slide to compare before and after" />
    </div>
  );
}

export default function Visualizer({ p, images }) {
  const { user, toast } = useApp();
  const rent = p.listing_type === "rent";
  const rooms = []; images.forEach((im) => { const r = roomOf(im.image_url); if (r && !rooms.find((x) => x.room === r)) rooms.push({ room: r, url: im.image_url }); });
  const order = ["living", "bedroom", "kitchen"]; rooms.sort((a, b) => order.indexOf(a.room) - order.indexOf(b.room));
  const [roomSel, setRoom] = useState(null), [style, setStyle] = useState("premium"), [colour, setColour] = useState(""), [custom, setCustom] = useState("");
  const [busy, setBusy] = useState(false), [res, setRes] = useState(null), [msg, setMsg] = useState(null), [saved, setSaved] = useState([]);
  useEffect(() => { api("GET", `/properties/${p.id}/renders`).then(setSaved).catch(() => {}); }, [p.id]);

  const room = roomSel || (rooms[0] && rooms[0].room);          // photos can arrive after this component first shows
  const cur = rooms.find((r) => r.room === room);
  const has = (st) => saved.some((x) => x.room === room && x.style === st && (rent || !colour ? !x.wall_colour : x.wall_colour === colour) && !x.custom_prompt);
  const newest = () => saved.find((x) => x.room === room);

  const seq = useRef(0);
  // every pick (room, style, wall colour) starts a render at once; "over" carries the new pick because state updates are not instant
  async function run(over = {}) {
    const rm = over.room || room, st = over.style || style, col = over.colour !== undefined ? over.colour : colour;
    const c0 = rooms.find((r) => r.room === rm);
    if (!c0) { setMsg({ kind: "err", text: "That room has no photo to redecorate." }); return; }
    const my = ++seq.current;                       // ignore answers that arrive after a newer click
    setBusy(true); setMsg(null); setRes(null);
    try {
      const out = await api("POST", "/visualize", { property_id: p.id, room: rm, style: st, wall_colour: rent ? null : col || null, custom_prompt: custom.trim() || null });
      if (my !== seq.current) return;
      setRes({ url: out.image_url, before: c0.url, cached: !!out.cached }); sfx.reveal(); api("GET", `/properties/${p.id}/renders`).then(setSaved).catch(() => {});
    } catch (e) {
      if (my !== seq.current) return;
      const b = e.body || {}, fb = b.fallback_url || (newest() && newest().image_url);
      if (e.code === "login") setMsg({ kind: "info", text: "Please log in to use the visualizer." });
      else if (fb) { setRes({ url: fb, before: c0.url, fallback: true }); setMsg({ kind: "info", text: (e.code === "limit" ? e.message : "Our designer is busy or today's free limit is used up.") + " Here is a design we already made for this room." }); }
      else setMsg({ kind: "err", text: friendlyError(e) });
    } finally { if (my === seq.current) setBusy(false); }
  }
  async function download() {
    try {
      const blob = await (await fetch(res.url)).blob(), a = document.createElement("a");
      a.href = URL.createObjectURL(blob); a.download = `aangan-${room}-${style}.jpg`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    } catch { window.open(res.url, "_blank", "noopener"); toast("Opened the image: long-press or right-click to save."); }
  }

  if (!rooms.length) return <section className="card sec"><h2>✨ Visualize this home</h2><p className="muted">No room photos to redecorate yet.</p></section>;
  return (
    <section className="card sec viz" id="visualize">
      <h2>✨ Visualize this home</h2>
      <p className="muted" style={{ marginTop: -4 }}>See this home in a different style. Tap a style or wall colour: ready-made ones show instantly, new ones take about 15 seconds.</p>
      {rent && <p className="msg msg-info">Renting? We only change what you can move in yourself.</p>}
      {!user ? <div className="msg msg-info">Please <Link href="/login">log in</Link> to visualize homes.</div> : <>
        <fieldset className="fp-group"><legend>1. Room</legend>
          <div className="viz-rooms">{rooms.map((r) => (
            <button key={r.room} type="button" className={"viz-room" + (r.room === room ? " on" : "")} aria-pressed={r.room === room} onClick={() => { setRoom(r.room); run({ room: r.room }); }}>
              <span className="vr-img" style={{ backgroundImage: `url('${r.url}')` }} /><span>{ROOM_LABEL[r.room]}</span></button>))}</div></fieldset>
        <fieldset className="fp-group"><legend>2. Style</legend>
          <div className="choices">{STYLES.map(([k, t]) => <button key={k} type="button" role="radio" aria-checked={style === k} className={"choice" + (style === k ? " on" : "")} onClick={() => { setStyle(k); run({ style: k }); }}><span className="sty" aria-hidden="true"><i style={{ background: STYLE_DOTS[k][0] }} /><i style={{ background: STYLE_DOTS[k][1] }} /></span>{t}{has(k) && <span className="ready" title="Already made: instant"> ⚡</span>}</button>)}</div></fieldset>
        {!rent && <fieldset className="fp-group"><legend>3. Wall colour <span className="muted small">(optional)</span></legend>
          <div className="swatches">{COLOURS.map(([k, t, hex]) => <button key={k} type="button" className={"swatch" + (colour === k ? " on" : "")} aria-pressed={colour === k} onClick={() => { const n = colour === k ? "" : k; setColour(n); run({ colour: n }); }}><span className="sw" style={{ background: hex }} />{t}</button>)}</div></fieldset>}
        <div className="field"><label>{rent ? "3." : "4."} Or type a short wish <span className="muted small">(optional, max 150 characters)</span>
          <input value={custom} maxLength={150} onChange={(e) => setCustom(e.target.value)} placeholder={rent ? "e.g. more plants and warm lamps" : "e.g. teal accent wall and wooden floor"} /></label></div>
        <button className="btn" onClick={() => run()} disabled={busy}>{busy ? "Redecorating…" : "Visualize"}</button>
        {busy && <p className="viz-loading" role="status" aria-live="polite"><span className="viz-spin" aria-hidden="true" /> Redecorating with the {(STYLES.find((x) => x[0] === style) || [])[1]} style{colour && !rent ? " and " + (COLOURS.find((x) => x[0] === colour) || [])[1] + " walls" : ""}… about 15 seconds (instant if we have made it before).</p>}
        {msg && <p className={`msg msg-${msg.kind}`}>{msg.text}</p>}
        {res && <div className="viz-result">
          <BeforeAfter before={res.before} after={res.url} />
          <p className="small muted" style={{ margin: "8px 0" }}>AI concept. The real home may differ.</p>
          <div className="viz-actions">
            <button className="btn btn-ghost" onClick={() => { setRes(null); const el = document.getElementById("visualize"); el && el.scrollIntoView({ behavior: "smooth" }); }}>Try another style</button>
            <button className="btn" onClick={download}>Download</button>
          </div></div>}
      </>}
    </section>
  );
}
