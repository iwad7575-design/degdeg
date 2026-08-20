import type { Metadata } from "next";
import { Lexend, Source_Sans_3 } from "next/font/google";
import "./globals.css";
import { ChunkReloadGuard } from "@/components/ChunkReloadGuard";

// "Corporate Trust" pairing (ui-ux-pro-max skill): Lexend is designed and
// tested for reading-proficiency gains -- a deliberate choice for a
// bilingual, mixed-literacy audience reading urgent health/climate
// information, not just an aesthetic pick.
const heading = Lexend({
  variable: "--font-heading",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
});

const body = Source_Sans_3({
  variable: "--font-body",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

export const metadata: Metadata = {
  metadataBase: new URL("https://www.degdegai.com"),
  title: "Degdeg — AI Climate-Health Early Warning, Built for Ethiopia",
  description:
    "Degdeg turns open climate forecasts into anticipated health impacts and plain-Somali advisories for health workers, DRM officers, and communities — first deployed across 100 woredas in the Somali Region, built to scale nationally.",
  icons: {
    // Setting this object at all suppresses Next.js's automatic
    // app/icon.svg file-convention detection (it replaces, not merges) --
    // so icon.svg has to be listed explicitly here or it silently drops
    // out of <head> entirely. Confirmed live: before this line, the only
    // icon-related tag Next.js emitted was apple-touch-icon.
    icon: "/icon.svg",
    apple: "/logos/apple-touch-icon.png",
  },
  twitter: {
    card: "summary_large_image",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${heading.variable} ${body.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <ChunkReloadGuard />
        {children}
      </body>
    </html>
  );
}
