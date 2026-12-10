"use client";

import React, { useEffect, useMemo, useState } from "react";
import { BookingSubmissionResult } from "@/types/booking";
import { formatDisplayDate, getStatusMeta } from "@/lib/utils";

interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: "ADMIN" | "AV_STAFF" | "BOOKING";
}

export default function DashboardPage() {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [bookings, setBookings] = useState<BookingSubmissionResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState<string>("ACTIVE");
  const [brandFilter, setBrandFilter] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");

  useEffect(() => {
    let active = true;
    async function loadDashboard() {
      try {
        const [meRes, bookingsRes] = await Promise.all([
          fetch("/api/auth/me"),
          fetch("/api/bookings"),
        ]);

        if (!active) return;

        if (meRes.ok) {
          const meData = await meRes.json();
          setUser(meData.user || null);
        }

        if (!bookingsRes.ok) {
          const errData = await bookingsRes.json().catch(() => ({}));
          setError(errData.error || "Unable to load bookings.");
          setLoading(false);
          return;
        }

        const bookingsData = await bookingsRes.json();
        const items: BookingSubmissionResult[] = Array.isArray(bookingsData)
          ? bookingsData
          : Array.isArray(bookingsData.bookings)
          ? bookingsData.bookings
          : [];
        setBookings(items);
        setLoading(false);
      } catch {
        if (active) {
          setError("Network error while loading dashboard.");
          setLoading(false);
        }
      }
    }

    loadDashboard();
    return () => {
      active = false;
    };
  }, []);

  const counts = useMemo(() => {
    return {
      total: bookings.length,
      pending: bookings.filter((b) => b.status === "Pending").length,
      approved: bookings.filter((b) => b.status === "Approved").length,
      amended: bookings.filter((b) => b.status === "Amended").length,
      rejected: bookings.filter((b) => b.status === "Rejected").length,
    };
  }, [bookings]);

  // Keep ALL non-rejected bookings (including past shoot dates like 2026-12-09) visible by default
  const filteredBookings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return bookings
      .filter((b) => {
        if (statusFilter === "ACTIVE") {
          return b.status !== "Rejected";
        }
        if (statusFilter !== "ALL" && b.status !== statusFilter) {
          return false;
        }
        return true;
      })
      .filter((b) => {
        if (brandFilter !== "ALL" && b.brand !== brandFilter) {
          return false;
        }
        return true;
      })
      .filter((b) => {
        if (!q) return true;
        return (
          b.reference.toLowerCase().includes(q) ||
          b.requesterName.toLowerCase().includes(q) ||
          b.requesterEmail.toLowerCase().includes(q) ||
          b.bookingType.toLowerCase().includes(q) ||
          b.bookingDetails.toLowerCase().includes(q) ||
          (b.locationAddress || "").toLowerCase().includes(q)
        );
      })
      .sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  }, [bookings, statusFilter, brandFilter, searchQuery]);

  return (
    <div style={{ maxWidth: "1200px", margin: "24px auto", padding: "0 16px" }}>
      {/* Header Bar */}
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "space-between",
          alignItems: "center",
          gap: "12px",
          marginBottom: "20px",
        }}
      >
        <div>
          <h1 style={{ fontSize: "22px", fontWeight: 700, margin: 0 }}>
            Energy Video Production Dashboard
          </h1>
          <p
            style={{
              fontSize: "13px",
              color: "var(--color-text-subtle)",
              margin: "4px 0 0",
            }}
          >
            {user
              ? `Signed in as ${user.name} (${user.role}) — All active and past shoots remain accessible for post-production review.`
              : "Overview of Energy Voice and E-FWD production bookings"}
          </p>
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
          <a
            href="/new"
            style={{
              padding: "9px 16px",
              borderRadius: "4px",
              backgroundColor: "var(--color-primary)",
              color: "#ffffff",
              fontSize: "13px",
              fontWeight: 600,
              textDecoration: "none",
            }}
          >
            + New Booking Request
          </a>
          <a
            href="/calendar"
            style={{
              padding: "9px 14px",
              borderRadius: "4px",
              border: "1px solid var(--color-border)",
              backgroundColor: "var(--color-bg-card)",
              color: "var(--color-text-main)",
              fontSize: "13px",
              fontWeight: 600,
              textDecoration: "none",
            }}
          >
            Schedule Calendar
          </a>
          {(user?.role === "ADMIN" || user?.role === "AV_STAFF") && (
            <a
              href="/admin"
              style={{
                padding: "9px 14px",
                borderRadius: "4px",
                border: "1px solid var(--color-border)",
                backgroundColor: "var(--color-bg-card)",
                color: "var(--color-text-main)",
                fontSize: "13px",
                fontWeight: 600,
                textDecoration: "none",
              }}
            >
              Production Queue
            </a>
          )}
          {user?.role === "ADMIN" && (
            <>
              <a
                href="/bulk-upload"
                style={{
                  padding: "9px 14px",
                  borderRadius: "4px",
                  border: "1px solid var(--color-border)",
                  backgroundColor: "var(--color-bg-card)",
                  color: "var(--color-text-main)",
                  fontSize: "13px",
                  fontWeight: 600,
                  textDecoration: "none",
                }}
              >
                Bulk CSV Upload
              </a>
              <a
                href="/users"
                style={{
                  padding: "9px 14px",
                  borderRadius: "4px",
                  border: "1px solid var(--color-border)",
                  backgroundColor: "var(--color-bg-card)",
                  color: "var(--color-text-main)",
                  fontSize: "13px",
                  fontWeight: 600,
                  textDecoration: "none",
                }}
              >
                Manage Users
              </a>
            </>
          )}
        </div>
      </div>

      {/* Summary Cards */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))",
          gap: "12px",
          marginBottom: "20px",
        }}
      >
        <div
          style={{
            backgroundColor: "var(--color-bg-card)",
            border: "1px solid var(--color-border)",
            borderRadius: "8px",
            padding: "14px 16px",
          }}
        >
          <div style={{ fontSize: "12px", color: "var(--color-text-subtle)" }}>
            Pending Review
          </div>
          <div style={{ fontSize: "24px", fontWeight: 700, marginTop: "4px" }}>
            {counts.pending}
          </div>
        </div>

        <div
          style={{
            backgroundColor: "var(--color-bg-card)",
            border: "1px solid var(--color-border)",
            borderRadius: "8px",
            padding: "14px 16px",
          }}
        >
          <div style={{ fontSize: "12px", color: "var(--color-text-subtle)" }}>
            Approved / In Production
          </div>
          <div style={{ fontSize: "24px", fontWeight: 700, marginTop: "4px" }}>
            {counts.approved}
          </div>
        </div>

        <div
          style={{
            backgroundColor: "var(--color-bg-card)",
            border: "1px solid var(--color-border)",
            borderRadius: "8px",
            padding: "14px 16px",
          }}
        >
          <div style={{ fontSize: "12px", color: "var(--color-text-subtle)" }}>
            Amendments Requested
          </div>
          <div style={{ fontSize: "24px", fontWeight: 700, marginTop: "4px" }}>
            {counts.amended}
          </div>
        </div>

        <div
          style={{
            backgroundColor: "var(--color-bg-card)",
            border: "1px solid var(--color-border)",
            borderRadius: "8px",
            padding: "14px 16px",
          }}
        >
          <div style={{ fontSize: "12px", color: "var(--color-text-subtle)" }}>
            Total Bookings
          </div>
          <div style={{ fontSize: "24px", fontWeight: 700, marginTop: "4px" }}>
            {counts.total}
          </div>
        </div>
      </div>

      {/* Filters */}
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
          padding: "12px 14px",
        }}
      >
        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          style={{
            padding: "7px 10px",
            borderRadius: "4px",
            border: "1px solid var(--color-border)",
            backgroundColor: "var(--color-bg-canvas)",
            color: "var(--color-text-main)",
            fontSize: "13px",
          }}
        >
          <option value="ACTIVE">Active (Pending, Amended &amp; Approved)</option>
          <option value="ALL">All Bookings (Including Rejected)</option>
          <option value="Pending">Pending Only</option>
          <option value="Approved">Approved Only</option>
          <option value="Amended">Amended Only</option>
          <option value="Rejected">Rejected Only</option>
        </select>

        <select
          aria-label="Filter by brand"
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
        </select>

        <input
          type="search"
          placeholder="Search reference, requester, brief, or location..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          style={{
            flex: "1 1 240px",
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

      {/* Bookings Table */}
      <div
        style={{
          backgroundColor: "var(--color-bg-card)",
          border: "1px solid var(--color-border)",
          borderRadius: "8px",
          overflowX: "auto",
          boxShadow: "var(--shadow-card)",
        }}
      >
        {loading ? (
          <div style={{ padding: "24px", fontSize: "14px" }}>
            Loading bookings...
          </div>
        ) : filteredBookings.length === 0 ? (
          <div
            style={{
              padding: "28px",
              textAlign: "center",
              fontSize: "14px",
              color: "var(--color-text-subtle)",
            }}
          >
            No bookings match the current filter.
          </div>
        ) : (
          <table
            style={{
              width: "100%",
              borderCollapse: "collapse",
              fontSize: "13px",
              textAlign: "left",
            }}
          >
            <thead>
              <tr
                style={{
                  backgroundColor: "var(--color-bg-canvas)",
                  borderBottom: "1px solid var(--color-border)",
                }}
              >
                <th style={{ padding: "10px 12px" }}>Reference</th>
                <th style={{ padding: "10px 12px" }}>Status</th>
                <th style={{ padding: "10px 12px" }}>Brand</th>
                <th style={{ padding: "10px 12px" }}>Booking Type</th>
                <th style={{ padding: "10px 12px" }}>Date &amp; Time</th>
                <th style={{ padding: "10px 12px" }}>Requester</th>
                <th style={{ padding: "10px 12px" }}>Location</th>
                <th style={{ padding: "10px 12px" }}>Review / Action</th>
              </tr>
            </thead>
            <tbody>
              {filteredBookings.map((booking) => {
                const statusMeta = getStatusMeta(booking.status);
                const isMultiDay =
                  booking.endDate && booking.endDate !== booking.date;
                return (
                  <tr
                    key={booking.reference}
                    style={{ borderBottom: "1px solid var(--color-border)" }}
                  >
                    <td
                      style={{
                        padding: "10px 12px",
                        fontFamily: "monospace",
                        fontWeight: 700,
                      }}
                    >
                      <a
                        href={`/bookings/${encodeURIComponent(booking.reference)}`}
                        style={{
                          color: "var(--color-primary)",
                          textDecoration: "underline",
                        }}
                      >
                        {booking.reference}
                      </a>
                    </td>
                    <td style={{ padding: "10px 12px" }}>
                      <span
                        style={{
                          display: "inline-block",
                          padding: "2px 8px",
                          borderRadius: "999px",
                          fontSize: "11px",
                          fontWeight: 700,
                          backgroundColor: statusMeta.bgVar,
                          border: `1px solid ${statusMeta.borderVar}`,
                          color: statusMeta.textVar,
                        }}
                      >
                        {statusMeta.symbol} {statusMeta.label}
                      </span>
                    </td>
                    <td style={{ padding: "10px 12px" }}>
                      <div>{booking.brand}</div>
                      <div
                        style={{
                          fontSize: "11px",
                          color: "var(--color-text-subtle)",
                        }}
                      >
                        {booking.classification}
                      </div>
                    </td>
                    <td style={{ padding: "10px 12px" }}>
                      <div style={{ fontWeight: 600 }}>
                        {booking.bookingType}
                      </div>
                      <div
                        style={{
                          fontSize: "12px",
                          color: "var(--color-text-subtle)",
                          maxWidth: "260px",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                        title={booking.bookingDetails}
                      >
                        {booking.bookingDetails}
                      </div>
                    </td>
                    <td style={{ padding: "10px 12px", whiteSpace: "nowrap" }}>
                      <div>
                        {formatDisplayDate(booking.date)}
                        {isMultiDay
                          ? ` → ${formatDisplayDate(booking.endDate)}`
                          : ""}
                      </div>
                      <div
                        style={{
                          fontSize: "11px",
                          color: "var(--color-text-subtle)",
                        }}
                      >
                        {booking.timeRange}
                      </div>
                    </td>
                    <td style={{ padding: "10px 12px" }}>
                      <div>{booking.requesterName}</div>
                      <div
                        style={{
                          fontSize: "11px",
                          color: "var(--color-text-subtle)",
                        }}
                      >
                        {booking.requesterEmail}
                      </div>
                    </td>
                    <td style={{ padding: "10px 12px" }}>
                      {booking.locationMode === "Online Only"
                        ? "Online Only"
                        : booking.locationAddress || "Physical Location"}
                    </td>
                    <td style={{ padding: "10px 12px", whiteSpace: "nowrap" }}>
                      <a
                        href={`/bookings/${encodeURIComponent(booking.reference)}`}
                        style={{
                          display: "inline-block",
                          padding: "5px 10px",
                          borderRadius: "4px",
                          border: "1px solid var(--color-border)",
                          backgroundColor: "var(--color-bg-canvas)",
                          color: "var(--color-text-main)",
                          fontSize: "12px",
                          fontWeight: 600,
                          textDecoration: "none",
                        }}
                      >
                        Open / Review &rarr;
                      </a>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
