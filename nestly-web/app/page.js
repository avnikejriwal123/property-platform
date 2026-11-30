"use client";
// Home: a short hero with one search bar, then every published home in a calm grid.
import { Suspense } from "react";
import Browse, { SearchBar, useBrowse } from "@/components/Browse";
import { SkeletonCards } from "@/components/PropertyCard";

export default function Home() {
  return <Suspense fallback={<div className="container"><SkeletonCards /></div>}><HomeInner /></Suspense>;
}

function HomeInner() {
  const b = useBrowse();
  return (
    <>
      <section className="hero"><div className="hero-inner">
        <h1>Aangan</h1>
        <p className="tagline">Step in before you move in.</p>
        <SearchBar onSearch={b.search} thinking={b.thinking} big />
      </div></section>
      <div className="container"><Browse b={b} heading="All homes" /></div>
    </>
  );
}
