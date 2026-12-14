"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import BulkBookingUpload from "@/components/bulk-booking-upload";
import { readJsonResponse } from "@/lib/http-json";

interface CurrentUser {
  id: string;
  email: string;
  name: string;
  role: "ADMIN" | "AV_STAFF" | "BOOKING";
}

export default function BulkUploadPage() {
  const router = useRouter();
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/me")
      .then(async (res) => {
        if (!res.ok) {
          router.replace("/login");
          return null;
        }
        return readJsonResponse<{ user?: CurrentUser }>(res);
      })
      .then((data) => {
        if (!active || !data) return;
        if (data?.user?.role !== "ADMIN") {
          router.replace("/");
          return;
        }
        setUser(data.user);
        setCheckingAuth(false);
      })
      .catch(() => {
        if (active) router.replace("/login");
      });

    return () => {
      active = false;
    };
  }, [router]);

  if (checkingAuth || !user) {
    return (
      <div style={{ maxWidth: "960px", margin: "32px auto", padding: "0 16px" }}>
        <p style={{ fontSize: "14px", color: "var(--color-text-subtle)" }}>
          Verifying administrator access...
        </p>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: "1100px", margin: "24px auto", padding: "0 16px" }}>
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "space-between",
          alignItems: "center",
          gap: "12px",
          marginBottom: "18px",
        }}
      >
        <div>
          <h1 style={{ fontSize: "22px", fontWeight: 700, margin: 0 }}>
            Bulk Booking Import
          </h1>
          <p
            style={{
              fontSize: "13px",
              color: "var(--color-text-subtle)",
              margin: "4px 0 0",
            }}
          >
            Signed in as {user.name} ({user.role})
          </p>
        </div>

        <div style={{ display: "flex", gap: "10px" }}>
          <a
            href="/admin"
            style={{
              padding: "8px 14px",
              borderRadius: "4px",
              border: "1px solid var(--color-border)",
              backgroundColor: "var(--color-bg-card)",
              color: "var(--color-text-main)",
              fontSize: "13px",
              fontWeight: 600,
              textDecoration: "none",
            }}
          >
            &larr; Production Queue
          </a>
          <a
            href="/"
            style={{
              padding: "8px 14px",
              borderRadius: "4px",
              border: "1px solid var(--color-border)",
              backgroundColor: "var(--color-bg-card)",
              color: "var(--color-text-main)",
              fontSize: "13px",
              fontWeight: 600,
              textDecoration: "none",
            }}
          >
            Dashboard
          </a>
        </div>
      </div>

      <BulkBookingUpload />
    </div>
  );
}
