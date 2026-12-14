"use client";

import React, { useEffect, useMemo, useState } from "react";
import { BookingSubmissionResult, DiaryEventItem } from "@/types/booking";
import { getStatusMeta } from "@/lib/utils";
import { readJsonBody, readJsonResponse } from "@/lib/http-json";

interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: "ADMIN" | "AV_STAFF" | "BOOKING";
}

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function parseStartTimeMinutes(timeRange?: string | null): number {
  if (!timeRange) return 24 * 60;
  const startPart = (timeRange.split("-")[0] || "").trim();
  const match = startPart.match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return 24 * 60;
  const hours = Number(match[1]);
  const mins = Number(match[2]);
  if (Number.isNaN(hours) || Number.isNaN(mins)) return 24 * 60;
  return hours * 60 + mins;
}

function toIsoDate(year: number, monthZeroIndexed: number, day: number): string {
  const y = String(year);
  const m = String(monthZeroIndexed + 1).padStart(2, "0");
  const d = String(day).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export default function CalendarPage() {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [bookings, setBookings] = useState<BookingSubmissionResult[]>([]);
  const [diaryEvents, setDiaryEvents] = useState<DiaryEventItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [showRejected, setShowRejected] = useState(false);
  const [showDiaryEvents, setShowDiaryEvents] = useState(true);

  const now = new Date();
  const [currentYear, setCurrentYear] = useState(now.getFullYear());
  const [currentMonth, setCurrentMonth] = useState(now.getMonth()); // 0-11

  // Manual Holiday / Travel form state (ADMIN self-only)
  const [diaryFormOpen, setDiaryFormOpen] = useState(false);
  const [diaryType, setDiaryType] = useState<"Holiday" | "Travel">("Holiday");
  const [diaryTitle, setDiaryTitle] = useState("");
  const [diaryStartDate, setDiaryStartDate] = useState(
    toIsoDate(now.getFullYear(), now.getMonth(), now.getDate())
  );
  const [diaryEndDate, setDiaryEndDate] = useState(
    toIsoDate(now.getFullYear(), now.getMonth(), now.getDate())
  );
  const [diaryNotes, setDiaryNotes] = useState("");
  const [diarySaving, setDiarySaving] = useState(false);
  const [selectedDiaryEvent, setSelectedDiaryEvent] = useState<DiaryEventItem | null>(null);
  const [deletingDiaryId, setDeletingDiaryId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function loadCalendarData() {
      try {
        const [meRes, bookingsRes, diaryRes] = await Promise.all([
          fetch("/api/auth/me"),
          fetch("/api/bookings"),
          fetch("/api/diary-events"),
        ]);

        if (!active) return;

        if (meRes.ok) {
          const meData = await readJsonResponse<{ user?: SessionUser | null }>(meRes);
          setUser(meData?.user || null);
        }

        if (!bookingsRes.ok) {
          const err = await readJsonResponse<{ error?: string }>(bookingsRes);
          throw new Error(err?.error || "Failed to load calendar bookings.");
        }

        const bookingsData = await readJsonResponse<
          BookingSubmissionResult[] | { bookings?: BookingSubmissionResult[] }
        >(bookingsRes);
        const items: BookingSubmissionResult[] = Array.isArray(bookingsData)
          ? bookingsData
          : Array.isArray(bookingsData?.bookings)
          ? bookingsData.bookings
          : [];
        setBookings(items);

        if (diaryRes.ok) {
          const diaryData = await readJsonResponse<{ events?: DiaryEventItem[] }>(diaryRes);
          if (Array.isArray(diaryData?.events)) {
            setDiaryEvents(diaryData.events);
          }
        }

        setLoading(false);
      } catch (err: unknown) {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Error loading schedule.");
        setLoading(false);
      }
    }

    loadCalendarData();
    return () => {
      active = false;
    };
  }, []);

  const isAdmin = user?.role === "ADMIN";

  const handleCreateDiaryEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || diarySaving) return;

    setDiarySaving(true);
    setError(null);
    setStatusNotice(null);

    try {
      const res = await fetch("/api/diary-events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eventType: diaryType,
          title: diaryTitle.trim(),
          startDate: diaryStartDate,
          endDate: diaryEndDate || diaryStartDate,
          notes: diaryNotes.trim(),
        }),
      });

      const data = await readJsonResponse<{ error?: string; event?: DiaryEventItem }>(res);
      setDiarySaving(false);

      if (!res.ok || !data?.event) {
        setError(data?.error || "Could not save holiday or travel diary item.");
        return;
      }

      setDiaryEvents((prev) => [data.event!, ...prev]);
      setDiaryTitle("");
      setDiaryNotes("");
      setDiaryFormOpen(false);
      setStatusNotice(
        `Added ${data.event.eventType} "${data.event.title}" for ${data.event.ownerName}.`
      );
    } catch {
      setDiarySaving(false);
      setError("Network error while saving diary item.");
    }
  };

  const handleDeleteDiaryEvent = async (item: DiaryEventItem) => {
    if (!isAdmin || deletingDiaryId) return;
    if (!window.confirm(`Remove "${item.title}" (${item.eventType}) from the diary?`)) {
      return;
    }

    setDeletingDiaryId(item.id);
    setError(null);
    setStatusNotice(null);

    try {
      const res = await fetch(`/api/diary-events/${encodeURIComponent(item.id)}`, {
        method: "DELETE",
      });
      const data = await readJsonResponse<{ error?: string }>(res);
      setDeletingDiaryId(null);

      if (!res.ok) {
        setError(data?.error || "Could not remove diary item.");
        return;
      }

      setDiaryEvents((prev) => prev.filter((ev) => ev.id !== item.id));
      if (selectedDiaryEvent?.id === item.id) {
        setSelectedDiaryEvent(null);
      }
      setStatusNotice(`Removed "${item.title}" from the diary.`);
    } catch {
      setDeletingDiaryId(null);
      setError("Network error while removing diary item.");
    }
  };

  const handlePrevMonth = () => {
    if (currentMonth === 0) {
      setCurrentYear((y) => y - 1);
      setCurrentMonth(11);
    } else {
      setCurrentMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (currentMonth === 11) {
      setCurrentYear((y) => y + 1);
      setCurrentMonth(0);
    } else {
      setCurrentMonth((m) => m + 1);
    }
  };

  const handleToday = () => {
    const today = new Date();
    setCurrentYear(today.getFullYear());
    setCurrentMonth(today.getMonth());
  };

  const monthTitle = new Date(currentYear, currentMonth, 1).toLocaleDateString(
    "en-GB",
    { month: "long", year: "numeric" }
  );

  const todayIso = toIsoDate(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  );

  const calendarCells = useMemo(() => {
    const firstDayOfMonth = new Date(currentYear, currentMonth, 1).getDay();
    const leadingBlanks = (firstDayOfMonth + 6) % 7;
    const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();

    const cells: { isoDate: string | null; dayNumber: number | null }[] = [];
    for (let i = 0; i < leadingBlanks; i++) {
      cells.push({ isoDate: null, dayNumber: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({
        isoDate: toIsoDate(currentYear, currentMonth, d),
        dayNumber: d,
      });
    }
    while (cells.length % 7 !== 0) {
      cells.push({ isoDate: null, dayNumber: null });
    }
    return cells;
  }, [currentYear, currentMonth]);

  const bookingsByDay = useMemo(() => {
    const map: Record<string, BookingSubmissionResult[]> = {};
    for (const b of bookings) {
      if (!showRejected && b.status === "Rejected") continue;
      const start = b.date;
      const end = b.endDate && b.endDate >= b.date ? b.endDate : b.date;
      if (!start) continue;

      for (const cell of calendarCells) {
        if (!cell.isoDate) continue;
        if (cell.isoDate >= start && cell.isoDate <= end) {
          if (!map[cell.isoDate]) map[cell.isoDate] = [];
          map[cell.isoDate].push(b);
        }
      }
    }
    for (const dayKey of Object.keys(map)) {
      map[dayKey].sort((a, b) => {
        const minA = parseStartTimeMinutes(a.timeRange);
        const minB = parseStartTimeMinutes(b.timeRange);
        if (minA !== minB) return minA - minB;
        const rangeCmp = (a.timeRange || "").localeCompare(b.timeRange || "");
        if (rangeCmp !== 0) return rangeCmp;
        return (a.reference || "").localeCompare(b.reference || "");
      });
    }
    return map;
  }, [bookings, calendarCells, showRejected]);

  const diaryByDay = useMemo(() => {
    const map: Record<string, DiaryEventItem[]> = {};
    if (!showDiaryEvents) return map;

    for (const ev of diaryEvents) {
      const start = ev.startDate;
      const end = ev.endDate && ev.endDate >= ev.startDate ? ev.endDate : ev.startDate;
      if (!start) continue;

      for (const cell of calendarCells) {
        if (!cell.isoDate) continue;
        if (cell.isoDate >= start && cell.isoDate <= end) {
          if (!map[cell.isoDate]) map[cell.isoDate] = [];
          map[cell.isoDate].push(ev);
        }
      }
    }
    return map;
  }, [diaryEvents, calendarCells, showDiaryEvents]);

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
          <h1 style={{ fontSize: "22px", fontWeight: 700, margin: 0 }}>
            Production Schedule Calendar
          </h1>
          <p
            style={{
              fontSize: "13px",
              color: "var(--color-text-subtle)",
              margin: "4px 0 0",
            }}
          >
            All past, active, and upcoming shoots, plus holiday and travel diary entries.
          </p>
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", alignItems: "center" }}>
          <label
            style={{
              display: "flex",
              alignItems: "center",
              gap: "6px",
              fontSize: "12px",
              marginRight: "4px",
              cursor: "pointer",
            }}
          >
            <input
              type="checkbox"
              checked={showDiaryEvents}
              onChange={(e) => setShowDiaryEvents(e.target.checked)}
            />
            Holiday &amp; Travel
          </label>

          <label
            style={{
              display: "flex",
              alignItems: "center",
              gap: "6px",
              fontSize: "12px",
              marginRight: "6px",
              cursor: "pointer",
            }}
          >
            <input
              type="checkbox"
              checked={showRejected}
              onChange={(e) => setShowRejected(e.target.checked)}
            />
            Show Rejected
          </label>

          {isAdmin && (
            <button
              type="button"
              onClick={() => setDiaryFormOpen((prev) => !prev)}
              style={{
                padding: "7px 12px",
                borderRadius: "4px",
                border: "1px solid var(--color-primary)",
                backgroundColor: diaryFormOpen ? "var(--color-primary)" : "var(--color-bg-card)",
                color: diaryFormOpen ? "#ffffff" : "var(--color-primary)",
                fontSize: "13px",
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              {diaryFormOpen ? "Close Holiday / Travel" : "+ Add Holiday / Travel"}
            </button>
          )}

          <button
            type="button"
            onClick={handlePrevMonth}
            style={{
              padding: "7px 12px",
              borderRadius: "4px",
              border: "1px solid var(--color-border)",
              backgroundColor: "var(--color-bg-card)",
              color: "var(--color-text-main)",
              fontSize: "13px",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            &larr; Prev
          </button>

          <button
            type="button"
            onClick={handleToday}
            style={{
              padding: "7px 12px",
              borderRadius: "4px",
              border: "1px solid var(--color-border)",
              backgroundColor: "var(--color-bg-card)",
              color: "var(--color-text-main)",
              fontSize: "13px",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Today
          </button>

          <button
            type="button"
            onClick={handleNextMonth}
            style={{
              padding: "7px 12px",
              borderRadius: "4px",
              border: "1px solid var(--color-border)",
              backgroundColor: "var(--color-bg-card)",
              color: "var(--color-text-main)",
              fontSize: "13px",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Next &rarr;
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
            }}
          >
            + New Booking
          </a>
        </div>
      </div>

      {/* Admin Self-Only Holiday / Travel Manual Form */}
      {isAdmin && diaryFormOpen && (
        <form
          onSubmit={handleCreateDiaryEvent}
          style={{
            backgroundColor: "var(--color-bg-card)",
            border: "1px solid var(--color-border)",
            borderRadius: "8px",
            padding: "16px",
            marginBottom: "16px",
            boxShadow: "var(--shadow-card)",
            display: "flex",
            flexDirection: "column",
            gap: "12px",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px" }}>
            <h2 style={{ fontSize: "16px", fontWeight: 700, margin: 0 }}>
              Add Personal Holiday or Travel Diary Entry
            </h2>
            <span style={{ fontSize: "12px", color: "var(--color-text-subtle)" }}>
              Creating for <strong>{user.name}</strong> ({user.email}) — Admin self-entry only
            </span>
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
              gap: "10px",
            }}
          >
            <div>
              <label htmlFor="diary-type" style={{ display: "block", fontSize: "12px", fontWeight: 600, marginBottom: "4px" }}>
                Diary Type
              </label>
              <select
                id="diary-type"
                value={diaryType}
                onChange={(e) => setDiaryType(e.target.value as "Holiday" | "Travel")}
                style={{
                  width: "100%",
                  padding: "7px 10px",
                  borderRadius: "4px",
                  border: "1px solid var(--color-border)",
                  backgroundColor: "var(--color-bg-canvas)",
                  color: "var(--color-text-main)",
                  fontSize: "13px",
                }}
              >
                <option value="Holiday">Holiday</option>
                <option value="Travel">Travel</option>
              </select>
            </div>

            <div>
              <label htmlFor="diary-title" style={{ display: "block", fontSize: "12px", fontWeight: 600, marginBottom: "4px" }}>
                Label / Summary (Optional)
              </label>
              <input
                id="diary-title"
                type="text"
                placeholder={diaryType === "Holiday" ? "e.g. Annual Leave" : "e.g. Aberdeen to London"}
                value={diaryTitle}
                onChange={(e) => setDiaryTitle(e.target.value)}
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
              <label htmlFor="diary-start" style={{ display: "block", fontSize: "12px", fontWeight: 600, marginBottom: "4px" }}>
                Start Date
              </label>
              <input
                id="diary-start"
                type="date"
                required
                value={diaryStartDate}
                onChange={(e) => {
                  const val = e.target.value;
                  setDiaryStartDate(val);
                  if (!diaryEndDate || diaryEndDate < val) {
                    setDiaryEndDate(val);
                  }
                }}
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
              <label htmlFor="diary-end" style={{ display: "block", fontSize: "12px", fontWeight: 600, marginBottom: "4px" }}>
                End Date
              </label>
              <input
                id="diary-end"
                type="date"
                required
                min={diaryStartDate}
                value={diaryEndDate}
                onChange={(e) => setDiaryEndDate(e.target.value)}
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
          </div>

          <div>
            <label htmlFor="diary-notes" style={{ display: "block", fontSize: "12px", fontWeight: 600, marginBottom: "4px" }}>
              Notes (Optional)
            </label>
            <input
              id="diary-notes"
              type="text"
              placeholder="Flight/train details, out-of-office notes..."
              value={diaryNotes}
              onChange={(e) => setDiaryNotes(e.target.value)}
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

          <div style={{ display: "flex", gap: "8px" }}>
            <button
              type="submit"
              disabled={diarySaving}
              style={{
                padding: "8px 16px",
                borderRadius: "4px",
                border: "none",
                backgroundColor: "var(--color-primary)",
                color: "#ffffff",
                fontSize: "13px",
                fontWeight: 600,
                cursor: diarySaving ? "not-allowed" : "pointer",
              }}
            >
              {diarySaving ? "Saving..." : `Save ${diaryType} to Diary`}
            </button>
          </div>
        </form>
      )}

      {/* Selected Diary Item Inspection Bar */}
      {selectedDiaryEvent && (
        <div
          style={{
            backgroundColor: "var(--color-bg-card)",
            border: "1px solid var(--color-border)",
            borderRadius: "8px",
            padding: "14px 16px",
            marginBottom: "16px",
            display: "flex",
            flexWrap: "wrap",
            justifyContent: "space-between",
            alignItems: "center",
            gap: "12px",
          }}
        >
          <div style={{ fontSize: "13px" }}>
            <strong>{selectedDiaryEvent.eventType}:</strong> {selectedDiaryEvent.title} ·{" "}
            <span>
              {selectedDiaryEvent.startDate}
              {selectedDiaryEvent.endDate !== selectedDiaryEvent.startDate
                ? ` → ${selectedDiaryEvent.endDate}`
                : ""}
            </span>{" "}
            · <span>Owner: {selectedDiaryEvent.ownerName}</span>
            {selectedDiaryEvent.notes ? ` — ${selectedDiaryEvent.notes}` : ""}
          </div>
          <div style={{ display: "flex", gap: "8px" }}>
            {isAdmin &&
              (selectedDiaryEvent.ownerId === user?.id ||
                selectedDiaryEvent.ownerEmail.toLowerCase() ===
                  user?.email.toLowerCase()) && (
                <button
                  type="button"
                  disabled={deletingDiaryId === selectedDiaryEvent.id}
                  onClick={() => handleDeleteDiaryEvent(selectedDiaryEvent)}
                  style={{
                    padding: "5px 10px",
                    borderRadius: "4px",
                    border: "1px solid var(--status-rejected-border)",
                    backgroundColor: "var(--status-rejected-bg)",
                    color: "var(--status-rejected-text)",
                    fontSize: "12px",
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  {deletingDiaryId === selectedDiaryEvent.id ? "Removing..." : "Remove Entry"}
                </button>
              )}
            <button
              type="button"
              onClick={() => setSelectedDiaryEvent(null)}
              style={{
                padding: "5px 10px",
                borderRadius: "4px",
                border: "1px solid var(--color-border)",
                backgroundColor: "var(--color-bg-canvas)",
                color: "var(--color-text-main)",
                fontSize: "12px",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              Close
            </button>
          </div>
        </div>
      )}

      {statusNotice && (
        <div
          role="status"
          style={{
            padding: "10px 14px",
            borderRadius: "6px",
            backgroundColor: "var(--status-approved-bg)",
            border: "1px solid var(--status-approved-border)",
            color: "var(--status-approved-text)",
            fontSize: "13px",
            fontWeight: 600,
            marginBottom: "14px",
          }}
        >
          {statusNotice}
        </div>
      )}

      {/* Month Banner */}
      <div
        style={{
          backgroundColor: "var(--color-bg-card)",
          border: "1px solid var(--color-border)",
          borderRadius: "8px 8px 0 0",
          padding: "12px 16px",
          fontSize: "17px",
          fontWeight: 700,
          borderBottom: "none",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "8px",
        }}
      >
        <span>{monthTitle}</span>
        <div style={{ display: "flex", gap: "12px", fontSize: "11px", fontWeight: 600 }}>
          <span>● Shoot Booking</span>
          <span style={{ color: "#1e3a8a", fontWeight: 700 }}>[Travel] Travel</span>
          <span style={{ color: "#4c1d95", fontWeight: 700 }}>[Holiday] Holiday</span>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          style={{
            padding: "12px",
            backgroundColor: "var(--status-rejected-bg)",
            border: "1px solid var(--status-rejected-border)",
            color: "var(--status-rejected-text)",
            fontSize: "13px",
            fontWeight: 600,
          }}
        >
          {error}
        </div>
      )}

      {loading ? (
        <div
          style={{
            padding: "24px",
            backgroundColor: "var(--color-bg-card)",
            border: "1px solid var(--color-border)",
            borderRadius: "0 0 8px 8px",
            fontSize: "14px",
          }}
        >
          Loading calendar schedule...
        </div>
      ) : (
        <div className="calendar-scroll-wrap">
        <div
          className="calendar-grid-7"
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(7, minmax(0, 1fr))",
            borderLeft: "1px solid var(--color-border)",
            borderTop: "1px solid var(--color-border)",
            backgroundColor: "var(--color-bg-card)",
            borderRadius: "0 0 8px 8px",
            overflow: "hidden",
          }}
        >
          {WEEKDAYS.map((day) => (
            <div
              key={day}
              style={{
                padding: "8px 10px",
                fontSize: "12px",
                fontWeight: 700,
                backgroundColor: "var(--color-bg-canvas)",
                borderRight: "1px solid var(--color-border)",
                borderBottom: "1px solid var(--color-border)",
              }}
            >
              {day}
            </div>
          ))}

          {calendarCells.map((cell, idx) => {
            const dayBookings = cell.isoDate ? bookingsByDay[cell.isoDate] || [] : [];
            const dayDiary = cell.isoDate ? diaryByDay[cell.isoDate] || [] : [];
            const isToday = cell.isoDate === todayIso;

            return (
              <div
                key={idx}
                style={{
                  minHeight: "124px",
                  padding: "6px",
                  borderRight: "1px solid var(--color-border)",
                  borderBottom: "1px solid var(--color-border)",
                  backgroundColor: cell.isoDate
                    ? isToday
                      ? "rgba(0, 90, 158, 0.06)"
                      : "var(--color-bg-card)"
                    : "var(--color-bg-canvas)",
                }}
              >
                {cell.dayNumber !== null && (
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      marginBottom: "6px",
                    }}
                  >
                    <span
                      style={{
                        fontSize: "12px",
                        fontWeight: isToday ? 800 : 600,
                        color: isToday
                          ? "var(--color-primary)"
                          : "var(--color-text-main)",
                      }}
                    >
                      {cell.dayNumber}
                    </span>
                    {isToday && (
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
                        Today
                      </span>
                    )}
                  </div>
                )}

                <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                  {dayDiary.map((ev) => {
                    const isTravel = ev.eventType === "Travel";
                    return (
                      <button
                        key={`${ev.id}-${cell.isoDate}`}
                        type="button"
                        onClick={() => setSelectedDiaryEvent(ev)}
                        title={`${ev.eventType}: ${ev.title} (${ev.ownerName})`}
                        style={{
                          display: "block",
                          width: "100%",
                          textAlign: "left",
                          padding: "4px 6px",
                          borderRadius: "4px",
                          backgroundColor: isTravel ? "#eff6ff" : "#faf5ff",
                          border: isTravel ? "2px solid #2563eb" : "2px dashed #7e22ce",
                          color: isTravel ? "#1e3a8a" : "#4c1d95",
                          fontSize: "11px",
                          lineHeight: 1.3,
                          cursor: "pointer",
                        }}
                      >
                        <div style={{ fontWeight: 700 }}>
                          {isTravel ? "Travel" : "Holiday"} · {ev.ownerName}
                        </div>
                        <div
                          style={{
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {ev.title}
                        </div>
                      </button>
                    );
                  })}

                  {dayBookings.map((b) => {
                    const meta = getStatusMeta(b.status);
                    return (
                      <a
                        key={`${b.reference}-${cell.isoDate}`}
                        href={`/bookings/${encodeURIComponent(b.reference)}`}
                        title={`${b.reference} — ${b.brand} (${b.bookingType}) [${b.status}]`}
                        style={{
                          display: "block",
                          padding: "4px 6px",
                          borderRadius: "4px",
                          backgroundColor: meta.bgVar,
                          border: `1px solid ${meta.borderVar}`,
                          color: meta.textVar,
                          textDecoration: "none",
                          fontSize: "11px",
                          lineHeight: 1.3,
                        }}
                      >
                        <div style={{ fontWeight: 700 }}>
                          {meta.symbol} {b.reference}
                        </div>
                        <div
                          style={{
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {b.brand} · {b.bookingType}
                        </div>
                        <div style={{ opacity: 0.85 }}>{b.timeRange}</div>
                      </a>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
        </div>
      )}
    </div>
  );
}
