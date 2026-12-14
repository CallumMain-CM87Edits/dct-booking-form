"use client";

import React, { useEffect, useMemo, useState } from "react";
import { BookingSubmissionResult } from "@/types/booking";
import { getStatusMeta } from "@/lib/utils";
import { readJsonResponse } from "@/lib/http-json";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function toIsoDate(year: number, monthZeroIndexed: number, day: number): string {
  const y = String(year);
  const m = String(monthZeroIndexed + 1).padStart(2, "0");
  const d = String(day).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export default function CalendarPage() {
  const [bookings, setBookings] = useState<BookingSubmissionResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showRejected, setShowRejected] = useState(false);

  const now = new Date();
  const [currentYear, setCurrentYear] = useState(now.getFullYear());
  const [currentMonth, setCurrentMonth] = useState(now.getMonth()); // 0-11

  useEffect(() => {
    let active = true;
    fetch("/api/bookings")
      .then(async (res) => {
        if (!res.ok) {
          const err = await readJsonResponse<{ error?: string }>(res);
          throw new Error(err?.error || "Failed to load calendar bookings.");
        }
        return readJsonResponse<BookingSubmissionResult[] | { bookings?: BookingSubmissionResult[] }>(res);
      })
      .then((data) => {
        if (!active) return;
        const items: BookingSubmissionResult[] = Array.isArray(data)
          ? data
          : Array.isArray(data?.bookings)
          ? data.bookings
          : [];
        setBookings(items);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(
          err instanceof Error ? err.message : "Error loading schedule."
        );
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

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

  // Build calendar cells (Monday-first grid)
  const calendarCells = useMemo(() => {
    const firstDayOfMonth = new Date(currentYear, currentMonth, 1).getDay(); // 0=Sun..6=Sat
    const leadingBlanks = (firstDayOfMonth + 6) % 7; // Convert to Mon=0..Sun=6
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

  // Include ALL dates in the month (past, today, and future) without hiding past shoots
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
    return map;
  }, [bookings, calendarCells, showRejected]);

  return (
    <div style={{ maxWidth: "1260px", margin: "24px auto", padding: "0 16px" }}>
      {/* Header */}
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
            All past, active, and upcoming shoots remain visible on the calendar for review and approval tracking.
          </p>
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", alignItems: "center" }}>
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
        }}
      >
        {monthTitle}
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
        <div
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
          {/* Weekday Headers */}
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

          {/* Day Cells */}
          {calendarCells.map((cell, idx) => {
            const dayBookings = cell.isoDate ? bookingsByDay[cell.isoDate] || [] : [];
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
      )}
    </div>
  );
}
