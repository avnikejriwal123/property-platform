"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useApp, defaultName } from "./AppProvider";
import { supabase } from "@/lib/api";
import Logo from "./Logo";
import { SoundToggle } from "./SoundBoot";

export default function Header() {
  const { user, compare, toast } = useApp();
  const pathname = usePathname(), params = useSearchParams(), router = useRouter();
  const type = params.get("type");
  const [mounted, setMounted] = useState(false);   // the saved compare count only shows after the page has hydrated
  useEffect(() => setMounted(true), []);
  const link = (href, label, extra) => {
    const [p, q] = href.split("?");
    const active = p === pathname && (!q || (pathname === "/search" && q === `type=${type}`));
    return <Link href={href} className={active ? "active" : ""}>{label}{extra}</Link>;
  };
  async function logout() {
    await supabase.auth.signOut();
    toast("Logged out"); router.push("/");
  }
  return (
    <header className="site-header">
      <Link className="brand" href="/" aria-label="Aangan home"><Logo /></Link>
      <nav className="nav">
        {link("/search?type=sale", "Buy")}
        {link("/search?type=rent", "Rent")}
        {link("/favourites", "Favourites")}
        {link("/compare", "Compare ", mounted && compare.length > 0 && <span className="pill">{compare.length}</span>)}
        {link("/visits", "My visits")}
        <Link href="/seller" className={"seller-link" + (pathname.startsWith("/seller") ? " active" : "")}>List property</Link>
      </nav>
      <div className="auth-box">
        <SoundToggle />
        {mounted && user
          ? <><Link href="/account" className="acct">{defaultName(user)}</Link><button className="btn btn-small btn-ghost" onClick={logout}>Log out</button></>
          : <Link className="btn btn-small btn-ghost" href="/login">Log in / Sign up</Link>}
      </div>
    </header>
  );
}
