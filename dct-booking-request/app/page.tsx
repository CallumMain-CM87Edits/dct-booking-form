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
    <div style={{ maxWidth: "1280px", margin: "24px auto", padding: "0 16px" }}>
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
              whiteSpace: "nowrap",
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
              whiteSpace: "nowrap",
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
                whiteSpace: "nowrap",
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
                  whiteSpace: "nowrap",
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
                  whiteSpace: "nowrap",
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
                <th style={{ padding: "10px 12px", whiteSpace: "nowrap" }}>
                  Reference
                </th>
                <th style={{ padding: "10px 12px", whiteSpace: "nowrap" }}>
                  Status
                </th>
                <th style={{ padding: "10px 12px", whiteSpace: "nowrap" }}>
                  Brand
                </th>
                <th style={{ padding: "10px 12px" }}>Booking &amp; Brief</th>
                <th style={{ padding: "10px 12px", whiteSpace: "nowrap" }}>
                  Schedule &amp; Location
                </th>
                <th style={{ padding: "10px 12px", whiteSpace: "nowrap" }}>
                  Requester
                </th>
                <th
                  style={{
                    padding: "10px 12px",
                    textAlign: "right",
                    whiteSpace: "nowrap",
                  }}
                >
                  Action
                </th>
              </tr>
            </thead>
            <tbody>
              {filteredBookings.map((booking) => {
                const statusMeta = getStatusMeta(booking.status);
                const isMultiDay =
                  booking.endDate && booking.endDate !== booking.date;
                const locationText =
                  booking.locationMode === "Online Only"
                    ? "Online Only"
                    : booking.locationAddress || "Physical Location";

                return (
                  <tr
                    key={booking.reference}
                    style={{ borderBottom: "1px solid var(--color-border)" }}
                  >
                    <td
                      style={{
                        padding: "10px 12px",
                        fontFamily: "monospace",
                        fontSize: "12px",
                        fontWeight: 700,
                        whiteSpace: "nowrap",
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
                    <td style={{ padding: "10px 12px", whiteSpace: "nowrap" }}>
                      <span
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "4px",
                          padding: "3px 9px",
                          borderRadius: "999px",
                          fontSize: "11px",
                          fontWeight: 700,
                          whiteSpace: "nowrap",
                          backgroundColor: statusMeta.bgVar,
                          border: `1px solid ${statusMeta.borderVar}`,
                          color: statusMeta.textVar,
                        }}
                      >
                        <span>{statusMeta.symbol}</span>
                        <span>{statusMeta.label}</span>
                      </span>
                    </td>
                    <td style={{ padding: "10px 12px", whiteSpace: "nowrap" }}>
                      <div style={{ fontWeight: 600 }}>{booking.brand}</div>
                      <div
                        style={{
                          fontSize: "11px",
                          color: "var(--color-text-subtle)",
                        }}
                      >
                        {booking.classification}
                      </div>
                    </td>
                    <td
                      style={{
                        padding: "10px 12px",
                        minWidth: "220px",
                        maxWidth: "340px",
                      }}
                    >
                      <div
                        style={{
                          fontWeight: 600,
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                        title={booking.bookingType}
                      >
                        {booking.bookingType}
                      </div>
                      <div
                        style={{
                          fontSize: "12px",
                          color: "var(--color-text-subtle)",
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
                      <div style={{ fontWeight: 500 }}>
                        {formatDisplayDate(booking.date)}
                        {isMultiDay
                          ? ` → ${formatDisplayDate(booking.endDate)}`
                          : ""}{" "}
                        <span
                          style={{
                            fontSize: "11px",
                            color: "var(--color-text-subtle)",
                          }}
                        >
                          ({booking.timeRange})
                        </span>
                      </div>
                      <div
                        style={{
                          fontSize: "11px",
                          color: "var(--color-text-subtle)",
                          maxWidth: "210px",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                        title={locationText}
                      >
                        {locationText}
                      </div>
                    </td>
                    <td style={{ padding: "10px 12px", whiteSpace: "nowrap" }}>
                      <div style={{ fontWeight: 500 }}>
                        {booking.requesterName}
                      </div>
                      <div
                        style={{
                          fontSize: "11px",
                          color: "var(--color-text-subtle)",
                        }}
                      >
                        {booking.requesterEmail}
                      </div>
                    </td>
                    <td
                      style={{
                        padding: "10px 12px",
                        textAlign: "right",
                        whiteSpace: "nowrap",
                      }}
                    >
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
                        Review &rarr;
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
