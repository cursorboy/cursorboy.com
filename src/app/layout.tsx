import type { Metadata, Viewport } from "next";
import { Hedvig_Letters_Sans, National_Park } from "next/font/google";
import { person } from "@/content/portfolio";
import Providers from "@/components/Providers";
import SiteChrome from "@/components/SiteChrome";
import Flock from "@/components/Flock";
import Strays from "@/components/Strays";
import Pointer from "@/components/Pointer";
import EasterEggs from "@/components/EasterEggs";
import "./globals.css";

const display = National_Park({
  subsets: ["latin"],
  variable: "--font-display",
  weight: ["500", "700", "800"],
  display: "swap",
});

const body = Hedvig_Letters_Sans({
  subsets: ["latin"],
  variable: "--font-body",
  weight: "400",
  display: "swap",
});

const name = `${person.first} ${person.last}`;

export const metadata: Metadata = {
  title: `${name} · ${person.role}`,
  description: `${name}. ${person.role}.`,
  authors: [{ name }],
  openGraph: {
    title: `${name} · ${person.role}`,
    description: `${name}. ${person.role}.`,
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: "#f1f5f9",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      className={`${display.variable} ${body.variable}`}
      suppressHydrationWarning
    >
      <body>
        {/* keep a page's words back until the cursors are here to type them */}
        <script
          dangerouslySetInnerHTML={{
            __html: `if("highlights" in CSS&&!matchMedia("(prefers-reduced-motion: reduce)").matches)document.documentElement.dataset.build="wait"`,
          }}
        />
        <Providers>
          <SiteChrome />
          {children}
          <Flock />
          <EasterEggs />
          <Strays />
          <Pointer />
        </Providers>
      </body>
    </html>
  );
}
