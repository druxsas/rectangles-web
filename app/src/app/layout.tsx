import type { Metadata } from "next";
import { Anton, Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { SmoothScroll } from "@/components/smooth-scroll";
import { ThemeProvider } from "@/components/theme-provider";
import { publicUrl } from "@/lib/site";
import { themeInitScript } from "@/lib/theme";

// Display / headlines. Anton ships a single (heavy) weight; bold synthesis
// is disabled on <html> so "font-black" headings don't get faux-emboldened.
const display = Anton({
  variable: "--font-display",
  subsets: ["latin"],
  weight: "400",
});

const sans = Inter({
  variable: "--font-sans",
  subsets: ["latin"],
});

const mono = JetBrains_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
});

const TITLE = "Rectangle's — Cultures that connect";
const DESCRIPTION = "Walk into a 3D store. Skate, music, video games and retro computing: turn the boards around, play the arcades, take a bag home.";
const FACADE = { url: "/og/facade.jpg", width: 1200, height: 630, alt: "Rectangle's storefront at night, seen from the street" };

export const metadata: Metadata = {
  metadataBase: new URL(publicUrl()),
  title: TITLE,
  description: DESCRIPTION,
  authors: [{ name: "Daniel Rolón" }],
  openGraph: { type: "website", siteName: "Rectangle's", title: TITLE, description: DESCRIPTION, images: [FACADE] },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION, images: [FACADE] },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // suppressHydrationWarning is required because the inline script below
    // mutates `data-theme` before React hydrates, which would otherwise be
    // flagged as a hydration mismatch.
    <html
      lang="en"
      data-theme="dark"
      suppressHydrationWarning
      className={`${display.variable} ${sans.variable} ${mono.variable} h-full antialiased`}
      style={{ fontSynthesisWeight: "none" }}
    >
      <body>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
        <ThemeProvider>
          <SmoothScroll>{children}</SmoothScroll>
        </ThemeProvider>
      </body>
    </html>
  );
}
