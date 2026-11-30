"use client";
import Link from "next/link";
import { useApp } from "./AppProvider";
import { inr, priceText, bedsBaths, friendlyError, PLACEHOLDER } from "@/lib/format";

export function VerifyBadge({ p }) {
  const m = { verified: ["✓ Verified", "vb-ok"], pending: ["⏳ Verification pending", "vb-wait"], under_review: ["🔍 Under review", "vb-wait"], rejected: ["Not verified", "vb-no"], not_submitted: ["Not yet verified", "vb-no"] };
  const [t, c] = m[p.verification_status] || m.not_submitted;
  return <span className={`vbadge ${c}`}>{t}</span>;
}

// Price shown depends on Buy/Rent mode: a "rent and sale" listing shows its sale price in Buy mode.
function PriceLine({ p, mode }) {
  if (mode === "sale" && p.listing_type === "rent" && p.sale_price != null) return <div className="price">{inr(p.sale_price)}</div>;
  return <><div className="price">{priceText(p)}</div>{p.sale_price != null && mode !== "sale" && <div className="small muted">or {inr(p.sale_price)} to buy</div>}</>;
}

// A calm card: photo, title, locality + city, price, beds/baths/area, and at most 2 badges.
// Everything else (type, furnishing, availability, description...) lives on the detail page.
const placeText = (p) => [p.locality, p.city].filter(Boolean).join(", ");

export default function PropertyCard({ p, mode = "" }) {
  const { savedIds, toggleSaved, compare, toggleCompare, toast, requireLogin } = useApp();
  const saved = savedIds.has(p.id);
  async function fav() {
    if (!requireLogin("Log in to save favourites.")) return;
    try { const on = await toggleSaved(p.id); toast(on ? "Saved to favourites" : "Removed from favourites"); }
    catch (e) { toast(friendlyError(e), true); }
  }
  const badges = [p.has_tour && "Virtual tour", p.verification_status === "verified" && "Verified owner"].filter(Boolean).slice(0, 2);
  return (
    <article className="pcard">
      <Link href={`/property/${p.id}`} className="img" style={{ backgroundImage: `url('${p.cover_image_url || PLACEHOLDER}')` }} aria-label={`Open ${p.title}`}>
        {p.is_demo && <span className="demo-label">Demo listing</span>}
      </Link>
      <button className={"heart" + (saved ? " on" : "")} onClick={fav} aria-label={saved ? "Remove from favourites" : "Save to favourites"}>{saved ? "♥" : "♡"}</button>
      <div className="body">
        <PriceLine p={p} mode={mode} />
        <h3><Link className="title" href={`/property/${p.id}`}>{p.title}</Link></h3>
        <div className="facts">{placeText(p)}</div>
        <div className="facts">{bedsBaths(p)}</div>
        {badges.length > 0 && <div className="tags">{badges.map((b) => <span key={b} className="tag">{b}</span>)}</div>}
      </div>
      <div className="actions">
        <label className="check" style={{ margin: 0 }}>
          <input type="checkbox" checked={compare.includes(p.id)} onChange={() => { const r = toggleCompare(p.id); if (r !== null) toast(r ? "Added to compare" : "Removed from compare"); }} /> Compare
        </label>
        <Link className="btn btn-small" href={`/property/${p.id}`}>Explore Property</Link>
      </div>
    </article>
  );
}

export function CardList({ rows, mode, empty = "Nothing here yet." }) {
  if (!rows.length) return <div className="empty">{empty}</div>;
  return <div className="cards">{rows.map((p) => <PropertyCard key={p.id} p={p} mode={mode} />)}</div>;
}

// Grey placeholder cards shown while homes load
export function SkeletonCards({ n = 6 }) {
  return <div className="cards" aria-busy="true" aria-label="Loading homes">{Array.from({ length: n }, (_, i) => (
    <div className="pcard sk" key={i}><div className="img" /><div className="body"><div className="sk-line w40" /><div className="sk-line w80" /><div className="sk-line w60" /></div></div>
  ))}</div>;
}
