import type { Metadata } from "next";
import { Montserrat, Cormorant_Garamond, Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap"
});

const montserrat = Montserrat({
  subsets: ["latin"],
  variable: "--font-montserrat",
  weight: ["400", "500", "600"],
  display: "swap"
});

const cormorant = Cormorant_Garamond({
  subsets: ["latin"],
  variable: "--font-cormorant",
  weight: ["400", "500"],
  style: ["italic", "normal"],
  display: "swap"
});

export const metadata: Metadata = {
  title: "MYMUN Secretariat Portal",
  description: "Leadership dashboard for the Malaysia Youth MUN Conference.",
  robots: { index: false, follow: false, nocache: true, noarchive: true, nosnippet: true }
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${montserrat.variable} ${cormorant.variable}`}>
      <body>{children}</body>
    </html>
  );
}
