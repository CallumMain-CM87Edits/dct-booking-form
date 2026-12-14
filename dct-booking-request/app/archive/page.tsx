"use client";

import React, { useEffect, useMemo, useState } from "react";
import { BookingSubmissionResult } from "@/types/booking";
import {
  formatDisplayDate,
  getEffectiveBookingCategory,
  getStatusMeta,
} from "@/lib/utils";
import { readJsonResponse } from "@/lib/http-json";

interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: "ADMIN" | "AV_STAFF" | "BOOKING";
}

const STAGE_FILTERS = [
  "ALL",
  "Upcoming",
  "Awaiting Assets",
  "Assets in Review",
  "Event Complete",
  "Pending",
  "Approved",
  "Amended",
  "Postponed",
  "Rejected",
] as const;

export default function EventArchivePage() {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [bookings, setBookings] = useState<BookingSubmissionResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [stageFilter, setStageFilter] = useState<string>("ALL");
  const [brandFilter, setBrandFilter] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");

  useEffect(() => {
    let active = true;
    async function loadArchive() {
      try {
        const [meRes, bookingsRes] = await Promise.all([
          fetch("/api/auth/me"),
          fetch("/api/bookings"),
        ]);

        if (!active) return;

        if (meRes.ok) {
          const meData = await readJsonResponse<{ user?: SessionUser | null }>(meRes);
          setUser(meData?.user || null);
        }

        if (!bookingsRes.ok) {
          const errData = await readJsonResponse<{ error?: string }>(bookingsRes);
          setError(errData?.error || "Unable to load event archive.");
          setLoading(false);
          return;
        }

        const data = await readJsonResponse<
          BookingSubmissionResult[] | { bookings?: BookingSubmissionResult[] }
        >(bookingsRes);
        const list = Array.isArray(data)
          ? data
          : Array.isArray(data?.bookings)
          ? data.bookings
          : [];
        setBookings(list);
        setLoading(false);
      } catch {
        if (active) {
          setError("Network error while loading event archive.");
          setLoading(false);
        }
      }
    }

    loadArchive();
    return () => {
      active = false;
    };
  }, []);

  const enrichedBookings = useMemo(() => {
    const nowMs = Date.now();
    return bookings.map((b) => {
      const stage = getEffectiveBookingCategory(b, nowMs);
      return { booking: b, stage };
    });
  }, [bookings]);

  const stageCounts = useMemo(() => {
    const counts: Record<string, number> = { ALL: enrichedBookings.length };
    for (const s of STAGE_FILTERS) {
      if (s === "ALL") continue;
      counts[s] = enrichedBookings.filter((item) => item.stage === s).length;
    }
    return counts;
  }, [enrichedBookings]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrichedBookings
      .filter(({ booking, stage }) => {
        if (stageFilter !== "ALL" && stage !== stageFilter) return false;
        if (brandFilter !== "ALL" && booking.brand !== brandFilter) return false;
        if (!q) return true;
        return (
          booking.reference.toLowerCase().includes(q) ||
          booking.requesterName.toLowerCase().includes(q) ||
          booking.requesterEmail.toLowerCase().includes(q) ||
          booking.bookingType.toLowerCase().includes(q) ||
          booking.bookingDetails.toLowerCase().includes(q) ||
          (booking.locationAddress || "").toLowerCase().includes(q) ||
          stage.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => (b.booking.date || "").localeCompare(a.booking.date || ""));
  }, [enrichedBookings, stageFilter, brandFilter, searchQuery]);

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
            Event Archive
          </h1>
          <p
            style={{
              fontSize: "13px",
              color: "var(--color-text-subtle)",
              margin: "4px 0 0",
            }}
          >
            Complete history of every event across all lifecycle stages{user ? ` · Signed in as ${user.name}` : ""}.
          </p>
        </div>

        <div style={{ display: "flex", gap: "8px" }}>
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
            Booking Queue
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

      {/* Stage Filter Strip */}
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: "8px",
          marginBottom: "16px",
        }}
      >
        {STAGE_FILTERS.map((st) => {
          const active = stageFilter === st;
          return (
            <button
              key={st}
              type="button"
              onClick={() => setStageFilter(st)}
              style={{
                padding: "6px 12px",
                borderRadius: "4px",
                border: active
                  ? "1px solid var(--color-primary)"
                  : "1px solid var(--color-border)",
                backgroundColor: active
                  ? "var(--color-primary)"
                  : "var(--color-bg-card)",
                color: active ? "#ffffff" : "var(--color-text-main)",
                fontSize: "12px",
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              {st === "ALL" ? "All Events" : st} ({stageCounts[st] ?? 0})
            </button>
          );
        })}
      </div>

      {/* Brand & Search Bar */}
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: "10px",
          alignItems: "center",
          marginBottom: "16px",
          backgroundColor: "var(--color-bg-card)",
          border: "1px solid var(--color-border)",
          borderRadius: "8px",
          padding: "10px 12px",
        }}
      >
        <select
          aria-label="Filter archive by brand"
          value={brandFilter}
          onChange={(e) => setBrandFilter(e.target.value)}
          style={{
            padding: "7px 10px",
            borderRadius: "4px",
            border: "1px solid var(--color-border)",
            backgroundColor: "var(--color-bg-canvas)",
            color: "var(--color-text-main)",
            fontSize: "13px",
          }}
        >
          <option value="ALL">All Brands</option>
          <option value="Energy Voice">Energy Voice</option>
          <option value="E-FWD">E-FWD</option>
          <option value="Bunkered">Bunkered</option>
          <option value="Scots Mag">Scots Mag</option>
        </select>

        <input
          type="search"
          placeholder="Search reference, requester, stage, brief, or location..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          style={{
            flex: "1 1 240px",
            minWidth: 0,
            padding: "7px 12px",
            borderRadius: "4px",
            border: "1px solid var(--color-border)",
            backgroundColor: "var(--color-bg-canvas)",
            color: "var(--color-text-main)",
            fontSize: "13px",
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

      <div
        style={{
          backgroundColor: "var(--color-bg-card)",
          border: "1px solid var(--color-border)",
          borderRadius: "8px",
          overflow: "hidden",
          boxShadow: "var(--shadow-card)",
        }}
      >
        {loading ? (
          <div style={{ padding: "24px", fontSize: "14px" }}>
            Loading event archive...
          </div>
        ) : filteredItems.length === 0 ? (
          <div
            style={{
              padding: "28px",
              textAlign: "center",
              fontSize: "14px",
              color: "var(--color-text-subtle)",
            }}
          >
            No events match the selected stage or search filter.
          </div>
        ) : (
          <div>
            {filteredItems.map(({ booking, stage }, idx) => {
              const stageMeta = getStatusMeta(stage);
              const approvalMeta = getStatusMeta(booking.status);
              const isMultiDay = booking.endDate && booking.endDate !== booking.date;

              return (
                <div
                  key={booking.reference}
                  style={{
                    padding: "14px 16px",
                    borderBottom:
                      idx === filteredItems.length - 1
                        ? "none"
                        : "1px solid var(--color-border)",
                    display: "flex",
                    flexDirection: "column",
                    gap: "8px",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      flexWrap: "wrap",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: "8px",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        flexWrap: "wrap",
                        alignItems: "center",
                        gap: "8px",
                      }}
                    >
                      <a
                        href={`/bookings/${encodeURIComponent(booking.reference)}`}
                        style={{
                          fontFamily: "monospace",
                          fontSize: "13px",
                          fontWeight: 700,
                          color: "var(--color-primary)",
                          textDecoration: "underline",
                        }}
                      >
                        {booking.reference}
                      </a>

                      {/* Stage Flag */}
                      <span
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "4px",
                          padding: "2px 9px",
                          borderRadius: "999px",
                          fontSize: "11px",
                          fontWeight: 700,
                          backgroundColor: stageMeta.bgVar,
                          border: `1px solid ${stageMeta.borderVar}`,
                          color: stageMeta.textVar,
                        }}
                      >
                        <span>Stage: {stage}</span>
                      </span>

                      {/* Booking Approval Flag */}
                      <span
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "4px",
                          padding: "2px 8px",
                          borderRadius: "4px",
                          fontSize: "11px",
                          fontWeight: 600,
                          backgroundColor: approvalMeta.bgVar,
                          border: `1px solid ${approvalMeta.borderVar}`,
                          color: approvalMeta.textVar,
                        }}
                      >
                        {approvalMeta.symbol} {approvalMeta.label}
                      </span>

                      <span
                        style={{
                          fontSize: "12px",
                          fontWeight: 600,
                          padding: "2px 8px",
                          borderRadius: "4px",
                          backgroundColor: "var(--color-bg-canvas)",
                          border: "1px solid var(--color-border)",
                        }}
                      >
                        {booking.brand} · {booking.classification}
                      </span>
                    </div>

                    <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                      <span style={{ fontSize: "12px", fontWeight: 600 }}>
                        {formatDisplayDate(booking.date)}
                        {isMultiDay
                          ? ` → ${formatDisplayDate(booking.endDate)}`
                          : ""}{" "}
                        ({booking.timeRange})
                      </span>
                      <a
                        href={`/bookings/${encodeURIComponent(booking.reference)}`}
                        style={{
                          padding: "5px 11px",
                          borderRadius: "4px",
                          border: "1px solid var(--color-border)",
                          backgroundColor: "var(--color-bg-canvas)",
                          color: "var(--color-text-main)",
                          fontSize: "12px",
                          fontWeight: 600,
                          textDecoration: "none",
                        }}
                      >
                        Open &rarr;
                      </a>
                    </div>
                  </div>

                  <div>
                    <strong style={{ fontSize: "13px" }}>
                      {booking.bookingType}:{" "}
                    </strong>
                    <span
                      style={{
                        fontSize: "13px",
                        color: "var(--color-text-subtle)",
                      }}
                    >
                      {booking.bookingDetails}
                    </span>
                  </div>

                  <div
                    style={{
                      display: "flex",
                      flexWrap: "wrap",
                      justifyContent: "space-between",
                      gap: "8px",
                      fontSize: "12px",
                      color: "var(--color-text-subtle)",
                    }}
                  >
                    <span>
                      <strong>Requester:</strong> {booking.requesterName} (
                      {booking.requesterEmail})
                    </span>
                    {booking.frameioUrl && booking.frameioUrl.trim() && (
                      <a
                        href={
                          /^https?:\/\//i.test(booking.frameioUrl.trim())
                            ? booking.frameioUrl.trim()
                            : `https://${booking.frameioUrl.trim()}`
                        }
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          padding: "4px 10px",
                          borderRadius: "4px",
                          backgroundColor: "var(--color-primary)",
                          color: "#ffffff",
                          fontSize: "11px",
                          fontWeight: 700,
                          textDecoration: "none",
                          whiteSpace: "nowrap",
                        }}
                      >
                        View Frame Assets
                        <span className="sr-only"> (opens in new tab)</span>
                      </a>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
