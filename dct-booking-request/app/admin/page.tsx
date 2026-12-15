"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  AssignedStaffMember,
  BookingStatus,
  BookingSubmissionResult,
} from "@/types/booking";
import { formatDisplayDate, getStatusMeta, isUpcomingOrTodayEvent } from "@/lib/utils";
import { readJsonResponse } from "@/lib/http-json";

interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: "ADMIN" | "AV_STAFF" | "BOOKING";
}

function getSubmissionTimestamp(b: BookingSubmissionResult): number {
  if (b.submittedAt) {
    const parsed = Date.parse(b.submittedAt);
    if (!Number.isNaN(parsed)) return parsed;
  }
  return 0;
}

export default function AdminQueuePage() {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [bookings, setBookings] = useState<BookingSubmissionResult[]>([]);
  const [staffUsers, setStaffUsers] = useState<AssignedStaffMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyRef, setBusyRef] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState<string>("ACTIVE");
  const [brandFilter, setBrandFilter] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [sortOrder, setSortOrder] = useState<
    "SHOOT_ASC" | "SHOOT_DESC" | "SUBMITTED_DESC" | "SUBMITTED_ASC"
  >("SHOOT_ASC");

  useEffect(() => {
    let active = true;

    async function loadQueue() {
      try {
        const [meRes, bookingsRes, usersRes] = await Promise.all([
          fetch("/api/auth/me"),
          fetch("/api/bookings"),
          fetch("/api/users"),
        ]);

        if (!active) return;

        if (meRes.ok) {
          const meData = await readJsonResponse<{ user?: SessionUser | null }>(meRes);
          const sessionUser: SessionUser | null = meData?.user || null;
          setUser(sessionUser);
          if (
            sessionUser &&
            sessionUser.role !== "ADMIN" &&
            sessionUser.role !== "AV_STAFF"
          ) {
            window.location.href = "/";
            return;
          }
        }

        if (!bookingsRes.ok) {
          const errData = await readJsonResponse<{ error?: string }>(bookingsRes);
          setError(errData?.error || "Unable to load production queue.");
          setLoading(false);
          return;
        }

        const bookingsData = await readJsonResponse<BookingSubmissionResult[] | { bookings?: BookingSubmissionResult[] }>(bookingsRes);
        const items: BookingSubmissionResult[] = Array.isArray(bookingsData)
          ? bookingsData
          : Array.isArray(bookingsData?.bookings)
          ? bookingsData.bookings
          : [];
        setBookings(items);

        if (usersRes.ok) {
          const usersData = await readJsonResponse<Array<{ id: string; name: string; email: string; role: string }> | { users?: Array<{ id: string; name: string; email: string; role: string }> }>(usersRes);
          const allUsers: Array<{
            id: string;
            name: string;
            email: string;
            role: string;
          }> = Array.isArray(usersData)
            ? usersData
            : Array.isArray(usersData?.users)
            ? usersData.users
            : [];
          setStaffUsers(
            allUsers
              .filter((u) => u.role === "ADMIN" || u.role === "AV_STAFF")
              .map(({ id, name, email }) => ({ id, name, email }))
          );
        }

        setLoading(false);
      } catch {
        if (active) {
          setError("Network error while loading production queue.");
          setLoading(false);
        }
      }
    }

    loadQueue();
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
      postponed: bookings.filter((b) => b.status === "Postponed").length,
      rejected: bookings.filter((b) => b.status === "Rejected").length,
    };
  }, [bookings]);

  const sortedAndFilteredBookings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return bookings
      .filter((b) => {
        if (statusFilter === "ACTIVE") return b.status !== "Rejected";
        if (statusFilter !== "ALL" && b.status !== statusFilter) return false;
        return true;
      })
      .filter((b) => {
        if (brandFilter !== "ALL" && b.brand !== brandFilter) return false;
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
      .sort((a, b) => {
        if (sortOrder === "SHOOT_ASC") {
          const shootCmp = (a.date || "").localeCompare(b.date || "");
          if (shootCmp !== 0) return shootCmp;
        }

        if (sortOrder === "SHOOT_DESC") {
          const shootCmp = (b.date || "").localeCompare(a.date || "");
          if (shootCmp !== 0) return shootCmp;
        }

        const timeA = getSubmissionTimestamp(a);
        const timeB = getSubmissionTimestamp(b);
        if (timeA !== timeB) {
          return sortOrder === "SUBMITTED_ASC" ? timeA - timeB : timeB - timeA;
        }

        const rawSubCmp = (b.submittedAt || "").localeCompare(
          a.submittedAt || ""
        );
        if (rawSubCmp !== 0) {
          return sortOrder === "SUBMITTED_ASC" ? -rawSubCmp : rawSubCmp;
        }

        return (a.date || "").localeCompare(b.date || "");
      });
  }, [bookings, statusFilter, brandFilter, searchQuery, sortOrder]);

  const handleQuickStatus = async (
    reference: string,
    nextStatus: BookingStatus
  ) => {
    setBusyRef(reference);
    setError(null);
    try {
      const res = await fetch(
        `/api/bookings/${encodeURIComponent(reference)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: nextStatus }),
        }
      );
      const data = await readJsonResponse<{ error?: string; booking?: BookingSubmissionResult }>(res);
      setBusyRef(null);
      if (!res.ok) {
        setError(data?.error || "Failed to update status.");
        return;
      }
      if (data?.booking) {
        const updatedBooking = data.booking;
        setBookings((prev) =>
          prev.map((item) =>
            item.reference === reference ? updatedBooking : item
          )
        );
      }
    } catch {
      setBusyRef(null);
      setError("Network error while updating booking status.");
    }
  };

  const handleCardFilterClick = (key: string) => {
    setStatusFilter((prev) => (prev === key ? "ACTIVE" : key));
  };

  const summaryCards = [
    { key: "Pending", label: "Pending Review", count: counts.pending },
    { key: "Approved", label: "Approved", count: counts.approved },
    { key: "Amended", label: "Amendments", count: counts.amended },
    { key: "Postponed", label: "Postponed", count: counts.postponed },
    { key: "ALL", label: "All Bookings", count: counts.total },
  ];

  return (
    <div style={{ maxWidth: "1260px", margin: "24px auto", padding: "0 16px" }}>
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
          <h1 style={{ fontSize: "21px", fontWeight: 700, margin: 0 }}>
            Production Queue &amp; Approvals
          </h1>
          <p
            style={{
              fontSize: "13px",
              color: "var(--color-text-subtle)",
              margin: "4px 0 0",
            }}
          >
            {user
              ? `Signed in as ${user.name} (${user.role}) — Ordered by shoot date (earliest first by default).`
              : "Manage incoming booking approvals, crew assignments, and post-production review links."}
          </p>
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
          <a
            href="/archive"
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
            Event Archive
          </a>
          <a
            href="/"
            style={{
              padding: "8px 12px",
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
            &larr; Dashboard
          </a>
          <a
            href="/calendar"
            style={{
              padding: "8px 12px",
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
          {user?.role === "ADMIN" && (
            <a
              href="/bulk-upload"
              style={{
                padding: "8px 12px",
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
          )}
        </div>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))",
          gap: "12px",
          marginBottom: "18px",
        }}
      >
        {summaryCards.map((card) => {
          const isSelected = statusFilter === card.key;
          return (
            <button
              key={card.key}
              type="button"
              onClick={() => handleCardFilterClick(card.key)}
              aria-pressed={isSelected}
              style={{
                textAlign: "left",
                backgroundColor: isSelected
                  ? "rgba(0, 90, 158, 0.06)"
                  : "var(--color-bg-card)",
                border: isSelected
                  ? "2px solid var(--color-primary)"
                  : "1px solid var(--color-border)",
                borderRadius: "8px",
                padding: isSelected ? "11px 13px" : "12px 14px",
                cursor: "pointer",
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: "6px",
                }}
              >
                <span
                  style={{
                    fontSize: "12px",
                    fontWeight: isSelected ? 700 : 500,
                    color: isSelected
                      ? "var(--color-primary)"
                      : "var(--color-text-subtle)",
                  }}
                >
                  {card.label}
                </span>
                {isSelected && (
                  <span
                    style={{
                      fontSize: "10px",
                      fontWeight: 700,
                      padding: "1px 6px",
                      borderRadius: "999px",
                      backgroundColor: "var(--color-primary)",
                      color: "#ffffff",
                    }}
                  >
                    Filtered
                  </span>
                )}
              </div>
              <div
                style={{
                  fontSize: "22px",
                  fontWeight: 700,
                  marginTop: "2px",
                  color: isSelected
                    ? "var(--color-primary)"
                    : "var(--color-text-main)",
                }}
              >
                {card.count}
              </div>
            </button>
          );
        })}
      </div>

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
          <option value="ACTIVE">
            Active (Pending, Amended, Postponed &amp; Approved)
          </option>
          <option value="ALL">All Bookings (Including Cancelled)</option>
          <option value="Pending">Pending Only</option>
          <option value="Approved">Approved Only</option>
          <option value="Amended">Amended Only</option>
          <option value="Postponed">Postponed Only</option>
          <option value="Rejected">Cancelled / Rejected Only</option>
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
          <option value="Bunkered">Bunkered</option>
          <option value="Scots Mag">Scots Mag</option>
        </select>

        <select
          aria-label="Sort order"
          value={sortOrder}
          onChange={(e) =>
            setSortOrder(
              e.target.value as
                | "SHOOT_ASC"
                | "SHOOT_DESC"
                | "SUBMITTED_DESC"
                | "SUBMITTED_ASC"
            )
          }
          style={{
            padding: "7px 10px",
            borderRadius: "4px",
            border: "1px solid var(--color-border)",
            backgroundColor: "var(--color-bg-canvas)",
            color: "var(--color-text-main)",
            fontSize: "13px",
          }}
        >
          <option value="SHOOT_ASC">Sort: Shoot Date (Earliest First)</option>
          <option value="SHOOT_DESC">Sort: Shoot Date (Newest First)</option>
          <option value="SUBMITTED_DESC">Sort: Recently Submitted First</option>
          <option value="SUBMITTED_ASC">Sort: Earliest Submitted First</option>
        </select>

        <input
          type="search"
          placeholder="Search reference, requester, brief, or location..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          style={{
            flex: "1 1 200px",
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
            Loading production queue...
          </div>
        ) : sortedAndFilteredBookings.length === 0 ? (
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
          <div>
            {sortedAndFilteredBookings.map((booking, idx) => {
              const statusMeta = getStatusMeta(booking.status);
              const isMultiDay =
                booking.endDate && booking.endDate !== booking.date;
              const locationText =
                booking.locationMode === "Online Only"
                  ? "Online Only"
                  : booking.locationAddress || "Physical Location";
              const isBusy = busyRef === booking.reference;

              const assignedNames =
                booking.assignedStaff && booking.assignedStaff.length > 0
                  ? booking.assignedStaff.map((s) => s.name).join(", ")
                  : staffUsers.length > 0
                  ? "Unassigned"
                  : "None";

              return (
                <div
                  key={booking.reference}
                  style={{
                    padding: "14px 16px",
                    borderBottom:
                      idx === sortedAndFilteredBookings.length - 1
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
                          whiteSpace: "nowrap",
                        }}
                      >
                        {booking.reference}
                      </a>

                      <span
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "4px",
                          padding: "2px 9px",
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

                      <span
                        style={{
                          fontSize: "12px",
                          fontWeight: 600,
                          padding: "2px 8px",
                          borderRadius: "4px",
                          backgroundColor: "var(--color-bg-canvas)",
                          border: "1px solid var(--color-border)",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {booking.brand} · {booking.classification}
                      </span>
                    </div>

                    <div
                      style={{
                        display: "flex",
                        flexWrap: "wrap",
                        alignItems: "center",
                        gap: "8px",
                        marginLeft: "auto",
                      }}
                    >
                      <span
                        style={{
                          fontSize: "12px",
                          fontWeight: 600,
                          whiteSpace: "nowrap",
                        }}
                      >
                        Shoot: {formatDisplayDate(booking.date)}
                        {isMultiDay
                          ? ` → ${formatDisplayDate(booking.endDate)}`
                          : ""}{" "}
                        <span style={{ color: "var(--color-text-subtle)" }}>
                          ({booking.timeRange})
                        </span>
                      </span>

                      {booking.status !== "Approved" && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            handleQuickStatus(booking.reference, "Approved")
                          }
                          style={{
                            padding: "4px 10px",
                            borderRadius: "4px",
                            border: "1px solid var(--status-approved-border)",
                            backgroundColor: "var(--status-approved-bg)",
                            color: "var(--status-approved-text)",
                            fontSize: "12px",
                            fontWeight: 700,
                            cursor: isBusy ? "not-allowed" : "pointer",
                            whiteSpace: "nowrap",
                          }}
                        >
                          Approve
                        </button>
                      )}

                      <a
                        href={`/bookings/${encodeURIComponent(booking.reference)}`}
                        style={{
                          display: "inline-block",
                          padding: "4px 10px",
                          borderRadius: "4px",
                          border: "1px solid var(--color-border)",
                          backgroundColor: "var(--color-bg-canvas)",
                          color: "var(--color-text-main)",
                          fontSize: "12px",
                          fontWeight: 600,
                          textDecoration: "none",
                          whiteSpace: "nowrap",
                        }}
                      >
                        Open / Edit &rarr;
                      </a>
                    </div>
                  </div>

                  <div style={{ minWidth: 0 }}>
                    <span style={{ fontSize: "13px", fontWeight: 700 }}>
                      {booking.bookingType}:{" "}
                    </span>
                    <span
                      style={{
                        fontSize: "13px",
                        color: "var(--color-text-subtle)",
                        wordBreak: "break-word",
                      }}
                    >
                      {booking.bookingDetails.length > 180
                        ? `${booking.bookingDetails.slice(0, 180)}…`
                        : booking.bookingDetails}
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
                      <strong>Location:</strong> {locationText} ·{" "}
                      <strong>Crew:</strong> {assignedNames}
                    </span>
                    <span>
                      <strong>Submitted:</strong>{" "}
                      {booking.submittedAt
                        ? formatDisplayDate(booking.submittedAt)
                        : "—"}{" "}
                      · <strong>Requester:</strong> {booking.requesterName} (
                      {booking.requesterEmail})
                    </span>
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