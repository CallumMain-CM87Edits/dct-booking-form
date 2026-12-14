import type { Metadata } from "next";
import { Figtree, Barlow_Condensed } from "next/font/google";
import "./globals.css";
import { NavBar } from "@/components/nav-bar";

const figtree = Figtree({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-figtree",
  display: "swap",
});

const barlowCondensed = Barlow_Condensed({
  subsets: ["latin"],
  weight: ["600", "700", "800"],
  variable: "--font-display",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Energy Video Production Desk | Energy Voice & E-FWD",
  description:
    "Editorial and commercial video production booking, crew scheduling, and asset delivery desk for Energy Voice and E-FWD.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en-GB"
      className={`${figtree.variable} ${barlowCondensed.variable}`}
    >
      <body>
        <NavBar />
        {children}
      </body>
    </html>
  );
}
