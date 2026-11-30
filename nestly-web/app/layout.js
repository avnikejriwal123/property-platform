import { Suspense } from "react";
import Link from "next/link";
import Script from "next/script";
import "./globals.css";
import AppProvider from "@/components/AppProvider";
import Header from "@/components/Header";
import { PwaBars, InstallButton } from "@/components/Pwa";

export const metadata = {
  title: "Aangan — Step in before you move in.",
  description: "Aangan: step in before you move in. Buy or rent homes, explore them in a virtual tour, and book a visit.",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/icons/icon-192.png", apple: "/icons/apple-touch-icon.png" },
};
export const viewport = { themeColor: "#3f5f57" };

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <head>
        {/* 360° viewer (Pannellum) styles */}
        <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/pannellum/2.5.6/pannellum.css" />
      </head>
      <body>
        <AppProvider>
          <PwaBars />
          <Suspense fallback={<header className="site-header"><span className="brand">Aangan</span></header>}>
            <Header />
          </Suspense>
          <main id="app">{children}</main>
          <footer className="site-footer">
            <div className="foot-inner">
              <div><strong className="foot-brand">Aangan</strong><span className="small"> Step in before you move in.</span></div>
              <nav className="foot-links" aria-label="Footer">
                <Link href="/search?type=sale">Buy</Link><Link href="/search?type=rent">Rent</Link>
                <Link href="/favourites">Favourites</Link><Link href="/compare">Compare</Link><Link href="/visits">My visits</Link>
                <Link href="/account">Account</Link><Link href="/seller">List property</Link>
              </nav>
            </div>
            <div className="foot-bottom"><span className="small">Demo listings: sample homes, addresses and photos are for demonstration only. Aangan connects people; no payments happen here.</span> <InstallButton /></div>
          </footer>
        </AppProvider>
        <Script src="https://cdnjs.cloudflare.com/ajax/libs/pannellum/2.5.6/pannellum.js" strategy="afterInteractive" />
      </body>
    </html>
  );
}
