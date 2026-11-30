"use client";
// Home page
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useApp } from "@/components/AppProvider";
import { CardList } from "@/components/PropertyCard";
import { Msg, Spinner } from "@/components/ui";
import { searchListings } from "@/lib/api";
import { friendlyError } from "@/lib/format";

export default function Home() {
  const { features } = useApp();
  const router = useRouter();
  const [type, setType] = useState("sale"), [q, setQ] = useState("");
  const [rows, setRows] = useState(null), [err, setErr] = useState(null);
  const load = () => { setErr(null); setRows(null); searchListings({ sort: "newest", type }).then(setRows).catch((e) => setErr(friendlyError(e))); };
  useEffect(load, [type]);   // Buy / Rent switch reloads the lists below

  // Until the Stage 1 database update is pushed there are no verification badges, so "top picks" = newest.
  const verified = rows ? (features.stage1 ? rows.filter((r) => r.verification_status === "verified") : rows) : [];
  const featured = rows ? [...rows].sort((a, b) => (b.view_count || 0) - (a.view_count || 0)).slice(0, 6) : [];
  const block = (list) => (err ? <Msg kind="err" text={"Couldn't load properties: " + err} onRetry={load} /> : !rows ? <Spinner /> : <CardList rows={list} />);

  return (
    <>
      <section className="hero"><div className="hero-inner">
        <h1>Find what fits.<br />Walk through it. Visit it.</h1>
        <p>Browse homes to buy or rent, explore them in 360°, compare, and book a visit — all in one place.</p>
        <div className="seg">
          <button className={type === "sale" ? "on" : ""} onClick={() => setType("sale")}>Buy</button>
          <button className={type === "rent" ? "on" : ""} onClick={() => setType("rent")}>Rent</button>
        </div>
        <form className="searchbar" onSubmit={(e) => { e.preventDefault(); router.push("/search?" + new URLSearchParams({ type, q: q.trim() })); }}>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder='Try "2BHK in Indiranagar" or "furnished studio"' aria-label="Search" />
          <button className="btn btn-gold" type="submit">Search</button>
        </form>
        <div className="examples">Try: <Link href="/search?type=sale&q=2BHK%20in%20Indiranagar">2BHK in Indiranagar</Link>{" "}
          <Link href="/search?type=rent&q=Apartments%20in%20Koramangala">Apartments for rent in Koramangala</Link>{" "}
          <Link href="/search?type=rent&q=studio&furnishing=fully_furnished">Furnished studios</Link></div>
      </div></section>
      <div className="container home">
        <section><div className="sec-head"><h2>Featured {type === "rent" ? "rentals" : "homes for sale"}</h2><Link href={`/search?type=${type}` + (features.stage1 ? "&sort=popular" : "")}>See all →</Link></div>{block(featured)}</section>
        <section><h2>Explore by property type</h2><div className="tiles">
          <Link className="tile" href="/search?property_type=apartment"><span>🏢</span><strong>Flats</strong><small>1–4 BHK homes</small></Link>
          <Link className="tile" href="/search?bedrooms=studio&type=rent"><span>🛋️</span><strong>Studio apartments</strong><small>Compact &amp; smart</small></Link>
          {features.stage1 && <Link className="tile" href="/search?category=luxury"><span>✨</span><strong>Luxury apartments</strong><small>Premium amenities</small></Link>}
          <Link className="tile" href="/search?type=rent&price_max=25000"><span>💰</span><strong>Budget-friendly</strong><small>Rent under ₹25,000</small></Link>
        </div></section>
        {rows && rows.length > 6 && <section><div className="sec-head"><h2>Top picks for you</h2></div>
          <p className="small muted" style={{ marginTop: -8 }}>Picked from the newest {features.stage1 ? "verified " : ""}homes. Smart AI matching arrives in a later release.</p>{block(verified.slice(0, 3))}</section>}
        <section className="how"><h2>How virtual tours work</h2><div className="steps">
          <div className="step"><span className="n">1</span><strong>Open a property</strong><p className="small muted">Every listing page has a 360° tour at the top.</p></div>
          <div className="step"><span className="n">2</span><strong>Look around</strong><p className="small muted">Drag or swipe to rotate, scroll or pinch to zoom, go full screen.</p></div>
          <div className="step"><span className="n">3</span><strong>Walk room to room</strong><p className="small muted">Tap the arrows or room buttons to move from living room to bedroom, kitchen and balcony.</p></div></div>
          <p className="small muted">Tours on the demo homes are built from regular photos (drag to look around); sellers can add real 360° photos for their own homes.</p></section>
        {features.stage1 && rows && rows.length > 6 && <section><div className="sec-head"><h2>Verified properties</h2><Link href={`/search?verified=1&type=${type}`}>See all →</Link></div>{block(verified.slice(3, 9))}</section>}
        <section className="cta"><div><h2>Own a home? List it for free.</h2><p>Reach buyers and tenants directly. Add photos, a floor plan and a 360° tour, and manage visit requests in one dashboard.</p></div>
          <Link className="btn btn-gold" href="/seller">List your property</Link></section>
      </div>
    </>
  );
}
