"use client";

import React, { useEffect, useMemo, useState } from "react";
import type { MemberRecord } from "@/types/booking";
import { readJsonResponse } from "@/lib/http-json";

interface MemberWithCounts extends MemberRecord {
  bookingCount?: number;
  frameCount?: number;
}

function safeExternalUrl(raw?: string): string | null {
  const val = (raw || "").trim();
  if (!val) return null;
  return /^https?:\/\//i.test(val) ? val : `https://${val}`;
}

export default function MemberHubDirectoryPage() {
  const [members, setMembers] = useState<MemberWithCounts[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const res = await fetch("/api/members");
        const data = await readJsonResponse<{
          error?: string;
          members?: MemberWithCounts[];
        }>(res);
        if (!active) return;
        if (!res.ok) {
          setError(data?.error || "Failed to load Member Hub.");
          setLoading(false);
          return;
        }
        setMembers(Array.isArray(data?.members) ? data.members : []);
        setLoading(false);
      } catch {
        if (active) {
          setError("Network error while loading Member Hub.");
          setLoading(false);
        }
      }
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  const filteredMembers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return members;
    return members.filter(
      (m: MemberWithCounts) =>
        m.companyName.toLowerCase().includes(q) ||
        (m.aiBlurb || "").toLowerCase().includes(q)
    );
  }, [members, searchQuery]);

  return (
    <div style={{ maxWidth: "1260px", margin: "24px auto", padding: "0 16px 48px" }}>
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
            Member Hub
          </h1>
          <p
            style={{
              fontSize: "13px",
              color: "var(--color-text-subtle)",
              margin: "4px 0 0",
            }}
          >
            Company hubs, SharePoint locations, associated bookings, and Frame.io review links.
          </p>
        </div>

        <a
          href="/members/new"
          style={{
            padding: "8px 14px",
            borderRadius: "4px",
            backgroundColor: "var(--color-primary)",
            color: "#ffffff",
            fontSize: "13px",
            fontWeight: 700,
            textDecoration: "none",
          }}
        >
          + New Member
        </a>
      </div>

      {/* Search Bar at Top */}
      <div
        style={{
          backgroundColor: "var(--color-bg-card)",
          border: "1px solid var(--color-border)",
          borderRadius: "8px",
          padding: "12px 14px",
          marginBottom: "18px",
          boxShadow: "var(--shadow-card)",
        }}
      >
        <input
          type="search"
          aria-label="Search member companies"
          placeholder="Search member company name..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          style={{
            width: "100%",
            padding: "9px 12px",
            borderRadius: "4px",
            border: "1px solid var(--color-border)",
            backgroundColor: "var(--color-bg-canvas)",
            color: "var(--color-text-main)",
            fontSize: "14px",
          }}
        />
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
            marginBottom: "16px",
          }}
        >
          {error}
        </div>
      )}

      {loading ? (
        <div style={{ padding: "24px", fontSize: "14px" }}>Loading members...</div>
      ) : filteredMembers.length === 0 ? (
        <div
          style={{
            padding: "28px",
            textAlign: "center",
            backgroundColor: "var(--color-bg-card)",
            border: "1px solid var(--color-border)",
            borderRadius: "8px",
            fontSize: "14px",
            color: "var(--color-text-subtle)",
          }}
        >
          No members match &ldquo;{searchQuery}&rdquo;.
        </div>
      ) : (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(4, minmax(0, 1fr))",
            gap: "14px",
          }}
        >
          {filteredMembers.map((member: MemberWithCounts) => {
            const logoSrc = safeExternalUrl(member.logoUrl);
            const initials = member.companyName
              .split(/\s+/)
              .slice(0, 2)
              .map((w: string) => w[0] || "")
              .join("")
              .toUpperCase();

            return (
              <a
                key={member.id}
                href={`/members/${encodeURIComponent(member.slug)}`}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                  gap: "12px",
                  padding: "16px",
                  borderRadius: "8px",
                  backgroundColor: "var(--color-bg-card)",
                  border: "1px solid var(--color-border)",
                  boxShadow: "var(--shadow-card)",
                  textDecoration: "none",
                  color: "var(--color-text-main)",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                  <div
                    style={{
                      width: "44px",
                      height: "44px",
                      borderRadius: "6px",
                      border: "1px solid var(--color-border)",
                      backgroundColor: "var(--color-bg-canvas)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      overflow: "hidden",
                      flexShrink: 0,
                      fontSize: "13px",
                      fontWeight: 700,
                      color: "var(--color-primary)",
                    }}
                  >
                    {logoSrc ? (
                      <img
                        src={logoSrc}
                        alt={`${member.companyName} logo`}
                        style={{
                          maxWidth: "100%",
                          maxHeight: "100%",
                          objectFit: "contain",
                        }}
                      />
                    ) : (
                      <span>{initials || "CO"}</span>
                    )}
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div
                      style={{
                        fontSize: "15px",
                        fontWeight: 700,
                        lineHeight: 1.25,
                        wordBreak: "break-word",
                      }}
                    >
                      {member.companyName}
                    </div>
                  </div>
                </div>

                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    fontSize: "11px",
                    color: "var(--color-text-subtle)",
                    paddingTop: "8px",
                    borderTop: "1px solid var(--color-border)",
                  }}
                >
                  <span>{member.bookingCount ?? 0} bookings</span>
                  <span>{member.frameCount ?? 0} Frame links</span>
                </div>
              </a>
            );
          })}
        </div>
      )}
    </div>
  );
}
