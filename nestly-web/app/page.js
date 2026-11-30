"use client";
// Home: the "Welcome home" intro, a short hero (arch-shaped photo + one search bar), then every published home.
import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import Browse, { SearchBar, useBrowse } from "@/components/Browse";
import { SkeletonCards } from "@/components/PropertyCard";
import Intro from "@/components/Intro";

const HERO_PHOTO = "https://aewewkznoxymighrhbrb.supabase.co/storage/v1/object/public/property-images/showcase/202/exterior.jpg";

export default function Home() {
  return <Suspense fallback={<div className="container"><SkeletonCards /></div>}><HomeInner /></Suspense>;
}

function Greeting() {
  const [t, setT] = useState("");
  useEffect(() => { const h = new Date().getHours(); setT(h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening"); }, []);
  return <p className="greeting rise" style={{ "--i": 3 }} suppressHydrationWarning>{t ? t + ". Take your time, we'll be here." : ""}</p>;
}
// "Recently viewed": homes you opened (kept in this browser only)
function Recent() {
  const [list, setList] = useState([]);
  useEffect(() => { try { setList(JSON.parse(localStorage.getItem("aangan_recent") || "[]")); } catch {} }, []);
  if (!list.length) return null;
  return (
    <section className="recent" aria-label="Recently viewed">
      <h2>Recently viewed</h2>
      <div className="recent-row">{list.map((r) => (
        <Link key={r.id} href={`/property/${r.id}`} className="recent-card">
          <span className="recent-img" style={{ backgroundImage: r.cover ? `url('${r.cover}')` : undefined }} />
          <b>{r.price}</b><span className="small muted">{r.title}</span>
        </Link>))}</div>
    </section>
  );
}

function HomeInner() {
  const b = useBrowse();
  return (
    <>
      <Intro />
      <section className="hero"><div className="hero-inner">
        <div className="hero-text">
          <h1 className="rise" style={{ "--i": 0 }}>Aangan</h1>
          <p className="tagline rise" style={{ "--i": 1 }}>Step in before you move in.</p>
          <div className="rise" style={{ "--i": 2 }}><SearchBar onSearch={b.search} thinking={b.thinking} big /><Greeting /></div>
        </div>
        <div className="hero-arch rise" style={{ "--i": 3, backgroundImage: `url('${HERO_PHOTO}')` }} role="img" aria-label="A traditional home with a pillared veranda" />
      </div></section>
      <div className="container"><Recent /><Browse b={b} heading="All homes" /></div>
    </>
  );
}
