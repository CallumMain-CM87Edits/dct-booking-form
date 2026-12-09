"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import styles from "./calendar.module.css";
import { BookingSubmissionResult, AssignedStaffMember } from "@/types/booking";
import { SessionUser } from "@/lib/auth";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function toISODate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function getStatusSymbol(status: BookingSubmissionResult["status"]): string {
  switch (status) {
    case "Approved":
      return "✓";
    case "Amended":
      return "✎";
    case "Rejected":
      return "✕";
    default:
      return "◷";
  }
}

export default function ProductionCalendarPage() {
  const [bookings, setBookings] = useState<BookingSubmissionResult[]>([]);
  const [staffMembers, setStaffMembers] = useState<AssignedStaffMember[]>([]);
  const [currentUser, setCurrentUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [showRejected, setShowRejected] = useState(false);

  const [viewDate, setViewDate] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });

  const [selectedRef, setSelectedRef] = useState<string | null>(null);
  const [savingStaff, setSavingStaff] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/bookings", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setBookings(data.bookings || []);
        setStaffMembers(data.staffMembers || []);
        setCurrentUser(data.currentUser || null);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const canAssignStaff =
    currentUser?.role === "ADMIN" || currentUser?.role === "AV_STAFF";

  const selectedBooking =
    bookings.find((b) => b.reference === selectedRef) || null;

  const handleToggleStaff = async (
    booking: BookingSubmissionResult,
    member: AssignedStaffMember
  ) => {
    if (!canAssignStaff) return;

    const current = booking.assignedStaff || [];
    const exists = current.some((s) => s.id === member.id);
    const updated = exists
      ? current.filter((s) => s.id !== member.id)
      : [...current, member];

    setSavingStaff(true);
    try {
      const res = await fetch(
        `/api/bookings/${encodeURIComponent(booking.reference)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "ASSIGN_STAFF",
            assignedStaff: updated,
          }),
        }
      );

      if (res.ok) {
        setBookings((prev) =>
          prev.map((b) =>
            b.reference === booking.reference
              ? { ...b, assignedStaff: updated }
              : b
          )
        );
      }
    } finally {
      setSavingStaff(false);
    }
  };

  const year = viewDate.getFullYear();
  const month = viewDate.getMonth();
  const firstDayOfMonth = new Date(year, month, 1);
  const startOffset = (firstDayOfMonth.getDay() + 6) % 7;
  const gridStart = new Date(year, month, 1 - startOffset);

  const days: Date[] = [];
  for (let i = 0; i < 42; i++) {
    const d = new Date(gridStart);
    d.setDate(gridStart.getDate() + i);
    days.push(d);
  }
  if (days[35].getMonth() !== month) {
    days.splice(35, 7);
  }

  const todayISO = toISODate(new Date());

  const visibleBookings = showRejected
    ? bookings
    : bookings.filter((b) => b.status !== "Rejected");

  const getBookingsForDay = (isoDate: string) => {
    return visibleBookings.filter((b) => {
      const start = b.date;
      const end = b.endDate || b.date;
      return isoDate >= start && isoDate <= end;
    });
  };

  const getPillClass = (status: BookingSubmissionResult["status"]) => {
    switch (status) {
      case "Approved":
        return styles.eventPillApproved;
      case "Amended":
        return styles.eventPillAmended;
      case "Rejected":
        return styles.eventPillRejected;
      default:
        return styles.eventPillPending;
    }
  };

  const prevMonth = () => setViewDate(new Date(year, month - 1, 1));
  const nextMonth = () => setViewDate(new Date(year, month + 1, 1));
  const goToday = () => {
    const now = new Date();
    setViewDate(new Date(now.getFullYear(), now.getMonth(), 1));
  };

  const monthTitle = viewDate.toLocaleDateString("en-GB", {
    month: "long",
    year: "numeric",
  });

  return (
    <div className={styles.wrapper}>
      <div className={styles.topBar}>
        <div>
          <h1 className={styles.title}>Production Schedule Calendar</h1>
          <p className={styles.subtitle}>
            Select any booking to view shoot details{canAssignStaff ? " and assign production staff." : "."}
          </p>
        </div>

        <div className={styles.controls} role="group" aria-label="Calendar month navigation">
          <button type="button" className={styles.navBtn} onClick={prevMonth}>
            &larr; Prev
          </button>
          <span className={styles.monthLabel} aria-live="polite">{monthTitle}</span>
          <button type="button" className={styles.navBtn} onClick={nextMonth}>
            Next &rarr;
          </button>
          <button type="button" className={styles.navBtn} onClick={goToday}>
            Today
          </button>
        </div>
      </div>

      <div className={styles.legendRow}>
        <div className={styles.legendGroup} aria-label="Booking status legend">
          <span className={`${styles.legendItem} ${styles.eventPillApproved}`}>
            ✓ Approved
          </span>
          <span className={`${styles.legendItem} ${styles.eventPillPending}`}>
            ◷ Pending
          </span>
          <span className={`${styles.legendItem} ${styles.eventPillAmended}`}>
            ✎ Amended
          </span>
          {showRejected && (
            <span className={`${styles.legendItem} ${styles.eventPillRejected}`}>
              ✕ Rejected
            </span>
          )}
        </div>

        <label
          htmlFor="calendar-show-rejected"
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "6px",
            cursor: "pointer",
            color: "var(--color-text-subtle)",
            fontWeight: 600,
          }}
        >
          <input
            id="calendar-show-rejected"
            type="checkbox"
            checked={showRejected}
            onChange={(e) => setShowRejected(e.target.checked)}
          />
          Show Rejected
        </label>
      </div>

      {selectedBooking && (
        <section
          aria-label={`Selected booking details for ${selectedBooking.reference}`}
          aria-live="polite"
          className={styles.detailCard}
        >
          <div className={styles.detailHeader}>
            <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
              <Link
                href={`/bookings/${encodeURIComponent(selectedBooking.reference)}`}
                style={{ fontFamily: "monospace", fontWeight: 700, color: "var(--color-primary)", fontSize: "15px", textDecoration: "underline" }}
              >
                {selectedBooking.reference}
              </Link>
              <span style={{ fontSize: "12px", fontWeight: 600, padding: "2px 8px", borderRadius: "3px", backgroundColor: "var(--color-primary-light)", color: "var(--color-primary)" }}>
                {selectedBooking.brand} &bull; {getStatusSymbol(selectedBooking.status)} {selectedBooking.status}
              </span>
            </div>

            <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
              <Link
                href={`/bookings/${encodeURIComponent(selectedBooking.reference)}`}
                className={styles.navBtn}
                style={{ textDecoration: "none" }}
              >
                Full Page &amp; Deliverable Links &rarr;
              </Link>
              <button
                type="button"
                className={styles.navBtn}
                onClick={() => setSelectedRef(null)}
              >
                Close
              </button>
            </div>
          </div>

          <div className={styles.detailGrid}>
            <div>
              <div className={styles.metaLabel}>Dates</div>
              <div className={styles.metaValue}>
                {selectedBooking.endDate && selectedBooking.endDate !== selectedBooking.date
                  ? `${selectedBooking.date} to ${selectedBooking.endDate}`
                  : selectedBooking.date}
              </div>
            </div>
            <div>
              <div className={styles.metaLabel}>Time Window</div>
              <div className={styles.metaValue}>{selectedBooking.timeRange}</div>
            </div>
            <div>
              <div className={styles.metaLabel}>Type</div>
              <div className={styles.metaValue}>{selectedBooking.bookingType}</div>
            </div>
            <div>
              <div className={styles.metaLabel}>Requester</div>
              <div className={styles.metaValue}>{selectedBooking.requesterName}</div>
            </div>
            <div>
              <div className={styles.metaLabel}>Location</div>
              <div className={styles.metaValue}>
                {selectedBooking.locationMode === "Online Only"
                  ? "Online Only"
                  : selectedBooking.locationAddress || "Physical Location"}
              </div>
            </div>
            <div>
              <div className={styles.metaLabel}>Photographer</div>
              <div className={styles.metaValue}>
                {selectedBooking.photographerRequired ? "Required" : "Not Required"}
              </div>
            </div>
          </div>

          <div>
            <div className={styles.metaLabel} style={{ marginBottom: "4px" }}>
              Booking Details
            </div>
            <div
              style={{
                backgroundColor: "var(--color-bg-canvas)",
                border: "1px solid var(--color-border)",
                borderRadius: "4px",
                padding: "10px",
                fontSize: "13px",
                whiteSpace: "pre-wrap",
              }}
            >
              {selectedBooking.bookingDetails}
            </div>
          </div>

          <div>
            <div className={styles.metaLabel}>
              {canAssignStaff
                ? "Assign Production Staff (Toggle Checkboxes)"
                : "Assigned Production Staff"}
            </div>

            {canAssignStaff ? (
              staffMembers.length === 0 ? (
                <p style={{ fontSize: "13px", color: "var(--color-text-subtle)", marginTop: "4px" }}>
                  No Admin or AV Staff users found. Create staff accounts under Manage Users.
                </p>
              ) : (
                <div className={styles.staffList}>
                  {staffMembers.map((member) => {
                    const isAssigned = (selectedBooking.assignedStaff || []).some(
                      (s) => s.id === member.id
                    );
                    return (
                      <label
                        key={member.id}
                        className={`${styles.staffChip} ${
                          isAssigned ? styles.staffChipActive : ""
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={isAssigned}
                          disabled={savingStaff}
                          onChange={() => handleToggleStaff(selectedBooking, member)}
                        />
                        {member.name}
                      </label>
                    );
                  })}
                </div>
              )
            ) : (
              <div className={styles.metaValue} style={{ marginTop: "4px" }}>
                {selectedBooking.assignedStaff && selectedBooking.assignedStaff.length > 0
                  ? selectedBooking.assignedStaff.map((s) => s.name).join(", ")
                  : "No staff assigned yet"}
              </div>
            )}
          </div>
        </section>
      )}

      {loading ? (
        <div style={{ textAlign: "center", padding: "40px", color: "var(--color-text-subtle)" }}>
          Loading production calendar...
        </div>
      ) : (
        <div className={styles.calendarGrid} role="region" aria-label={`Schedule grid for ${monthTitle}`}>
          {WEEKDAYS.map((day) => (
            <div key={day} className={styles.dayHeader}>
              {day}
            </div>
          ))}

          {days.map((dayObj) => {
            const iso = toISODate(dayObj);
            const inMonth = dayObj.getMonth() === month;
            const isToday = iso === todayISO;
            const dayEvents = getBookingsForDay(iso);

            return (
              <div
                key={iso}
                className={`${styles.dayCell} ${
                  !inMonth ? styles.dayCellOutside : ""
                } ${isToday ? styles.dayCellToday : ""}`}
              >
                <div
                  className={`${styles.dayNumber} ${
                    isToday ? styles.dayNumberToday : ""
                  }`}
                >
                  {dayObj.getDate()}
                </div>

                {dayEvents.map((ev) => {
                  const isMulti = ev.endDate && ev.endDate !== ev.date;
                  let dayTag = "";
                  if (isMulti) {
                    if (iso === ev.date) dayTag = " (Start)";
                    else if (iso === ev.endDate) dayTag = " (End)";
                    else dayTag = " (Cont.)";
                  }
                  const crewNames =
                    ev.assignedStaff && ev.assignedStaff.length > 0
                      ? ev.assignedStaff.map((s) => s.name.split(" ")[0]).join(", ")
                      : "Unassigned";

                  return (
                    <button
                      key={`${ev.reference}-${iso}`}
                      type="button"
                      onClick={() => setSelectedRef(ev.reference)}
                      aria-label={`${ev.reference} ${ev.brand} (${ev.status}) on ${iso}, ${ev.timeRange}`}
                      className={`${styles.eventPill} ${getPillClass(ev.status)}`}
                      title={`${ev.reference} (${ev.status}): ${ev.bookingDetails}`}
                    >
                      <span className={styles.eventTitle}>
                        {getStatusSymbol(ev.status)} {ev.brand}{dayTag}
                      </span>
                      <span className={styles.eventSub}>
                        {ev.timeRange} &bull; {crewNames}
                      </span>
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
