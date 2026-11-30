"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import LQIP from "@/lib/lqip.json";
import Link from "next/link";
import { useRouter } from "next/navigation";
import EmptyState from "./EmptyState";
import { morphOpen } from "@/lib/stepIn";
import { sfx } from "@/lib/sound";
import { useApp } from "./AppProvider";
import { inr, priceText, bedsBaths, friendlyError, PLACEHOLDER } from "@/lib/format";

const Tick = () => <svg className="tick" width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.5l3.2 3.2L13 4.8" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>;
export function VerifyBadge({ p }) {
  const m = { verified: ["Verified owner (demo)", "vb-ok"], pending: ["Verification pending", "vb-wait"], under_review: ["Under review", "vb-wait"], rejected: ["Not verified", "vb-no"], not_submitted: ["Not yet verified", "vb-no"] };
  const st = p.owner_verified ? "verified" : p.verification_status, [t, c] = m[st] || m.not_submitted;
  return <span className={`vbadge ${c}`} title={st === "verified" ? "Demo verification, not a legal check" : undefined}>{st === "verified" && <Tick />}{t}</span>;
}

// Price shown depends on Buy/Rent mode: a "rent and sale" listing shows its sale price in Buy mode.
function PriceLine({ p, mode }) {
  if (mode === "sale" && p.listing_type === "rent" && p.sale_price != null) return <div className="price">{inr(p.sale_price)}</div>;
  return <><div className="price">{priceText(p)}</div>{p.sale_price != null && mode !== "sale" && <div className="small muted">or {inr(p.sale_price)} to buy</div>}</>;
}

// A calm card: photo(s), title, locality + city, price, beds/baths/area, and at most 2 badges.
// Everything else (type, furnishing, availability, description...) lives on the detail page.
const placeText = (p) => [p.locality, p.city].filter(Boolean).join(", ");
const TourIcon = () => <svg className="spin-icon" width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><path d="M13.5 8a5.5 5.5 0 1 1-1.6-3.9" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /><path d="M13.8 2v3.2h-3.2" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>;

