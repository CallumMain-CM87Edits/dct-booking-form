"use client";

import React, { useEffect, useMemo, useState } from "react";
import { BookingSubmissionResult } from "@/types/booking";
import { formatDisplayDate, getStatusMeta } from "@/lib/utils";
import { readJsonResponse } from "@/lib/http-json";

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

  // Multi-purpose AI Assistant Bar on Dashboard:
  // 1. Create a new booking
  // 2. Add a link to an existing booking
  // 3. Add a holiday or travel item to the diary (Admin self-only)
  const [quickAiOpen, setQuickAiOpen] = useState(false);
  const [quickAiPrompt, setQuickAiPrompt] = useState("");
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiSuccess, setAiSuccess] = useState<string | null>(null);
  const [pendingLinkAction, setPendingLinkAction] = useState<{
    reference: string;
    linkType: string;
    url: string;
    summary: string;
  } | null>(null);
  const [pendingDiaryAction, setPendingDiaryAction] = useState<{
    eventType: "Holiday" | "Travel";
    title: string;
    startDate: string;
    endDate: string;
    notes: string;
  } | null>(null);
  const [executingAiAction, setExecutingAiAction] = useState(false);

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
          const meData = await readJsonResponse<{ user?: SessionUser | null }>(meRes);
          setUser(meData?.user || null);
        }

        if (!bookingsRes.ok) {
          const errData = await readJsonResponse<{ error?: string }>(bookingsRes);
          setError(errData?.error || "Unable to load bookings.");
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

  useEffect(() => {
    setCurrentPage(1);
  }, [ownerFilter, statusFilter, brandFilter, searchQuery, sortOrder]);

  const handleQuickAiSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = quickAiPrompt.trim();
    if (trimmed.length < 4 || aiBusy) return;

    setAiBusy(true);
    setAiError(null);
    setAiSuccess(null);
    setPendingLinkAction(null);
    setPendingDiaryAction(null);

    try {
      const res = await fetch("/api/ai/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: trimmed }),
      });
      const data = await readJsonResponse<{
        error?: string;
        intent?: "create_booking" | "add_booking_link" | "add_diary_event";
        bookingPrompt?: string;
        linkDraft?: {
          reference?: string;
          linkType?: string;
          url?: string;
          summary?: string;
        };
        diaryDraft?: {
          eventType?: "Holiday" | "Travel";
          title?: string;
          startDate?: string;
          endDate?: string;
          notes?: string;
        };
      }>(res);

      setAiBusy(false);

      if (!res.ok) {
        setAiError(data?.error || "Could not interpret your AI request.");
        return;
      }

      if (data?.intent === "add_booking_link") {
        setPendingLinkAction({
          reference: data.linkDraft?.reference || "",
          linkType: data.linkDraft?.linkType || "frameio",
          url: data.linkDraft?.url || "",
          summary: data.linkDraft?.summary || trimmed,
        });
        return;
      }

      if (data?.intent === "add_diary_event") {
        if (user?.role !== "ADMIN") {
          setAiError(
            "Only Admin users can add holiday or travel items to the calendar diary."
          );
          return;
        }
        setPendingDiaryAction({
          eventType: data.diaryDraft?.eventType === "Travel" ? "Travel" : "Holiday",
          title:
            data.diaryDraft?.title ||
            `${user.name} — ${data.diaryDraft?.eventType === "Travel" ? "Travel" : "Holiday"}`,
          startDate:
            data.diaryDraft?.startDate || new Date().toISOString().split("T")[0],
          endDate:
            data.diaryDraft?.endDate ||
            data.diaryDraft?.startDate ||
            new Date().toISOString().split("T")[0],
          notes: data.diaryDraft?.notes || "",
        });
        return;
      }

      const targetPrompt = data?.bookingPrompt || trimmed;
      window.location.assign(`/new?aiPrompt=${encodeURIComponent(targetPrompt)}`);
    } catch {
      setAiBusy(false);
      setAiError("Network error while contacting the AI assistant.");
    }
  };

  const handleConfirmPendingLink = async () => {
    if (!pendingLinkAction || executingAiAction) return;
    setExecutingAiAction(true);
    setAiError(null);
    setAiSuccess(null);

    try {
      const res = await fetch("/api/ai/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          execute: true,
          intent: "add_booking_link",
          reference: pendingLinkAction.reference.trim(),
          linkType: pendingLinkAction.linkType,
          url: pendingLinkAction.url.trim(),
        }),
      });
      const data = await readJsonResponse<{ error?: string; message?: string }>(res);
      setExecutingAiAction(false);

      if (!res.ok) {
        setAiError(data?.error || "Failed to attach link to booking.");
        return;
      }

      setAiSuccess(data?.message || "Link added to booking.");
      setPendingLinkAction(null);
      setQuickAiPrompt("");
    } catch {
      setExecutingAiAction(false);
      setAiError("Network error while saving booking link.");
    }
  };

  const handleConfirmPendingDiary = async () => {
    if (!pendingDiaryAction || executingAiAction) return;
    setExecutingAiAction(true);
    setAiError(null);
    setAiSuccess(null);

    try {
      const res = await fetch("/api/ai/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          execute: true,
          intent: "add_diary_event",
          eventType: pendingDiaryAction.eventType,
          title: pendingDiaryAction.title.trim(),
          startDate: pendingDiaryAction.startDate,
          endDate: pendingDiaryAction.endDate || pendingDiaryAction.startDate,
          notes: pendingDiaryAction.notes.trim(),
        }),
      });
      const data = await readJsonResponse<{ error?: string; message?: string }>(res);
      setExecutingAiAction(false);

      if (!res.ok) {
        setAiError(data?.error || "Failed to add holiday or travel entry to diary.");
        return;
      }

      setAiSuccess(data?.message || "Added holiday/travel item to calendar diary.");
      setPendingDiaryAction(null);
      setQuickAiPrompt("");
    } catch {
      setExecutingAiAction(false);
      setAiError("Network error while saving diary item.");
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

  const weekBounds = useMemo(() => {
    const nowLocal = new Date();
    const dayOfWeek = (nowLocal.getDay() + 6) % 7; // Monday = 0 .. Sunday = 6
    const mondayThisWeek = new Date(
      nowLocal.getFullYear(),
      nowLocal.getMonth(),
      nowLocal.getDate() - dayOfWeek
    );
    const sundayThisWeek = new Date(
      mondayThisWeek.getFullYear(),
      mondayThisWeek.getMonth(),
      mondayThisWeek.getDate() + 6
    );
    const mondayNextWeek = new Date(
      mondayThisWeek.getFullYear(),
      mondayThisWeek.getMonth(),
      mondayThisWeek.getDate() + 7
    );
    const sundayNextWeek = new Date(
      mondayNextWeek.getFullYear(),
      mondayNextWeek.getMonth(),
      mondayNextWeek.getDate() + 6
    );

    const fmt = (d: Date) => {
      const y = String(d.getFullYear());
      const m = String(d.getMonth() + 1).padStart(2, "0");
      const day = String(d.getDate()).padStart(2, "0");
      return `${y}-${m}-${day}`;
    };

    return {
      thisWeekStart: fmt(mondayThisWeek),
      thisWeekEnd: fmt(sundayThisWeek),
      nextWeekStart: fmt(mondayNextWeek),
      nextWeekEnd: fmt(sundayNextWeek),
    };
  }, []);

  const overlapsRange = (
    b: BookingSubmissionResult,
    rangeStartIso: string,
    rangeEndIso: string
  ) => {
    const bStart = (b.date || "").split("T")[0];
    const bEnd = (b.endDate || b.date || "").split("T")[0] || bStart;
    if (!bStart) return false;
    return bStart <= rangeEndIso && bEnd >= rangeStartIso;
  };

  const thisWeekBookings = useMemo(
    () =>
      filteredBookings.filter((b) =>
        overlapsRange(b, weekBounds.thisWeekStart, weekBounds.thisWeekEnd)
      ),
    [filteredBookings, weekBounds]
  );

  const nextWeekBookings = useMemo(
    () =>
      filteredBookings.filter((b) =>
        overlapsRange(b, weekBounds.nextWeekStart, weekBounds.nextWeekEnd)
      ),
    [filteredBookings, weekBounds]
  );

  const renderBookingRow = (
    booking: BookingSubmissionResult,
    isLast: boolean
  ) => {
    const statusMeta = getStatusMeta(booking.status);
    const isMultiDay = booking.endDate && booking.endDate !== booking.date;
    const locationText =
      booking.locationMode === "Online Only"
        ? "Online Only"
        : booking.locationAddress || "Physical Location";

    return (
      <div
        key={booking.reference}
        style={{
          padding: "14px 16px",
          borderBottom: isLast ? "none" : "1px solid var(--color-border)",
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
              {isMultiDay ? ` → ${formatDisplayDate(booking.endDate)}` : ""}{" "}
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
            onClick={() => setQuickAiOpen((prev) => !prev)}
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
            {quickAiOpen ? "Hide AI Booking" : "✨ Book with AI"}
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

      {/* Restored Dashboard AI Assistant: New Booking, Add Link to Booking, or Add Holiday/Travel to Diary */}
      {quickAiOpen && (
        <div
          style={{
            backgroundColor: "var(--color-bg-card)",
            border: "1px solid var(--color-border)",
            borderRadius: "8px",
            padding: "16px",
            marginBottom: "18px",
            boxShadow: "var(--shadow-card)",
            display: "flex",
            flexDirection: "column",
            gap: "12px",
          }}
        >
          <form onSubmit={handleQuickAiSubmit} style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            <div style={{ fontSize: "15px", fontWeight: 700 }}>
              ✨ AI Production Assistant
            </div>
            <p
              style={{
                fontSize: "12px",
                color: "var(--color-text-subtle)",
                margin: 0,
              }}
            >
              Create a new booking, add a link to an existing booking, or log a holiday/travel day to the calendar diary.
            </p>

            <div style={{ display: "flex", flexWrap: "wrap", gap: "10px" }}>
              <input
                type="text"
                required
                value={quickAiPrompt}
                onChange={(e) => setQuickAiPrompt(e.target.value)}
                placeholder='e.g. "New Big Step FWD shoot in Aberdeen next Thursday" OR "Add https://app.frame.io/... to EV-20261215-ABCD" OR "Add holiday 20-24 Dec"'
                style={{
                  flex: "1 1 280px",
                  minWidth: 0,
                  padding: "9px 12px",
                  borderRadius: "4px",
                  border: "1px solid var(--color-border)",
                  backgroundColor: "var(--color-bg-canvas)",
                  color: "var(--color-text-main)",
                  fontSize: "13px",
                }}
              />
              <button
                type="submit"
                disabled={aiBusy || quickAiPrompt.trim().length < 4}
                style={{
                  padding: "9px 16px",
                  borderRadius: "4px",
                  border: "none",
                  backgroundColor: "var(--color-primary)",
                  color: "#ffffff",
                  fontSize: "13px",
                  fontWeight: 600,
                  cursor:
                    aiBusy || quickAiPrompt.trim().length < 4
                      ? "not-allowed"
                      : "pointer",
                  whiteSpace: "nowrap",
                }}
              >
                {aiBusy ? "Thinking..." : "✨ Run AI"}
              </button>
            </div>
          </form>

          {aiError && (
            <div
              role="alert"
              style={{
                padding: "10px 12px",
                borderRadius: "4px",
                backgroundColor: "var(--status-rejected-bg)",
                border: "1px solid var(--status-rejected-border)",
                color: "var(--status-rejected-text)",
                fontSize: "12px",
                fontWeight: 600,
              }}
            >
              {aiError}
            </div>
          )}

          {aiSuccess && (
            <div
              role="status"
              style={{
                padding: "10px 12px",
                borderRadius: "4px",
                backgroundColor: "var(--status-approved-bg)",
                border: "1px solid var(--status-approved-border)",
                color: "var(--status-approved-text)",
                fontSize: "12px",
                fontWeight: 600,
              }}
            >
              {aiSuccess}{" "}
              <a href="/calendar" style={{ color: "inherit", textDecoration: "underline" }}>
                View Calendar &rarr;
              </a>
            </div>
          )}

          {pendingLinkAction && (
            <div
              style={{
                padding: "12px",
                borderRadius: "6px",
                backgroundColor: "var(--color-bg-canvas)",
                border: "1px solid var(--color-border)",
                display: "flex",
                flexDirection: "column",
                gap: "10px",
              }}
            >
              <div style={{ fontSize: "13px", fontWeight: 700 }}>
                Confirm Link for Existing Booking
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "8px" }}>
                <input
                  type="text"
                  placeholder="Booking reference (e.g. EV-20261215-ABCD)"
                  value={pendingLinkAction.reference}
                  onChange={(e) =>
                    setPendingLinkAction({ ...pendingLinkAction, reference: e.target.value })
                  }
                  style={{ padding: "7px 10px", borderRadius: "4px", border: "1px solid var(--color-border)", fontSize: "12px" }}
                />
                <select
                  value={pendingLinkAction.linkType}
                  onChange={(e) =>
                    setPendingLinkAction({ ...pendingLinkAction, linkType: e.target.value })
                  }
                  style={{ padding: "7px 10px", borderRadius: "4px", border: "1px solid var(--color-border)", fontSize: "12px" }}
                >
                  <option value="frameio">Frame.io Review Link</option>
                  <option value="sharepoint">SharePoint / Event Images</option>
                  <option value="transcript">Meeting Transcript Link</option>
                  <option value="staff_master">Staff Master Link</option>
                </select>
                <input
                  type="url"
                  placeholder="https://..."
                  value={pendingLinkAction.url}
                  onChange={(e) =>
                    setPendingLinkAction({ ...pendingLinkAction, url: e.target.value })
                  }
                  style={{ padding: "7px 10px", borderRadius: "4px", border: "1px solid var(--color-border)", fontSize: "12px" }}
                />
              </div>
              <div style={{ display: "flex", gap: "8px" }}>
                <button
                  type="button"
                  disabled={executingAiAction}
                  onClick={handleConfirmPendingLink}
                  style={{
                    padding: "6px 14px",
                    borderRadius: "4px",
                    border: "none",
                    backgroundColor: "var(--color-primary)",
                    color: "#ffffff",
                    fontSize: "12px",
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  {executingAiAction ? "Attaching..." : "Attach Link to Booking"}
                </button>
                <button
                  type="button"
                  onClick={() => setPendingLinkAction(null)}
                  style={{
                    padding: "6px 12px",
                    borderRadius: "4px",
                    border: "1px solid var(--color-border)",
                    backgroundColor: "var(--color-bg-card)",
                    fontSize: "12px",
                    cursor: "pointer",
                  }}
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {pendingDiaryAction && (
            <div
              style={{
                padding: "12px",
                borderRadius: "6px",
                backgroundColor: "var(--color-bg-canvas)",
                border: "1px solid var(--color-border)",
                display: "flex",
                flexDirection: "column",
                gap: "10px",
              }}
            >
              <div style={{ fontSize: "13px", fontWeight: 700 }}>
                Confirm {pendingDiaryAction.eventType} Diary Entry for {user?.name}
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: "8px" }}>
                <select
                  value={pendingDiaryAction.eventType}
                  onChange={(e) =>
                    setPendingDiaryAction({
                      ...pendingDiaryAction,
                      eventType: e.target.value as "Holiday" | "Travel",
                    })
                  }
                  style={{ padding: "7px 10px", borderRadius: "4px", border: "1px solid var(--color-border)", fontSize: "12px" }}
                >
                  <option value="Holiday">Holiday</option>
                  <option value="Travel">Travel</option>
                </select>
                <input
                  type="text"
                  placeholder="Title"
                  value={pendingDiaryAction.title}
                  onChange={(e) =>
                    setPendingDiaryAction({ ...pendingDiaryAction, title: e.target.value })
                  }
                  style={{ padding: "7px 10px", borderRadius: "4px", border: "1px solid var(--color-border)", fontSize: "12px" }}
                />
                <input
                  type="date"
                  value={pendingDiaryAction.startDate}
                  onChange={(e) =>
                    setPendingDiaryAction({ ...pendingDiaryAction, startDate: e.target.value })
                  }
                  style={{ padding: "7px 10px", borderRadius: "4px", border: "1px solid var(--color-border)", fontSize: "12px" }}
                />
                <input
                  type="date"
                  min={pendingDiaryAction.startDate}
                  value={pendingDiaryAction.endDate}
                  onChange={(e) =>
                    setPendingDiaryAction({ ...pendingDiaryAction, endDate: e.target.value })
                  }
                  style={{ padding: "7px 10px", borderRadius: "4px", border: "1px solid var(--color-border)", fontSize: "12px" }}
                />
              </div>
              <div style={{ display: "flex", gap: "8px" }}>
                <button
                  type="button"
                  disabled={executingAiAction}
                  onClick={handleConfirmPendingDiary}
                  style={{
                    padding: "6px 14px",
                    borderRadius: "4px",
                    border: "none",
                    backgroundColor: "var(--color-primary)",
                    color: "#ffffff",
                    fontSize: "12px",
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  {executingAiAction ? "Saving..." : "Add to Calendar Diary"}
                </button>
                <button
                  type="button"
                  onClick={() => setPendingDiaryAction(null)}
                  style={{
                    padding: "6px 12px",
                    borderRadius: "4px",
                    border: "1px solid var(--color-border)",
                    backgroundColor: "var(--color-bg-card)",
                    fontSize: "12px",
                    cursor: "pointer",
                  }}
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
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
            <div
              style={{
                padding: "8px 16px",
                backgroundColor: "var(--color-bg-canvas)",
                borderBottom: "1px solid var(--color-border)",
                fontSize: "12px",
                fontWeight: 700,
                textTransform: "uppercase",
                letterSpacing: "0.04em",
                color: "var(--color-text-subtle)",
              }}
            >
              This Week ({thisWeekBookings.length})
            </div>
            {thisWeekBookings.length === 0 ? (
              <div
                style={{
                  padding: "12px 16px",
                  fontSize: "12px",
                  color: "var(--color-text-subtle)",
                  borderBottom: "1px solid var(--color-border)",
                }}
              >
                No bookings scheduled this week.
              </div>
            ) : (
              thisWeekBookings.map((booking, idx) =>
                renderBookingRow(booking, idx === thisWeekBookings.length - 1)
              )
            )}

            <div
              style={{
                padding: "8px 16px",
                backgroundColor: "var(--color-bg-canvas)",
                borderTop: "1px solid var(--color-border)",
                borderBottom: "1px solid var(--color-border)",
                fontSize: "12px",
                fontWeight: 700,
                textTransform: "uppercase",
                letterSpacing: "0.04em",
                color: "var(--color-text-subtle)",
              }}
            >
              Next Week ({nextWeekBookings.length})
            </div>
            {nextWeekBookings.length === 0 ? (
              <div
                style={{
                  padding: "12px 16px",
                  fontSize: "12px",
                  color: "var(--color-text-subtle)",
                  borderBottom: "1px solid var(--color-border)",
                }}
              >
                No bookings scheduled next week.
              </div>
            ) : (
              nextWeekBookings.map((booking, idx) =>
                renderBookingRow(booking, idx === nextWeekBookings.length - 1)
              )
            )}

            <div
              style={{
                padding: "8px 16px",
                backgroundColor: "var(--color-bg-canvas)",
                borderTop: "1px solid var(--color-border)",
                borderBottom: "1px solid var(--color-border)",
                fontSize: "12px",
                fontWeight: 700,
                textTransform: "uppercase",
                letterSpacing: "0.04em",
                color: "var(--color-text-subtle)",
              }}
            >
              All Matching Bookings ({filteredBookings.length})
            </div>
            {paginatedBookings.map((booking, idx) =>
              renderBookingRow(booking, idx === paginatedBookings.length - 1)
            )}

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
