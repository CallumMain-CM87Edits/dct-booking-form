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

const PAGE_SIZE = 15;

export default function DashboardPage() {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [bookings, setBookings] = useState<BookingSubmissionResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [ownerFilter, setOwnerFilter] = useState<"MINE" | "ALL">("MINE");
  const [statusFilter, setStatusFilter] = useState<string>("ACTIVE");
  const [brandFilter, setBrandFilter] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [sortOrder, setSortOrder] = useState<
    "UPCOMING_NEXT" | "DATE_DESC" | "SUBMITTED_DESC"
  >("UPCOMING_NEXT");
  const [currentPage, setCurrentPage] = useState<number>(1);

  // Workers AI Transcript Command Box state
  const [aiTranscriptOpen, setAiTranscriptOpen] = useState(false);
  const [aiTranscriptInput, setAiTranscriptInput] = useState("");
  const [aiTranscriptBusy, setAiTranscriptBusy] = useState(false);
  const [aiTranscriptError, setAiTranscriptError] = useState<string | null>(
    null
  );
  const [aiTranscriptSuccess, setAiTranscriptSuccess] = useState<{
    reference: string;
    summary: string;
  } | null>(null);

  async function fetchBookingsList() {
    const bookingsRes = await fetch("/api/bookings");
    if (!bookingsRes.ok) {
      const errData = await bookingsRes.json().catch(() => ({}));
      throw new Error(errData.error || "Unable to load bookings.");
    }
    const bookingsData = await bookingsRes.json();
    const items: BookingSubmissionResult[] = Array.isArray(bookingsData)
      ? bookingsData
      : Array.isArray(bookingsData.bookings)
      ? bookingsData.bookings
      : [];
    setBookings(items);
  }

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

  // Reset pagination to page 1 whenever filters, scope, sort, or search change
  useEffect(() => {
    setCurrentPage(1);
  }, [ownerFilter, statusFilter, brandFilter, searchQuery, sortOrder]);

  const handleAttachTranscript = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiTranscriptInput.trim() || aiTranscriptBusy) return;

    setAiTranscriptBusy(true);
    setAiTranscriptError(null);
    setAiTranscriptSuccess(null);

    try {
      const res = await fetch("/api/ai/booking-assist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "attach_transcript",
          text: aiTranscriptInput.trim(),
        }),
      });
      const data = await res.json();
      setAiTranscriptBusy(false);

      if (!res.ok) {
        setAiTranscriptError(
          data.error || "Unable to attach transcript to booking."
        );
        return;
      }

      setAiTranscriptSuccess({
        reference: data.reference,
        summary: data.summary,
      });
      setAiTranscriptInput("");
      await fetchBookingsList().catch(() => {});
    } catch {
      setAiTranscriptBusy(false);
      setAiTranscriptError("Network error while contacting Workers AI.");
    }
  };

  const isUsersBooking = (
    b: BookingSubmissionResult,
    currentUser: SessionUser | null
  ) => {
    if (!currentUser) return true;
    const email = currentUser.email.trim().toLowerCase();
    const name = currentUser.name.trim().toLowerCase();

    if (b.requesterEmail?.trim().toLowerCase() === email) return true;
    if (b.createdByEmail?.trim().toLowerCase() === email) return true;
    if (
      Array.isArray(b.assignedStaff) &&
      b.assignedStaff.some(
        (s) =>
          s.email?.trim().toLowerCase() === email ||
          s.name?.trim().toLowerCase() === name
      )
    ) {
      return true;
    }
    if (
      typeof b.additionalStaff === "string" &&
      name &&
      b.additionalStaff.toLowerCase().includes(name)
    ) {
      return true;
    }
    return false;
  };

  const myBookingsCount = useMemo(() => {
    if (!user) return bookings.length;
    return bookings.filter((b) => isUsersBooking(b, user)).length;
  }, [bookings, user]);

  const scopedBookings = useMemo(() => {
    if (ownerFilter === "MINE" && user) {
      return bookings.filter((b) => isUsersBooking(b, user));
    }
    return bookings;
  }, [bookings, ownerFilter, user]);

  const counts = useMemo(() => {
    return {
      total: scopedBookings.length,
      pending: scopedBookings.filter((b) => b.status === "Pending").length,
      approved: scopedBookings.filter((b) => b.status === "Approved").length,
      amended: scopedBookings.filter((b) => b.status === "Amended").length,
      postponed: scopedBookings.filter((b) => b.status === "Postponed").length,
      rejected: scopedBookings.filter((b) => b.status === "Rejected").length,
    };
  }, [scopedBookings]);

  const filteredBookings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const todayIso = new Date().toISOString().split("T")[0];

    return scopedBookings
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
      .sort((a, b) => {
        if (sortOrder === "SUBMITTED_DESC") {
          return (b.submittedAt || "").localeCompare(a.submittedAt || "");
        }
        if (sortOrder === "DATE_DESC") {
          return (b.date || "").localeCompare(a.date || "");
        }

        // Default: UPCOMING_NEXT
        // Upcoming / active-today bookings sorted ascending (soonest first),
        // followed by past bookings sorted descending (most recent past shoot first).
        const aEffectiveEnd = (a.endDate || a.date || "").split("T")[0];
        const bEffectiveEnd = (b.endDate || b.date || "").split("T")[0];
        const aStart = (a.date || "").split("T")[0];
        const bStart = (b.date || "").split("T")[0];

        const aIsUpcoming = aEffectiveEnd >= todayIso;
        const bIsUpcoming = bEffectiveEnd >= todayIso;

        if (aIsUpcoming && !bIsUpcoming) return -1;
        if (!aIsUpcoming && bIsUpcoming) return 1;

        if (aIsUpcoming && bIsUpcoming) {
          const startCmp = aStart.localeCompare(bStart);
          if (startCmp !== 0) return startCmp;
          return (a.timeRange || "").localeCompare(b.timeRange || "");
        }

        // Both in the past: most recent past shoot first
        const pastCmp = bStart.localeCompare(aStart);
        if (pastCmp !== 0) return pastCmp;
        return (b.timeRange || "").localeCompare(a.timeRange || "");
      });
  }, [scopedBookings, statusFilter, brandFilter, searchQuery, sortOrder]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredBookings.length / PAGE_SIZE)
  );
  const safeCurrentPage = Math.min(currentPage, totalPages);

  const paginatedBookings = useMemo(() => {
    const startIdx = (safeCurrentPage - 1) * PAGE_SIZE;
    return filteredBookings.slice(startIdx, startIdx + PAGE_SIZE);
  }, [filteredBookings, safeCurrentPage]);

  const handleCardFilterClick = (targetFilter: string) => {
    setStatusFilter((prev) => (prev === targetFilter ? "ACTIVE" : targetFilter));
  };

  const summaryCards = [
    {
      key: "Pending",
      label: "Pending Review",
      count: counts.pending,
      accentColor: "var(--status-pending-text, #b45309)",
    },
    {
      key: "Approved",
      label: "Approved / In Production",
      count: counts.approved,
      accentColor: "var(--status-approved-text, #15803d)",
    },
    {
      key: "Amended",
      label: "Amendments Requested",
      count: counts.amended,
      accentColor: "var(--status-amended-text, #1d4ed8)",
    },
    {
      key: "Postponed",
      label: "Postponed",
      count: counts.postponed,
      accentColor: "#6b21a8",
    },
    {
      key: "ALL",
      label: ownerFilter === "MINE" ? "My Total Bookings" : "All Total Bookings",
      count: counts.total,
      accentColor: "var(--color-primary)",
    },
  ];

  const rangeStart =
    filteredBookings.length === 0 ? 0 : (safeCurrentPage - 1) * PAGE_SIZE + 1;
  const rangeEnd = Math.min(
    safeCurrentPage * PAGE_SIZE,
    filteredBookings.length
  );

  return (
    <div style={{ width: "100%", maxWidth: "100%", margin: "20px auto" }}>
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
              ? `Signed in as ${user.name} (${user.role}) — Showing ${
                  ownerFilter === "MINE" ? "your bookings" : "all team bookings"
                }.`
              : "Overview of Energy Voice and E-FWD production bookings"}
          </p>
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
          <button
            type="button"
            onClick={() => setAiTranscriptOpen((prev) => !prev)}
            style={{
              padding: "8px 12px",
              borderRadius: "4px",
              border: "1px solid var(--color-border)",
              backgroundColor: "var(--color-bg-card)",
              color: "var(--color-primary)",
              fontSize: "13px",
              fontWeight: 700,
              cursor: "pointer",
              whiteSpace: "nowrap",
            }}
          >
            {aiTranscriptOpen ? "Hide AI Transcript Drop" : "✨ AI Transcript Drop"}
          </button>
          <a
            href="/new"
            style={{
              padding: "8px 14px",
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
          {(user?.role === "ADMIN" || user?.role === "AV_STAFF") && (
            <a
              href="/admin"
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
              Production Queue
            </a>
          )}
          {user?.role === "ADMIN" && (
            <>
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
              <a
                href="/users"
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
                Manage Users
              </a>
            </>
          )}
        </div>
      </div>

      {/* Collapsible Workers AI Transcript Attachment Bar */}
      {aiTranscriptOpen && (
        <form
          onSubmit={handleAttachTranscript}
          style={{
            backgroundColor: "var(--color-bg-card)",
            border: "1px solid var(--color-border)",
            borderRadius: "8px",
            padding: "16px",
            marginBottom: "18px",
            boxShadow: "var(--shadow-card)",
          }}
        >
          <div style={{ fontSize: "15px", fontWeight: 700, marginBottom: "4px" }}>
            ✨ Attach Meeting Transcript to a Booking
          </div>
          <p
            style={{
              fontSize: "12px",
              color: "var(--color-text-subtle)",
              margin: "0 0 10px",
            }}
          >
            Include the booking number or reference (e.g.,{" "}
            <em>
              &ldquo;Here&rsquo;s a meeting transcript, add it to booking
              270&rdquo;
            </em>
            ) and paste the transcript below.
          </p>

          <textarea
            rows={4}
            required
            value={aiTranscriptInput}
            onChange={(e) => setAiTranscriptInput(e.target.value)}
            placeholder="Here's a meeting transcript, add it to booking 270: [paste transcript text]..."
            style={{
              width: "100%",
              padding: "8px 10px",
              borderRadius: "4px",
              border: "1px solid var(--color-border)",
              backgroundColor: "var(--color-bg-canvas)",
              color: "var(--color-text-main)",
              fontSize: "13px",
              marginBottom: "10px",
            }}
          />

          {aiTranscriptError && (
            <div
              role="alert"
              style={{
                padding: "10px 12px",
                borderRadius: "6px",
                backgroundColor: "var(--status-rejected-bg)",
                border: "1px solid var(--status-rejected-border)",
                color: "var(--status-rejected-text)",
                fontSize: "13px",
                fontWeight: 600,
                marginBottom: "10px",
              }}
            >
              {aiTranscriptError}
            </div>
          )}

          {aiTranscriptSuccess && (
            <div
              role="status"
              style={{
                padding: "10px 12px",
                borderRadius: "6px",
                backgroundColor: "var(--status-approved-bg)",
                border: "1px solid var(--status-approved-border)",
                color: "var(--status-approved-text)",
                fontSize: "13px",
                marginBottom: "10px",
              }}
            >
              <strong>
                Attached summary to{" "}
                <a
                  href={`/bookings/${encodeURIComponent(
                    aiTranscriptSuccess.reference
                  )}`}
                  style={{ textDecoration: "underline", color: "inherit" }}
                >
                  {aiTranscriptSuccess.reference}
                </a>
              </strong>
              <div
                style={{
                  marginTop: "4px",
                  whiteSpace: "pre-wrap",
                  fontSize: "12px",
                }}
              >
                {aiTranscriptSuccess.summary}
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={aiTranscriptBusy || aiTranscriptInput.trim().length < 10}
            style={{
              padding: "8px 16px",
              borderRadius: "4px",
              border: "none",
              backgroundColor: "var(--color-primary)",
              color: "#ffffff",
              fontSize: "13px",
              fontWeight: 600,
              cursor: aiTranscriptBusy ? "not-allowed" : "pointer",
            }}
          >
            {aiTranscriptBusy ? "Processing & Attaching..." : "Attach to Booking"}
          </button>
        </form>
      )}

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
              title={
                isSelected
                  ? "Click again to return to Active bookings"
                  : `Filter by ${card.label}`
              }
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
                transition: "border-color 0.15s ease, background-color 0.15s ease",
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
                  color: isSelected ? card.accentColor : "var(--color-text-main)",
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
        <div
          role="group"
          aria-label="Booking scope"
          style={{
            display: "inline-flex",
            borderRadius: "4px",
            border: "1px solid var(--color-border)",
            overflow: "hidden",
          }}
        >
          <button
            type="button"
            onClick={() => setOwnerFilter("MINE")}
            style={{
              padding: "6px 12px",
              border: "none",
              backgroundColor:
                ownerFilter === "MINE"
                  ? "var(--color-primary)"
                  : "var(--color-bg-canvas)",
              color:
                ownerFilter === "MINE" ? "#ffffff" : "var(--color-text-main)",
              fontSize: "13px",
              fontWeight: 600,
              cursor: "pointer",
              whiteSpace: "nowrap",
            }}
          >
            My Bookings ({myBookingsCount})
          </button>
          <button
            type="button"
            onClick={() => setOwnerFilter("ALL")}
            style={{
              padding: "6px 12px",
              border: "none",
              borderLeft: "1px solid var(--color-border)",
              backgroundColor:
                ownerFilter === "ALL"
                  ? "var(--color-primary)"
                  : "var(--color-bg-canvas)",
              color:
                ownerFilter === "ALL" ? "#ffffff" : "var(--color-text-main)",
              fontSize: "13px",
              fontWeight: 600,
              cursor: "pointer",
              whiteSpace: "nowrap",
            }}
          >
            All Bookings ({bookings.length})
          </button>
        </div>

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
          <option value="ALL">All Statuses (Including Cancelled)</option>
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
        </select>

        <select
          aria-label="Sort bookings"
          value={sortOrder}
          onChange={(e) =>
            setSortOrder(
              e.target.value as
                | "UPCOMING_NEXT"
                | "DATE_DESC"
                | "SUBMITTED_DESC"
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
          <option value="UPCOMING_NEXT">Sort: Next Booking Set to Happen</option>
          <option value="DATE_DESC">Sort: Latest Shoot Date First</option>
          <option value="SUBMITTED_DESC">Sort: Recently Submitted First</option>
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
            Loading bookings...
          </div>
        ) : paginatedBookings.length === 0 ? (
          <div
            style={{
              padding: "28px",
              textAlign: "center",
              fontSize: "14px",
              color: "var(--color-text-subtle)",
            }}
          >
            <div>No bookings match the current filter.</div>
            {ownerFilter === "MINE" && bookings.length > 0 && (
              <button
                type="button"
                onClick={() => setOwnerFilter("ALL")}
                style={{
                  marginTop: "10px",
                  padding: "6px 14px",
                  borderRadius: "4px",
                  border: "1px solid var(--color-border)",
                  backgroundColor: "var(--color-bg-canvas)",
                  color: "var(--color-primary)",
                  fontSize: "13px",
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                Show All {bookings.length} Team Bookings
              </button>
            )}
          </div>
        ) : (
          <div>
            {paginatedBookings.map((booking, idx) => {
              const statusMeta = getStatusMeta(booking.status);
              const isMultiDay =
                booking.endDate && booking.endDate !== booking.date;
              const locationText =
                booking.locationMode === "Online Only"
                  ? "Online Only"
                  : booking.locationAddress || "Physical Location";

              return (
                <div
                  key={booking.reference}
                  style={{
                    padding: "14px 16px",
                    borderBottom:
                      idx === paginatedBookings.length - 1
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
                        minWidth: 0,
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
                        alignItems: "center",
                        gap: "10px",
                        marginLeft: "auto",
                      }}
                    >
                      <span
                        style={{
                          fontSize: "12px",
                          fontWeight: 600,
                          color: "var(--color-text-main)",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {formatDisplayDate(booking.date)}
                        {isMultiDay
                          ? ` → ${formatDisplayDate(booking.endDate)}`
                          : ""}{" "}
                        <span style={{ color: "var(--color-text-subtle)" }}>
                          ({booking.timeRange})
                        </span>
                      </span>

                      <a
                        href={`/bookings/${encodeURIComponent(booking.reference)}`}
                        style={{
                          display: "inline-block",
                          padding: "5px 11px",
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
                        Review &rarr;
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
                      {booking.bookingDetails.length > 160
                        ? `${booking.bookingDetails.slice(0, 160)}…`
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
                      <strong>Location:</strong> {locationText}
                    </span>
                    <span>
                      <strong>Requester:</strong> {booking.requesterName} (
                      {booking.requesterEmail})
                    </span>
                  </div>
                </div>
              );
            })}

            {/* Pagination Footer (15 per page) */}
            {filteredBookings.length > 0 && (
              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: "12px",
                  padding: "12px 16px",
                  borderTop: "1px solid var(--color-border)",
                  backgroundColor: "var(--color-bg-canvas)",
                  fontSize: "13px",
                }}
              >
                <span style={{ color: "var(--color-text-subtle)" }}>
                  Showing <strong>{rangeStart}</strong>–<strong>{rangeEnd}</strong>{" "}
                  of <strong>{filteredBookings.length}</strong> bookings
                </span>

                {totalPages > 1 && (
                  <div
                    style={{
                      display: "flex",
                      flexWrap: "wrap",
                      alignItems: "center",
                      gap: "6px",
                    }}
                  >
                    <button
                      type="button"
                      disabled={safeCurrentPage <= 1}
                      onClick={() =>
                        setCurrentPage((p) => Math.max(1, p - 1))
                      }
                      style={{
                        padding: "5px 10px",
                        borderRadius: "4px",
                        border: "1px solid var(--color-border)",
                        backgroundColor: "var(--color-bg-card)",
                        color: "var(--color-text-main)",
                        fontSize: "12px",
                        fontWeight: 600,
                        cursor:
                          safeCurrentPage <= 1 ? "not-allowed" : "pointer",
                        opacity: safeCurrentPage <= 1 ? 0.5 : 1,
                      }}
                    >
                      &larr; Previous
                    </button>

                    {Array.from({ length: totalPages }, (_, i) => i + 1).map(
                      (pageNum) => {
                        const isActive = pageNum === safeCurrentPage;
                        return (
                          <button
                            key={pageNum}
                            type="button"
                            onClick={() => setCurrentPage(pageNum)}
                            aria-current={isActive ? "page" : undefined}
                            style={{
                              padding: "5px 10px",
                              borderRadius: "4px",
                              border: isActive
                                ? "1px solid var(--color-primary)"
                                : "1px solid var(--color-border)",
                              backgroundColor: isActive
                                ? "var(--color-primary)"
                                : "var(--color-bg-card)",
                              color: isActive
                                ? "#ffffff"
                                : "var(--color-text-main)",
                              fontSize: "12px",
                              fontWeight: 700,
                              cursor: "pointer",
                            }}
                          >
                            {pageNum}
                          </button>
                        );
                      }
                    )}

                    <button
                      type="button"
                      disabled={safeCurrentPage >= totalPages}
                      onClick={() =>
                        setCurrentPage((p) => Math.min(totalPages, p + 1))
                      }
                      style={{
                        padding: "5px 10px",
                        borderRadius: "4px",
                        border: "1px solid var(--color-border)",
                        backgroundColor: "var(--color-bg-card)",
                        color: "var(--color-text-main)",
                        fontSize: "12px",
                        fontWeight: 600,
                        cursor:
                          safeCurrentPage >= totalPages
                            ? "not-allowed"
                            : "pointer",
                        opacity: safeCurrentPage >= totalPages ? 0.5 : 1,
                      }}
                    >
                      Next &rarr;
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