export default function PropertyCard({ p, mode = "", photos, index = 0 }) {
  const { savedIds, toggleSaved, compare, toggleCompare, toast, requireLogin } = useApp();
  const router = useRouter(), strip = useRef(null), wrap = useRef(null), [slide, setSlide] = useState(0);
  const saved = savedIds.has(p.id), href = `/property/${p.id}`, featured = p.featured_rank != null;
  const imgs = (photos && photos.length ? photos : [p.cover_image_url || PLACEHOLDER]).slice(0, 4);
  // Hovering or touching a card warms up its page and photos, so "Step in" opens instantly
  const warmed = useRef(false);
  function warm() {
    if (warmed.current) return; warmed.current = true;
    try { router.prefetch(href); } catch {}
    imgs.slice(0, 3).forEach((u) => { const im = new Image(); im.src = u; });
  }
  async function fav() {
    if (!requireLogin("Log in to save favourites.")) return;
    try { const on = await toggleSaved(p.id); if (on) sfx.heart(); toast(on ? "Saved to favourites" : "Removed from favourites", false, { undo: () => toggleSaved(p.id).catch(() => {}) }); }
    catch (e) { toast(friendlyError(e), true); }
  }
  // "Step in": the photo grows to full screen through the arch shape, then the page opens
  function open(e) {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
    e.preventDefault(); sfx.stepIn();
    try { sessionStorage.setItem("aangan_last_card", p.id); } catch {}
    morphOpen(wrap.current, imgs[slide] || imgs[0], () => router.push(href));
  }
  const badges = [p.has_tour && "tour", (p.owner_verified || p.verification_status === "verified") && "verified"].filter(Boolean).slice(0, 2);
  return (
    <article className={"pcard rise" + (featured ? " featured" : "")} style={{ "--i": Math.min(index, 14) }} data-id={p.id} onPointerEnter={warm} onTouchStart={warm}>
      <div className="strip-wrap" ref={wrap}>
        <div className="strip" ref={strip} onScroll={(e) => setSlide(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}>
          {imgs.map((u, i) => (
            <Link key={i} href={href} onClick={open} className="slide" aria-label={i ? `Photo ${i + 1} of ${p.title}` : `Open ${p.title}`} tabIndex={i ? -1 : 0}>
              <span className="lq" style={LQIP[u] ? { backgroundImage: `url(${LQIP[u]})` } : undefined} />
              <img src={u} alt="" loading={index < 3 && i === 0 ? "eager" : "lazy"} decoding="async" onLoad={(e) => e.currentTarget.classList.add("ld")} ref={(el) => { if (el && el.complete && el.naturalWidth) el.classList.add("ld"); }} />
            </Link>))}
        </div>
        {imgs.length > 1 && <div className="dots" aria-hidden="true">{imgs.map((_, i) => <i key={i} className={i === slide ? "on" : ""} />)}</div>}
        {p.is_demo && <span className="demo-label">Demo listing</span>}
      </div>
      <button className={"heart" + (saved ? " on" : "")} onClick={fav} aria-label={saved ? "Remove from favourites" : "Save to favourites"} aria-pressed={saved}>{saved ? "♥" : "♡"}</button>
      <div className="body">
        <PriceLine p={p} mode={mode} />
        <h3><Link className="title" href={href} onClick={open}>{p.title}</Link></h3>
        <div className="facts">{placeText(p)}</div>
        <div className="facts">{bedsBaths(p)}</div>
        {badges.length > 0 && <div className="tags">{badges.map((b) => b === "tour"
          ? <span key={b} className="tag tag-tour"><TourIcon /> Virtual tour</span>
          : <span key={b} className="tag tag-verified" title="Demo verification, not a legal check"><Tick /> Verified owner (demo)</span>)}</div>}
      </div>
      <div className="actions">
        <label className="check" style={{ margin: 0 }}>
          <input type="checkbox" checked={compare.includes(p.id)} onChange={() => { const r = toggleCompare(p.id); if (r !== null) { sfx.compare(r); toast(r ? "Added to compare" : "Removed from compare"); } }} /> Compare
        </label>
        <Link className="btn btn-small btn-soft" href={href} onClick={open}>Step in</Link>
      </div>
    </article>
  );
}

export function CardList({ rows, mode, photos = {}, empty = "Nothing here yet." }) {
  const ref = useRef(null), prev = useRef(new Map());
  // FLIP: when filters change, cards that stay slide to their new place instead of jumping
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return;
    const now = new Map(), reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    [...el.children].forEach((k) => { const r = k.getBoundingClientRect(); now.set(k.dataset.id, { x: r.left + window.scrollX, y: r.top + window.scrollY }); });
    if (!reduce) [...el.children].forEach((k) => {
      const a = prev.current.get(k.dataset.id), b = now.get(k.dataset.id);
      if (a && b && (Math.abs(a.x - b.x) > 1 || Math.abs(a.y - b.y) > 1)) k.animate([{ transform: `translate(${a.x - b.x}px, ${a.y - b.y}px)` }, { transform: "none" }], { duration: 350, easing: "cubic-bezier(.22,.61,.36,1)" });
    });
    prev.current = now;
  });
  if (!rows.length) return <EmptyState title={empty} />;
  return <div className="cards" ref={ref}>{rows.map((p, i) => <PropertyCard key={p.id} p={p} mode={mode} photos={photos[p.id]} index={i} />)}</div>;
}

// Grey placeholder cards shown while homes load
export function SkeletonCards({ n = 6 }) {
  return <div className="cards" aria-busy="true" aria-label="Loading homes">{Array.from({ length: n }, (_, i) => (
    <div className="pcard sk" key={i}><div className="img" /><div className="body"><div className="sk-line w40" /><div className="sk-line w80" /><div className="sk-line w60" /></div></div>
  ))}</div>;
}
