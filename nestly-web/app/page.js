"use client";
// Home: the "Welcome home" intro, a short hero (arch-shaped photo + one search bar), then every published home.
import { Suspense } from "react";
import Browse, { SearchBar, useBrowse } from "@/components/Browse";
import { SkeletonCards } from "@/components/PropertyCard";
import Intro from "@/components/Intro";

const HERO_PHOTO = "https://aewewkznoxymighrhbrb.supabase.co/storage/v1/object/public/property-images/showcase/202/exterior.jpg";

export default function Home() {
  return <Suspense fallback={<div className="container"><SkeletonCards /></div>}><HomeInner /></Suspense>;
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
          <div className="rise" style={{ "--i": 2 }}><SearchBar onSearch={b.search} thinking={b.thinking} big /></div>
        </div>
        <div className="hero-arch rise" style={{ "--i": 3, backgroundImage: `url('${HERO_PHOTO}')` }} role="img" aria-label="A traditional home with a pillared veranda" />
      </div></section>
      <div className="container"><Browse b={b} heading="All homes" /></div>
    </>
  );
}
