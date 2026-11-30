import { Suspense } from "react";
import Link from "next/link";
import Script from "next/script";
import "./theme.css";
import "./globals.css";
import Logo from "@/components/Logo";
import CompareTray from "@/components/CompareTray";
import Extras from "@/components/Extras";
import ScrollKeeper from "@/components/ScrollKeeper";
import { SoundBoot } from "@/components/SoundBoot";
import StepInCleanup from "@/components/StepInCleanup";
import AppProvider from "@/components/AppProvider";
import Header from "@/components/Header";
import { PwaBars, InstallButton } from "@/components/Pwa";

export const metadata = {
  title: "Aangan — Step in before you move in.",
  description: "Aangan: step in before you move in. Buy or rent homes, explore them in a virtual tour, and book a visit.",
  manifest: "/manifest.webmanifest",
  icons: { icon: [{ url: "/icons/icon.svg", type: "image/svg+xml" }, { url: "/icons/icon-32.png", sizes: "32x32", type: "image/png" }, { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }], apple: "/icons/apple-touch-icon.png" },
};
export const viewport = { themeColor: "#C4704F" };

export default function RootLayout({ children }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* Decides the intro mode BEFORE the page paints (full / short / none), so there is no flash. Details: components/Intro.js */}
        <script dangerouslySetInnerHTML={{ __html: `(function(){try{var d=document.documentElement,s=sessionStorage;var h=new Date().getHours();d.dataset.tod=h<12?"morning":h<18?"afternoon":"dusk";if(location.pathname==="/"&&!location.search){window.__homes=fetch("/api/properties",{cache:"no-store"}).then(function(r){if(!r.ok)throw new Error("x");return r.json()})}if(location.pathname!=="/"){s.setItem("aangan_intro_seen","1");return}if(/[?&]intro=1/.test(location.search)){d.dataset.intro="full";g();return}if(s.getItem("aangan_intro_seen"))return;d.dataset.intro=localStorage.getItem("aangan_visited")?"short":"full";g()}catch(e){}function g(){var x=document.createElement("script");x.src="/vendor/gsap.min.js";x.async=true;document.head.appendChild(x)}})()` }} />
        {/* Fonts: Fraunces (headings), Plus Jakarta Sans (body), Mukta (Hindi). System fonts are the offline fallback. */}
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500;9..144,600&family=Mukta:wght@400;600&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" />
        {/* 360° viewer (Pannellum) styles */}
        <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/pannellum/2.5.6/pannellum.css" />
      </head>
      <body>
        <AppProvider>
          <PwaBars />
          <Suspense fallback={<header className="site-header"><span className="brand"><Logo /></span></header>}>
            <Header />
          </Suspense>
          <main id="app">{children}</main>
          <ScrollKeeper />
          <Extras />
          <SoundBoot />
          <StepInCleanup />
          <CompareTray />
          <footer className="site-footer">
            <div className="foot-inner">
              <div><strong className="foot-brand"><Logo /></strong><span className="small"> Step in before you move in.</span></div>
              <nav className="foot-links" aria-label="Footer">
                <Link href="/search?type=sale">Buy</Link><Link href="/search?type=rent">Rent</Link>
                <Link href="/favourites">Favourites</Link><Link href="/compare">Compare</Link><Link href="/visits">My visits</Link>
                <Link href="/account">Account</Link><Link href="/seller">List property</Link>
              </nav>
            </div>
            <div className="foot-bottom"><span className="small">Demo listings: sample homes, addresses and photos are for demonstration only. Aangan connects people; no payments happen here.</span> <InstallButton /></div>
            <div className="foot-bottom" style={{ marginTop: 4 }}><span className="small">Made with chai and care in India</span></div>
          </footer>
        </AppProvider>
        <Script src="https://cdnjs.cloudflare.com/ajax/libs/pannellum/2.5.6/pannellum.js" strategy="afterInteractive" />
      </body>
    </html>
  );
}
