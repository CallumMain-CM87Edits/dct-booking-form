import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "DCT Media Production Portal",
  description: "Editorial & Commercial Video Booking Request Form",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        <header style={{
          backgroundColor: "var(--color-bg-card)",
          borderBottom: "1px solid var(--color-border)",
          height: "48px",
          display: "flex",
          alignItems: "center",
          padding: "0 24px",
          position: "sticky",
          top: 0,
          zIndex: 100
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <div style={{
              width: "22px",
              height: "22px",
              backgroundColor: "var(--color-primary)",
              color: "#fff",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: "11px",
              fontWeight: "bold",
              borderRadius: "3px"
            }}>
              DCT
            </div>
            <span style={{ fontSize: "14px", fontWeight: 600 }}>DCT Media Production Operations</span>
          </div>
        </header>
        <main style={{ padding: "32px 16px", maxWidth: "860px", margin: "0 auto" }}>
          {children}
        </main>
      </body>
    </html>
  );
}
