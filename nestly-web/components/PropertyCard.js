"use client";
import Link from "next/link";
import { useApp } from "./AppProvider";
import { inr, priceText, offerLabel, TYPE_LABEL, FURN_LABEL, availText, bedsBaths, shortDesc, locationText, friendlyError, PLACEHOLDER } from "@/lib/format";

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

export default function PropertyCard({ p, mode = "" }) {
  const { savedIds, toggleSaved, compare, toggleCompare, toast, requireLogin } = useApp();
  const saved = savedIds.has(p.id);
  async function fav() {
    if (!requireLogin("Log in to save favourites.")) return;
    try { const on = await toggleSaved(p.id); toast(on ? "Saved to favourites" : "Removed from favourites"); }
    catch (e) { toast(friendlyError(e), true); }
  }
  return (
    <article className="pcard">
      <Link href={`/property/${p.id}`} className="img" style={{ backgroundImage: `url('${p.cover_image_url || PLACEHOLDER}')` }} aria-label={`Open ${p.title}`}>
        <span className="offer">{offerLabel(p)}</span>
      </Link>
      <button className={"heart" + (saved ? " on" : "")} onClick={fav} aria-label={saved ? "Remove from favourites" : "Save to favourites"}>{saved ? "♥" : "♡"}</button>
      <div className="body">
        <PriceLine p={p} mode={mode} />
        <h3><Link className="title" href={`/property/${p.id}`}>{p.title}</Link></h3>
        <div className="facts">📍 {locationText(p)}</div>
        <div className="facts">{bedsBaths(p)}</div>
        <div className="tags">
          <span className="tag">{TYPE_LABEL[p.property_type] || p.property_type}</span>
          {p.furnishing && <span className="tag">{FURN_LABEL[p.furnishing]}</span>}
          <span className="tag tag-av">{availText(p)}</span>
          {p.verification_status && <VerifyBadge p={p} />}
          {p.has_tour && <span className="tag tag-tour">🧭 Virtual tour</span>}
          {p.is_demo && <span className="tag tag-demo">Demo listing</span>}
        </div>
        <p className="small muted sd">{shortDesc(p)}</p>
      </div>
      <div className="actions">
        <label className="small" style={{ margin: 0, fontWeight: 500 }}>
          <input type="checkbox" checked={compare.includes(p.id)} onChange={() => toggleCompare(p.id)} /> Compare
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
