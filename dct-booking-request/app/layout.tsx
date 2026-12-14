import type { Metadata } from "next";
import "./globals.css";
import { NavBar } from "@/components/nav-bar";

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
    <html lang="en-GB">
      <body>
        <NavBar />
        {children}
      </body>
    </html>
  );
}
