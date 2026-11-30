import { Suspense } from "react";
import Link from "next/link";
import Script from "next/script";
import "./globals.css";
import AppProvider from "@/components/AppProvider";
import Header from "@/components/Header";
import { PwaBars, InstallButton } from "@/components/Pwa";

export const metadata = {
  title: "Nestly — Find what fits. Visit it.",
  description: "Residential property marketplace: buy or rent, compare, enquire and book a visit.",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/icons/icon-192.png", apple: "/icons/apple-touch-icon.png" },
};
export const viewport = { themeColor: "#1f6f5b" };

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
          <Suspense fallback={<header className="site-header"><span className="brand">🏠 Nestly</span></header>}>
            <Header />
          </Suspense>
          <main id="app">{children}</main>
          <footer className="site-footer">
            <div className="foot-grid">
              <div><strong>🏠 Nestly</strong><p className="small">Find what fits. Walk through it. Visit it.<br />A discovery and connection platform: no payments or transactions happen here.</p></div>
              <div><strong>Explore</strong><Link href="/search?type=sale">Buy</Link><Link href="/search?type=rent">Rent</Link><Link href="/search?category=luxury">Luxury</Link><Link href="/search?bedrooms=studio">Studios</Link></div>
              <div><strong>Your account</strong><Link href="/favourites">Favourites</Link><Link href="/compare">Compare</Link><Link href="/visits">My visits</Link></div>
              <div><strong>Sellers</strong><Link href="/seller">List your property</Link><Link href="/seller">Seller dashboard</Link></div>
            </div>
            <div className="foot-bottom"><span className="small">Sample listings, addresses and 360° rooms are demonstration data.</span> <InstallButton /></div>
          </footer>
        </AppProvider>
        <Script src="https://cdnjs.cloudflare.com/ajax/libs/pannellum/2.5.6/pannellum.js" strategy="afterInteractive" />
      </body>
    </html>
  );
}
