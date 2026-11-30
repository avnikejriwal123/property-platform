"use client";
// A tray that slides up from the bottom when homes are ticked for comparing.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useApp } from "./AppProvider";

export default function CompareTray() {
  const { compare, setCompare } = useApp();
  const path = usePathname(), show = compare.length > 0 && path !== "/compare";
  return (
    <div className={"tray" + (show ? " open" : "")} role="region" aria-label="Compare tray" aria-hidden={!show}>
      <span><b>{compare.length}</b> {compare.length === 1 ? "home" : "homes"} to compare</span>
      <span className="tray-btns">
        <button className="btn-quiet" onClick={() => setCompare([])} tabIndex={show ? 0 : -1}>Clear</button>
        <Link className="btn btn-small" href="/compare" tabIndex={show ? 0 : -1}>Compare</Link>
      </span>
    </div>
  );
}
