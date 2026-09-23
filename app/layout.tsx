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
  title: "Degdeg — Climate–Health Early Warning for Eastern and Southern Africa",
  description:
    "Degdeg turns satellite Earth observation and climate forecasts into anticipated health impacts and protocol-cited advisories. Operational in Ethiopia's Somali Region, with partner districts live in Kenya, Uganda and South Africa.",
  icons: {
    // Setting this object at all suppresses Next.js's automatic
    // app/icon.svg file-convention detection (it replaces, not merges) --
    // so icon.svg has to be listed explicitly here or it silently drops
    // out of <head> entirely. Confirmed live: before this line, the only
    // icon-related tag Next.js emitted was apple-touch-icon.
    icon: "/icon.svg",
    apple: "/logos/apple-touch-icon.png",
  },
  // Explicit OG/Twitter blocks rather than letting Next.js fall back to
  // title/description alone -- a link to degdegai.com is how most reviewers
  // first meet the project, and the unfurl has to carry the four-country
  // positioning, not just the page title.
  openGraph: {
    type: "website",
    siteName: "Degdeg",
    title: "Degdeg — Climate–Health Early Warning for Eastern and Southern Africa",
    description:
      "Degdeg turns satellite Earth observation and climate forecasts into anticipated health impacts and protocol-cited advisories. Operational in Ethiopia's Somali Region, with partner districts live in Kenya, Uganda and South Africa.",
    url: "https://www.degdegai.com",
  },
  twitter: {
    card: "summary_large_image",
    title: "Degdeg — Climate–Health Early Warning for Eastern and Southern Africa",
    description:
      "Degdeg turns satellite Earth observation and climate forecasts into anticipated health impacts and protocol-cited advisories. Operational in Ethiopia's Somali Region, with partner districts live in Kenya, Uganda and South Africa.",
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
