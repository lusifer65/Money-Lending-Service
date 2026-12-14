import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import Script from "next/script";
import { LANG_STORAGE_KEY } from "@/lib/i18n";
import "./globals.css";

export const metadata: Metadata = {
  // Neutral on purpose: the tab title and page source must not say what this site is.
  title: "Portal",
  robots: { index: false, follow: false, nocache: true, noarchive: true, nosnippet: true, noimageindex: true, googleBot: { index: false, follow: false } },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#1d5fd1" };

// Runs before first paint: applies the language saved in localStorage (English by default),
// so there is no flash of the wrong language.
const LANG_BOOT = `try{var l=localStorage.getItem(${JSON.stringify(LANG_STORAGE_KEY)})==="hi"?"hi":"en";var d=document.documentElement;d.dataset.lang=l;d.lang=l==="hi"?"hi-IN":"en-IN";}catch(e){}`;

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const nonce = (await headers()).get("x-nonce") ?? undefined; // also forces per-request rendering for the CSP nonce
  return (
    <html lang="en-IN" data-lang="en" suppressHydrationWarning>
      <body>
        <Script id="lang-boot" strategy="beforeInteractive" nonce={nonce}>{LANG_BOOT}</Script>
        {children}
      </body>
    </html>
  );
}
