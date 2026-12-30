import { Geist } from "next/font/google";
import { Instrument_Serif, Fraunces, Manrope, Bebas_Neue, Public_Sans } from "next/font/google";
import "./globals.css";
import { ContextMenuProvider } from "@/components/ContextMenu";
import { PHProvider } from "./posthog-provider";
import CookieBanner from "@/components/CookieBanner";
import { ASK_SCRIPT } from "@/lib/consentWords";
import SiteFooter from "@/components/SiteFooter";
import StudioBall from "@/components/StudioBall";
import StudioHomeBar from "@/components/StudioHomeBar";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const instrumentSerif = Instrument_Serif({
  variable: "--font-instrument-serif",
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
});

const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin"],
  style: ["normal", "italic"],
  display: "swap",
});

const manrope = Manrope({
  variable: "--font-manrope",
  subsets: ["latin"],
  display: "swap",
});

// The Music Tech Studio design system's two faces (8 Nov 2026): Bebas Neue for display,
// Public Sans for text. The older faces stay loaded for pages not yet moved over.
const bebas = Bebas_Neue({
  variable: "--font-bebas",
  subsets: ["latin"],
  weight: "400",
  display: "swap",
});

const publicSans = Public_Sans({
  variable: "--font-public",
  subsets: ["latin"],
  display: "swap",
});

export const metadata = {
  metadataBase: new URL('https://resources.musictechstudio.co.uk'),
  title: {
    default: 'Interactive Resources | A-Level Music Technology',
    template: '%s | Music Tech Studio',
  },
  description: "Interactive learning tools for Pearson Edexcel A-Level Music Technology. Practice EQ, synthesis, dynamics, and more.",
  openGraph: {
    title: 'Interactive Resources | A-Level Music Technology',
    description: 'Interactive learning tools for Pearson Edexcel A-Level Music Technology. Practice EQ, synthesis, dynamics, and more.',
    url: 'https://resources.musictechstudio.co.uk',
    siteName: 'Music Tech Studio',
    locale: 'en_GB',
    type: 'website',
    images: [{ url: 'https://musictechstudio.co.uk/files/og-share.jpg?v=3', width: 1200, height: 630, alt: 'Music Tech Studio: Edexcel A level Music Technology' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Interactive Resources | A-Level Music Technology',
    description: 'Interactive learning tools for Pearson Edexcel A-Level Music Technology. Practice EQ, synthesis, dynamics, and more.',
  },
  robots: {
    index: true,
    follow: true,
  },
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <head>
        {/* The cookie question, before the first paint: components/CookieBanner.jsx */}
        <script dangerouslySetInnerHTML={{ __html: ASK_SCRIPT }} />
        <link rel="preconnect" href="https://cdn.jsdelivr.net" />
        <link rel="dns-prefetch" href="https://cdn.jsdelivr.net" />
      </head>
      <body
        className={`${geistSans.variable} ${instrumentSerif.variable} ${fraunces.variable} ${manrope.variable} ${bebas.variable} ${publicSans.variable} antialiased`}
      >
        <CookieBanner />
        <PHProvider>
          <ContextMenuProvider>
            <StudioHomeBar />
            {children}
            <SiteFooter />
          </ContextMenuProvider>
        </PHProvider>
        <StudioBall />
      </body>
    </html>
  );
}
