"use client";

export const runtime = "edge";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { BookingSubmissionResult, MemberRecord } from "@/types/booking";
import { formatDisplayDate, getStatusMeta } from "@/lib/utils";
import { readJsonResponse } from "@/lib/http-json";

interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: "ADMIN" | "AV_STAFF" | "BOOKING";
}

interface FrameAssetItem {
  reference: string;
  brand: string;
  bookingType: string;
  date: string;
  frameioUrl: string;
}

function safeExternalUrl(raw?: string): string | null {
  const val = (raw || "").trim();
  if (!val) return null;
  return /^https?:\/\//i.test(val) ? val : `https://${val}`;
}

export default function IndividualMemberHubPage() {
  const params = useParams<{ slug: string }>();
  const slugParam = params?.slug ? decodeURIComponent(params.slug) : "";

  const [user, setUser] = useState<SessionUser | null>(null);
  const [member, setMember] = useState<MemberRecord | null>(null);
  const [bookings, setBookings] = useState<BookingSubmissionResult[]>([]);
  const [frameAssets, setFrameAssets] = useState<FrameAssetItem[]>([]);
  const [sharepointInput, setSharepointInput] = useState("");
  const [logoInput, setLogoInput] = useState("");
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!slugParam) return;
    let active = true;
    async function load() {
      try {
        const res = await fetch(`/api/members/${encodeURIComponent(slugParam)}`);
        const data = await readJsonResponse<{
          error?: string;
          member?: MemberRecord;
          bookings?: BookingSubmissionResult[];
          frameAssets?: FrameAssetItem[];
          currentUser?: SessionUser;
        }>(res);
        if (!active) return;
        if (!res.ok || !data?.member) {
          setError(data?.error || "Member not found.");
          setLoading(false);
          return;
        }
        setMember(data.member);
        setSharepointInput(data.member.sharepointUrl || "");
        setLogoInput(data.member.logoUrl || "");
        setBookings(Array.isArray(data.bookings) ? data.bookings : []);
        setFrameAssets(Array.isArray(data.frameAssets) ? data.frameAssets : []);
        setUser(data.currentUser || null);
        setLoading(false);
      } catch {
        if (active) {
          setError("Network error while loading member hub.");
          setLoading(false);
        }
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [slugParam]);

  const isAdmin = user?.role === "ADMIN";

  const handleSaveAdminFields = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!member || !isAdmin || saving) return;
    setSaving(true);
    setError(null);
    setSuccessMsg(null);

    try {
      const res = await fetch(`/api/members/${encodeURIComponent(member.slug)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sharepointUrl: sharepointInput.trim(),
          logoUrl: logoInput.trim(),
        }),
      });
      const data = await readJsonResponse<{ error?: string; member?: MemberRecord }>(res);
      setSaving(false);

      if (!res.ok || !data?.member) {
        setError(data?.error || "Failed to update SharePoint link.");
        return;
      }

      setMember(data.member);
      setSharepointInput(data.member.sharepointUrl || "");
      setLogoInput(data.member.logoUrl || "");
      setSuccessMsg("Member hub details updated.");
    } catch {
      setSaving(false);
      setError("Network error while updating member hub.");
    }
  };

  if (loading) {
    return (
      <div style={{ maxWidth: "1100px", margin: "24px auto", padding: "0 16px" }}>
        <p style={{ fontSize: "14px", color: "var(--color-text-subtle)" }}>
          Loading member hub...
        </p>
      </div>
    );
  }

  if (error && !member) {
    return (
      <div style={{ maxWidth: "1100px", margin: "24px auto", padding: "0 16px" }}>
        <div
          role="alert"
          style={{
            padding: "12px",
            borderRadius: "6px",
            backgroundColor: "var(--status-rejected-bg)",
            border: "1px solid var(--status-rejected-border)",
            color: "var(--status-rejected-text)",
            fontSize: "13px",
            fontWeight: 600,
            marginBottom: "14px",
          }}
        >
          {error}
        </div>
        <a
          href="/members"
          style={{
            display: "inline-block",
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
          &larr; Back to Member Hub
        </a>
      </div>
    );
  }

  if (!member) return null;

  const sharepointHref = safeExternalUrl(member.sharepointUrl);
  const websiteHref = safeExternalUrl(member.websiteUrl);
  const logoHref = safeExternalUrl(member.logoUrl);

  return (
    <div style={{ maxWidth: "1100px", margin: "24px auto", padding: "0 16px 48px" }}>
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
        <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
          {logoHref && (
            <div
              style={{
                width: "52px",
                height: "52px",
                borderRadius: "6px",
                border: "1px solid var(--color-border)",
                backgroundColor: "var(--color-bg-card)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                overflow: "hidden",
                padding: "4px",
              }}
            >
              <img
                src={logoHref}
                alt={`${member.companyName} logo`}
                style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain" }}
              />
            </div>
          )}
          <div>
            <h1 style={{ fontSize: "24px", fontWeight: 700, margin: 0 }}>
              {member.companyName}
            </h1>
            <p style={{ fontSize: "13px", color: "var(--color-text-subtle)", margin: "4px 0 0" }}>
              Member Hub
            </p>
          </div>
        </div>

        <a
          href="/members"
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
          &larr; All Members
        </a>
      </div>

      {error && (
        <div
          role="alert"
          style={{
            padding: "12px",
            borderRadius: "6px",
            backgroundColor: "var(--status-rejected-bg)",
            border: "1px solid var(--status-rejected-border)",
            color: "var(--status-rejected-text)",
            fontSize: "13px",
            fontWeight: 600,
            marginBottom: "14px",
          }}
        >
          {error}
        </div>
      )}

      {successMsg && (
        <div
          role="status"
          style={{
            padding: "12px",
            borderRadius: "6px",
            backgroundColor: "var(--status-approved-bg)",
            border: "1px solid var(--status-approved-border)",
            color: "var(--status-approved-text)",
            fontSize: "13px",
            fontWeight: 600,
            marginBottom: "14px",
          }}
        >
          {successMsg}
        </div>
      )}

      {/* Top Blurb (no indicator) & SharePoint Location */}
      <div
        style={{
          backgroundColor: "var(--color-bg-card)",
          border: "1px solid var(--color-border)",
          borderRadius: "8px",
          padding: "18px",
          marginBottom: "20px",
          boxShadow: "var(--shadow-card)",
          display: "flex",
          flexDirection: "column",
          gap: "14px",
        }}
      >
        {member.aiBlurb && (
          <p style={{ fontSize: "14px", lineHeight: 1.6, margin: 0 }}>
            {member.aiBlurb}
          </p>
        )}

        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "12px",
            paddingTop: "10px",
            borderTop: "1px solid var(--color-border)",
          }}
        >
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "10px" }}>
            {sharepointHref ? (
              <a
                href={sharepointHref}
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  padding: "9px 16px",
                  borderRadius: "4px",
                  backgroundColor: "var(--color-primary)",
                  color: "#ffffff",
                  fontSize: "13px",
                  fontWeight: 700,
                  textDecoration: "none",
                }}
              >
                Open SharePoint Location
                <span className="sr-only"> (opens in new tab)</span>
              </a>
            ) : (
              <span style={{ fontSize: "13px", color: "var(--color-text-subtle)" }}>
                No SharePoint location linked yet.
              </span>
            )}

            {websiteHref && (
              <a
                href={websiteHref}
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  padding: "9px 16px",
                  borderRadius: "4px",
                  border: "1px solid var(--color-border)",
                  backgroundColor: "var(--color-bg-canvas)",
                  color: "var(--color-text-main)",
                  fontSize: "13px",
                  fontWeight: 700,
                  textDecoration: "none",
                }}
              >
                Visit Member Website
                <span className="sr-only"> (opens in new tab)</span>
              </a>
            )}
          </div>
        </div>

        {/* Locked SharePoint & Logo editor strictly for ADMIN */}
        {isAdmin && (
          <form
            onSubmit={handleSaveAdminFields}
            style={{
              paddingTop: "12px",
              borderTop: "1px solid var(--color-border)",
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
              gap: "10px",
              alignItems: "end",
            }}
          >
            <div>
              <label htmlFor="member-sharepoint-edit" style={{ display: "block", fontSize: "12px", fontWeight: 600, marginBottom: "4px" }}>
                SharePoint Location URL (Admin Only)
              </label>
              <input
                id="member-sharepoint-edit"
                type="url"
                placeholder="https://dcthomson.sharepoint.com/..."
                value={sharepointInput}
                onChange={(e) => setSharepointInput(e.target.value)}
                style={{
                  width: "100%",
                  padding: "7px 10px",
                  borderRadius: "4px",
                  border: "1px solid var(--color-border)",
                  backgroundColor: "var(--color-bg-canvas)",
                  color: "var(--color-text-main)",
                  fontSize: "13px",
                }}
              />
            </div>

            <div>
              <label htmlFor="member-logo-edit" style={{ display: "block", fontSize: "12px", fontWeight: 600, marginBottom: "4px" }}>
                Logo Image URL (Admin Only)
              </label>
              <input
                id="member-logo-edit"
                type="url"
                placeholder="https://..."
                value={logoInput}
                onChange={(e) => setLogoInput(e.target.value)}
                style={{
                  width: "100%",
                  padding: "7px 10px",
                  borderRadius: "4px",
                  border: "1px solid var(--color-border)",
                  backgroundColor: "var(--color-bg-canvas)",
                  color: "var(--color-text-main)",
                  fontSize: "13px",
                }}
              />
            </div>

            <div>
              <button
                type="submit"
                disabled={saving}
                style={{
                  padding: "8px 14px",
                  borderRadius: "4px",
                  border: "none",
                  backgroundColor: "var(--color-primary)",
                  color: "#ffffff",
                  fontSize: "12px",
                  fontWeight: 700,
                  cursor: saving ? "not-allowed" : "pointer",
                }}
              >
                {saving ? "Saving..." : "Save SharePoint & Logo"}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Associated Frame.io Links */}
      <div
        style={{
          backgroundColor: "var(--color-bg-card)",
          border: "1px solid var(--color-border)",
          borderRadius: "8px",
          padding: "18px",
          marginBottom: "20px",
          boxShadow: "var(--shadow-card)",
        }}
      >
        <h2 style={{ fontSize: "17px", fontWeight: 700, margin: "0 0 12px" }}>
          Associated Frame.io Links ({frameAssets.length})
        </h2>
        {frameAssets.length === 0 ? (
          <p style={{ fontSize: "13px", color: "var(--color-text-subtle)", margin: 0 }}>
            No Frame.io links recorded against bookings for {member.companyName} yet.
          </p>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            {frameAssets.map((item, idx) => {
              const href = safeExternalUrl(item.frameioUrl);
              return (
                <div
                  key={`${item.reference}-${idx}`}
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: "10px",
                    padding: "10px 12px",
                    borderRadius: "6px",
                    backgroundColor: "var(--color-bg-canvas)",
                    border: "1px solid var(--color-border)",
                    fontSize: "13px",
                  }}
                >
                  <div>
                    <a
                      href={`/bookings/${encodeURIComponent(item.reference)}`}
                      style={{ fontFamily: "monospace", fontWeight: 700, color: "var(--color-primary)" }}
                    >
                      {item.reference}
                    </a>{" "}
                    <span>
                      · {item.brand} · {item.bookingType} ({formatDisplayDate(item.date)})
                    </span>
                  </div>
                  {href && (
                    <a
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{
                        padding: "5px 12px",
                        borderRadius: "4px",
                        backgroundColor: "var(--color-primary)",
                        color: "#ffffff",
                        fontSize: "12px",
                        fontWeight: 700,
                        textDecoration: "none",
                      }}
                    >
                      View Frame Assets
                      <span className="sr-only"> (opens in new tab)</span>
                    </a>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Associated Bookings */}
      <div
        style={{
          backgroundColor: "var(--color-bg-card)",
          border: "1px solid var(--color-border)",
          borderRadius: "8px",
          padding: "18px",
          boxShadow: "var(--shadow-card)",
        }}
      >
        <h2 style={{ fontSize: "17px", fontWeight: 700, margin: "0 0 12px" }}>
          Associated Bookings ({bookings.length})
        </h2>
        {bookings.length === 0 ? (
          <p style={{ fontSize: "13px", color: "var(--color-text-subtle)", margin: 0 }}>
            No bookings linked to {member.companyName} yet.
          </p>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
            {bookings.map((b) => {
              const meta = getStatusMeta(b.status);
              return (
                <div
                  key={b.reference}
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: "10px",
                    padding: "12px",
                    borderRadius: "6px",
                    backgroundColor: "var(--color-bg-canvas)",
                    border: "1px solid var(--color-border)",
                    fontSize: "13px",
                  }}
                >
                  <div>
                    <a
                      href={`/bookings/${encodeURIComponent(b.reference)}`}
                      style={{ fontFamily: "monospace", fontWeight: 700, color: "var(--color-primary)" }}
                    >
                      {b.reference}
                    </a>{" "}
                    <span
                      style={{
                        padding: "2px 8px",
                        borderRadius: "999px",
                        fontSize: "11px",
                        fontWeight: 700,
                        backgroundColor: meta.bgVar,
                        border: `1px solid ${meta.borderVar}`,
                        color: meta.textVar,
                      }}
                    >
                      {meta.label}
                    </span>
                    <div style={{ marginTop: "4px", color: "var(--color-text-subtle)" }}>
                      {b.brand} · {b.bookingType} — {formatDisplayDate(b.date)} ({b.timeRange})
                    </div>
                  </div>
                  <a
                    href={`/bookings/${encodeURIComponent(b.reference)}`}
                    style={{
                      padding: "6px 12px",
                      borderRadius: "4px",
                      border: "1px solid var(--color-border)",
                      backgroundColor: "var(--color-bg-card)",
                      color: "var(--color-text-main)",
                      fontSize: "12px",
                      fontWeight: 600,
                      textDecoration: "none",
                    }}
                  >
                    Open Booking &rarr;
                  </a>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
