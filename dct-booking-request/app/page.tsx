"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import styles from "./dashboard.module.css";
import { BookingSubmissionResult } from "@/types/booking";

function toISODate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function getWeekBounds(offsetWeeks: number): { startISO: string; endISO: string; label: string } {
  const now = new Date();
  const dayOfWeek = (now.getDay() + 6) % 7;
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - dayOfWeek + offsetWeeks * 7);
  const sunday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6);

  const fmt = (d: Date) =>
    d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });

  return {
    startISO: toISODate(monday),
    endISO: toISODate(sunday),
    label: `${fmt(monday)} – ${fmt(sunday)}`,
  };
}

function formatStatusLabel(status: BookingSubmissionResult["status"]): string {
  switch (status) {
    case "Approved":
      return "✓ Approved";
    case "Amended":
      return "✎ Amended";
    case "Rejected":
      return "✕ Rejected";
    default:
      return "◷ Pending";
  }
}

export default function HomeDashboardPage() {
  const [bookings, setBookings] = useState<BookingSubmissionResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    fetch("/api/bookings", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.bookings) setBookings(data.bookings);
      })
      .finally(() => setLoading(false));
  }, []);

  const thisWeek = getWeekBounds(0);
  const nextWeek = getWeekBounds(1);

  const overlapsRange = (b: BookingSubmissionResult, startISO: string, endISO: string) => {
    if (b.status === "Rejected") return false;
    const bStart = b.date;
    const bEnd = b.endDate || b.date;
    return bStart <= endISO && bEnd >= startISO;
  };

  const thisWeekEvents = bookings.filter((b) => overlapsRange(b, thisWeek.startISO, thisWeek.endISO));
  const nextWeekEvents = bookings.filter((b) => overlapsRange(b, nextWeek.startISO, nextWeek.endISO));

  const pendingCount = bookings.filter((b) => b.status === "Pending").length;
  const amendedCount = bookings.filter((b) => b.status === "Amended").length;
  const approvedCount = bookings.filter((b) => b.status === "Approved").length;

  const trimmedSearch = searchQuery.trim().toLowerCase();
  const searchResults = trimmedSearch
    ? bookings.filter((b) => {
        const crewNames = (b.assignedStaff || []).map((s) => s.name).join(" ");
        const haystack = [
          b.reference,
          b.requesterName,
          b.requesterEmail,
          b.brand,
          b.bookingType,
          b.bookingDetails,
          b.locationAddress || "",
          crewNames,
        ]
          .join(" ")
          .toLowerCase();
        return haystack.includes(trimmedSearch);
      })
    : [];

  const getStatusClass = (status: BookingSubmissionResult["status"]) => {
    switch (status) {
      case "Approved":
        return styles.statusApproved;
      case "Amended":
        return styles.statusAmended;
      case "Rejected":
        return styles.statusRejected;
      default:
        return styles.statusPending;
    }
  };

  const renderEventRow = (b: BookingSubmissionResult) => {
    const isMultiDay = b.endDate && b.endDate !== b.date;
    const crew =
      b.assignedStaff && b.assignedStaff.length > 0
        ? b.assignedStaff.map((s) => s.name).join(", ")
        : "Unassigned";

    return (
      <Link
        key={b.reference}
        href={`/bookings/${encodeURIComponent(b.reference)}`}
        className={styles.eventRow}
      >
        <div className={styles.eventRowTop}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
            <span className={styles.refBadge}>{b.reference}</span>
            <span style={{ fontSize: "12px", fontWeight: 600 }}>{b.brand}</span>
            <span style={{ fontSize: "12px", color: "var(--color-text-subtle)" }}>
              &bull; {b.bookingType}
            </span>
          </div>
          <span className={`${styles.statusPill} ${getStatusClass(b.status)}`}>
            {formatStatusLabel(b.status)}
          </span>
        </div>
        <div className={styles.eventMeta}>
          {isMultiDay ? `${b.date} → ${b.endDate}` : b.date} &bull; {b.timeRange} &bull; Crew: {crew}
        </div>
        <div className={styles.eventDesc}>{b.bookingDetails}</div>
      </Link>
    );
  };

  return (
    <div className={styles.wrapper}>
      <div className={styles.topBar}>
        <div>
          <h1 className={styles.title}>Production Operations Dashboard</h1>
          <p className={styles.subtitle}>
            Weekly shoot schedule, live queue reporting, and quick booking lookup.
          </p>
        </div>

        <div className={styles.quickActions}>
          <Link href="/new" className={styles.primaryBtn}>
            + New Booking Request
          </Link>
          <a
            href="https://gdportal.gdg.travel/auth/sso/saml/dcthomson"
            target="_blank"
            rel="noopener noreferrer"
            className={styles.secondaryBtn}
          >
            Book Travel
            <span className="sr-only"> (opens in new tab)</span>
          </a>
        </div>
      </div>

      {/* Reporting Summary Section */}
      <section aria-label="Booking Queue Summary" className={styles.statsGrid}>
        <Link href="/admin" className={styles.statCard}>
          <span className={styles.statLabel}>◷ Waiting for Approval</span>
          <span className={styles.statNumber} style={{ color: "var(--status-pending-text)" }}>
            {loading ? "—" : pendingCount}
          </span>
          <span className={styles.statSub}>Pending production review</span>
        </Link>

        <Link href="/admin" className={styles.statCard}>
          <span className={styles.statLabel}>✎ Awaiting Amends</span>
          <span className={styles.statNumber} style={{ color: "var(--status-amended-text)" }}>
            {loading ? "—" : amendedCount}
          </span>
          <span className={styles.statSub}>Returned to requester for updates</span>
        </Link>

        <Link href="/calendar" className={styles.statCard}>
          <span className={styles.statLabel}>✓ Approved Shoots</span>
          <span className={styles.statNumber} style={{ color: "var(--status-approved-text)" }}>
            {loading ? "—" : approvedCount}
          </span>
          <span className={styles.statSub}>Confirmed on production calendar</span>
        </Link>

        <Link href="/admin" className={styles.statCard}>
          <span className={styles.statLabel}>Total Bookings</span>
          <span className={styles.statNumber} style={{ color: "var(--color-primary)" }}>
            {loading ? "—" : bookings.length}
          </span>
          <span className={styles.statSub}>All logged requests</span>
        </Link>
      </section>

      {/* Search Section */}
      <section aria-labelledby="dashboard-search-heading" className={styles.searchCard}>
        <div className={styles.sectionHeader}>
          <h2 id="dashboard-search-heading" className={styles.sectionTitle}>
            Search Bookings
          </h2>
          <span className={styles.sectionRange}>
            Jump directly to any booking by reference, requester, keyword, or crew
          </span>
        </div>

        <div className={styles.searchRow}>
          <label htmlFor="dashboard-booking-search" className="sr-only">
            Search bookings by reference, requester, keyword, or crew
          </label>
          <input
            id="dashboard-booking-search"
            type="search"
            className={styles.searchInput}
            placeholder="Search e.g. EV-2026-..., requester name, podcast, Aberdeen..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          {searchQuery && (
            <button
              type="button"
              className={styles.secondaryBtn}
              onClick={() => setSearchQuery("")}
            >
              Clear
            </button>
          )}
        </div>

        {trimmedSearch && (
          <div className={styles.eventList} aria-live="polite">
            {searchResults.length === 0 ? (
              <div className={styles.emptyNote}>
                No bookings matched &ldquo;{searchQuery}&rdquo;.
              </div>
            ) : (
              searchResults.map(renderEventRow)
            )}
          </div>
        )}
      </section>

      {/* This Week & Next Week Events */}
      <section aria-label="Weekly Shoot Schedule" className={styles.weeksGrid}>
        <div className={styles.sectionCard}>
          <div className={styles.sectionHeader}>
            <h2 className={styles.sectionTitle}>This Week&apos;s Events</h2>
            <span className={styles.sectionRange}>{thisWeek.label}</span>
          </div>

          {loading ? (
            <div className={styles.emptyNote}>Loading schedule...</div>
          ) : thisWeekEvents.length === 0 ? (
            <div className={styles.emptyNote}>No active bookings scheduled this week.</div>
          ) : (
            <div className={styles.eventList}>{thisWeekEvents.map(renderEventRow)}</div>
          )}
        </div>

        <div className={styles.sectionCard}>
          <div className={styles.sectionHeader}>
            <h2 className={styles.sectionTitle}>Next Week&apos;s Events</h2>
            <span className={styles.sectionRange}>{nextWeek.label}</span>
          </div>

          {loading ? (
            <div className={styles.emptyNote}>Loading schedule...</div>
          ) : nextWeekEvents.length === 0 ? (
            <div className={styles.emptyNote}>No active bookings scheduled next week.</div>
          ) : (
            <div className={styles.eventList}>{nextWeekEvents.map(renderEventRow)}</div>
          )}
        </div>
      </section>
    </div>
  );
}
