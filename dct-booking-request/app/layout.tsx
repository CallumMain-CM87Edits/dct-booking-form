import type { Metadata } from "next";
import "./globals.css";
import { NavBar } from "@/components/nav-bar";

export const metadata: Metadata = {
  title: "Energy Video Production System",
  description: "Editorial & Commercial Video Booking Request System",
  robots: {
    index: false,
    follow: false,
    nocache: true,
    googleBot: {
      index: false,
      follow: false,
      noimageindex: true,
    },
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        <NavBar />
        <main style={{ padding: "32px 16px", maxWidth: "880px", margin: "0 auto" }}>
          {children}
        </main>
      </body>
    </html>
  );
}
