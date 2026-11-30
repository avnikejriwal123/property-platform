"use client";
// Buy / Rent pages (and shared search links). Same calm layout as the home page.
import { Suspense } from "react";
import Browse, { SearchBar, useBrowse } from "@/components/Browse";
import { SkeletonCards } from "@/components/PropertyCard";

export default function SearchPage() {
  return <Suspense fallback={<div className="container"><SkeletonCards /></div>}><Search /></Suspense>;
}

function Search() {
  const b = useBrowse();
  const heading = b.f.type === "rent" ? "Homes to rent" : b.f.type === "sale" ? "Homes to buy" : "All homes";
  return (
    <div className="container">
      <SearchBar onSearch={b.search} thinking={b.thinking} />
      <Browse b={b} heading={heading} />
    </div>
  );
}
