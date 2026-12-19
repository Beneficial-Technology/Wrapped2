import type { Metadata, Viewport } from "next";
import { IBM_Plex_Mono, Manrope, Michroma } from "next/font/google";
import { BRAND, COPY } from "@/lib/copy";
import "./globals.css";

const michroma = Michroma({ weight: "400", subsets: ["latin"], variable: "--font-michroma", display: "swap" });
const manrope = Manrope({ subsets: ["latin"], variable: "--font-manrope", display: "swap" });
const plexMono = IBM_Plex_Mono({ weight: ["400", "500"], subsets: ["latin"], variable: "--font-plex-mono", display: "swap" });

const site = process.env.NEXT_PUBLIC_SITE_URL ?? BRAND.url;

export const metadata: Metadata = {
  metadataBase: new URL(site),
  title: { default: COPY.title, template: `%s · ${BRAND.name}` },
  description: COPY.description,
  applicationName: BRAND.name,
  authors: [{ name: BRAND.bylineName, url: BRAND.bylineUrl }],
  creator: BRAND.bylineName,
  keywords: ["Wrapped", "Spotify Wrapped", "year in review", "Meta-Wrapped", "2026 recap", "data", "Beneficial.Technology"],
  openGraph: {
    type: "website",
    siteName: BRAND.name,
    title: "WRAPPED² · Because one surveillance slideshow wasn't enough",
    description: COPY.kicker + " " + "Log into every app, get the ultimate Meta-Wrapped. " + BRAND.byline + ".",
    url: site,
    images: [{ url: "/api/og?ratio=wide", width: 1600, height: 900, alt: "WRAPPED² · The Meta-Wrapped" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "WRAPPED² · The Meta-Wrapped",
    description: "Every app made you a Wrapped. We made a Wrapped of the Wrappeds. " + BRAND.byline + ".",
    images: ["/api/og?ratio=wide"],
  },
};

export const viewport: Viewport = {
  themeColor: "#0A0A0A",
  colorScheme: "dark",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${michroma.variable} ${manrope.variable} ${plexMono.variable}`}>
      <body className="bg-void font-sans text-bone antialiased">
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:bg-acid focus:px-4 focus:py-2 focus:text-void">
          Skip to content
        </a>
        {children}
      </body>
    </html>
  );
}
