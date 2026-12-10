"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import styles from "./admin.module.css";
import {
  BookingSubmissionResult,
  BookingStatus,
  BOOKING_STATUSES,
  AssignedStaffMember,
} from "@/types/booking";
import { SessionUser } from "@/lib/auth";

function formatStatusBadge(status: BookingStatus): string {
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

export default function AdminQueuePage() {
  const [bookings, setBookings] = useState<BookingSubmissionResult[]>([]);
  const [staffMembers, setStaffMembers] = useState<AssignedStaffMember[]>([]);
  const [currentUser, setCurrentUser] = useState<SessionUser | null>(null);
  const [filter, setFilter] = useState<"All" | BookingStatus>("All");
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [savingRef, setSavingRef] = useState<string | null>(null);
  const [notesDraft, setNotesDraft] = useState<Record<string, string>>({});

  // Tier 3 inline amendment state
  const [editingRef, setEditingRef] = useState<string | null>(null);
  const [editDetails, setEditDetails] = useState("");
  const [editDate, setEditDate] = useState("");
  const [editEndDate, setEditEndDate] = useState("");
  const [editTimeRange, setEditTimeRange] = useState("");
  const [editNotes, setEditNotes] = useState("");

  const fetchQueue = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/bookings", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        const items: BookingSubmissionResult[] = data.bookings || [];
        setBookings(items);
        setStaffMembers(data.staffMembers || []);
        setCurrentUser(data.currentUser || null);
        const initialNotes: Record<string, string> = {};
        items.forEach((b) => {
          initialNotes[b.reference] = b.adminNotes || "";
        });
        setNotesDraft(initialNotes);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchQueue();
  }, []);

  const handleDecision = async (reference: string, status: BookingStatus) => {
    setSavingRef(reference);
    try {
      const res = await fetch(`/api/bookings/${encodeURIComponent(reference)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status,
          adminNotes: notesDraft[reference] || "",
        }),
      });

      if (res.ok) {
        setBookings((prev) =>
          prev.map((b) =>
            b.reference === reference
              ? { ...b, status, adminNotes: notesDraft[reference] || "" }
              : b
          )
        );
      }
    } finally {
      setSavingRef(null);
    }
  };

  const handleToggleStaff = async (item: BookingSubmissionResult, member: AssignedStaffMember) => {
    const current = item.assignedStaff || [];
    const exists = current.some((s) => s.id === member.id);
    const updated = exists
      ? current.filter((s) => s.id !== member.id)
      : [...current, member];

    setSavingRef(item.reference);
    try {
      const res = await fetch(`/api/bookings/${encodeURIComponent(item.reference)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "ASSIGN_STAFF",
          assignedStaff: updated,
        }),
      });

      if (res.ok) {
        setBookings((prev) =>
          prev.map((b) =>
            b.reference === item.reference ? { ...b, assignedStaff: updated } : b
          )
        );
      }
    } finally {
      setSavingRef(null);
    }
  };

  const startTier3Edit = (item: BookingSubmissionResult) => {
    setEditingRef(item.reference);
    setEditDetails(item.bookingDetails);
    setEditDate(item.date);
    setEditEndDate(item.endDate || item.date);
    setEditTimeRange(item.timeRange);
    setEditNotes(item.notes || "");
  };

  const submitTier3Amendment = async (reference: string) => {
    setSavingRef(reference);
    try {
      const res = await fetch(`/api/bookings/${encodeURIComponent(reference)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "RESUBMIT_AMENDMENT",
          bookingDetails: editDetails,
          date: editDate,
          endDate: editEndDate || editDate,
          timeRange: editTimeRange,
          notes: editNotes,
        }),
      });

      if (res.ok) {
        setEditingRef(null);
        fetchQueue();
      } else {
        const err = await res.json();
        alert(err.error || "Unable to submit changes.");
      }
    } finally {
      setSavingRef(null);
    }
  };

  const getBadgeClass = (status: BookingStatus) => {
    switch (status) {
      case "Approved":
        return styles.badgeApproved;
      case "Rejected":
        return styles.badgeRejected;
      case "Amended":
        return styles.badgeAmended;
      default:
        return styles.badgePending;
    }
  };

  const canReviewWorkflow =
    currentUser?.role === "ADMIN" || currentUser?.role === "AV_STAFF";

  const trimmedSearch = searchQuery.trim().toLowerCase();
  const filteredBookings = bookings.filter((b) => {
    if (filter !== "All" && b.status !== filter) return false;
    if (!trimmedSearch) return true;
    const crewNames = (b.assignedStaff || []).map((s) => s.name).join(" ");
    const haystack = [
      b.reference,
      b.requesterName,
      b.requesterEmail,
      b.brand,
      b.bookingType,
      b.bookingDetails,
      b.deliverables || "",
      b.locationAddress || "",
      crewNames,
    ]
      .join(" ")
      .toLowerCase();
    return haystack.includes(trimmedSearch);
  });

  return (
    <div className={styles.wrapper}>
      <div className={styles.topBar}>
        <div>
          <h1 className={styles.title}>Production Booking Queue</h1>
          <p className={styles.subtitle}>
            {canReviewWorkflow
              ? "Review incoming requests, assign production crew, and manage Approve, Amend, or Reject status."
              : "View all submitted bookings, open direct booking links, and edit your own requests marked as needing changes."}
          </p>
        </div>

        <button type="button" className={styles.filterTab} onClick={fetchQueue}>
          Refresh Queue
        </button>
      </div>

      <div>
        <label htmlFor="admin-queue-search" className="sr-only">
          Search booking queue by reference, requester, keyword, location, or crew
        </label>
        <input
          id="admin-queue-search"
          type="search"
          className={styles.noteInput}
          placeholder="Search bookings by reference, requester, keyword, deliverables, location, or crew..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
        />
      </div>

      <div className={styles.filterRow} role="group" aria-label="Filter bookings by status">
        {(["All", ...BOOKING_STATUSES] as const).map((tab) => {
          const count =
            tab === "All"
              ? bookings.length
              : bookings.filter((b) => b.status === tab).length;
          return (
            <button
              key={tab}
              type="button"
              aria-pressed={filter === tab}
              onClick={() => setFilter(tab)}
              className={`${styles.filterTab} ${
                filter === tab ? styles.filterTabActive : ""
              }`}
            >
              {tab} ({count})
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className={styles.emptyState}>Loading booking requests...</div>
      ) : filteredBookings.length === 0 ? (
        <div className={styles.emptyState}>
          No bookings found matching your current filter.
        </div>
      ) : (
        filteredBookings.map((item) => {
          const ownerEmail = (item.createdByEmail || item.requesterEmail).toLowerCase();
          const isCreator =
            currentUser && ownerEmail === currentUser.email.toLowerCase();
          const canUserAmendThis =
            currentUser?.role === "BOOKING" &&
            isCreator &&
            item.status === "Amended";
          const isMultiDay = item.endDate && item.endDate !== item.date;

          return (
            <article key={item.reference} className={styles.card}>
              <div className={styles.cardHeader}>
                <div className={styles.refGroup}>
                  <Link
                    href={`/bookings/${encodeURIComponent(item.reference)}`}
                    className={styles.reference}
                    style={{ textDecoration: "underline" }}
                  >
                    {item.reference}
                  </Link>
                  <span className={styles.tag}>{item.classification}</span>
                  <span className={styles.tag}>{item.brand}</span>
                  {isMultiDay && <span className={styles.tag}>Multi-Day</span>}
                  {item.staffMasterUrl && <span className={styles.tag}>Staff Master</span>}
                  {(item.meetingNotes || item.meetingTranscriptUrl) && (
                    <span className={styles.tag}>Meeting Notes</span>
                  )}
                  {item.frameioUrl && <span className={styles.tag}>Frame.io</span>}
                  {item.sharepointUrl && <span className={styles.tag}>SharePoint</span>}
                </div>
                <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                  <Link
                    href={`/bookings/${encodeURIComponent(item.reference)}`}
                    style={{ fontSize: "12px", fontWeight: 600, color: "var(--color-primary)", textDecoration: "none" }}
                  >
                    Open / Edit Details &rarr;
                  </Link>
                  <span className={`${styles.tag} ${getBadgeClass(item.status)}`}>
                    {formatStatusBadge(item.status)}
                  </span>
                </div>
              </div>

              <div className={styles.metaGrid}>
                <div>
                  <div className={styles.metaLabel}>Requester</div>
                  <div className={styles.metaValue}>
                    {item.requesterName} ({item.requesterEmail})
                  </div>
                </div>
                <div>
                  <div className={styles.metaLabel}>Booking Type</div>
                  <div className={styles.metaValue}>{item.bookingType}</div>
                </div>
                <div>
                  <div className={styles.metaLabel}>Date & Time</div>
                  <div className={styles.metaValue}>
                    {isMultiDay ? `${item.date} → ${item.endDate}` : item.date} &bull; {item.timeRange}
                  </div>
                </div>
                <div>
                  <div className={styles.metaLabel}>Location</div>
                  <div className={styles.metaValue}>
                    {item.locationMode === "Online Only"
                      ? "Online Only"
                      : item.locationAddress || "Physical Location"}
                  </div>
                </div>
                <div>
                  <div className={styles.metaLabel}>Photography</div>
                  <div className={styles.metaValue}>
                    {item.photographerRequired
                      ? "Photographer Requested"
                      : "Not Required"}
                  </div>
                </div>
                <div>
                  <div className={styles.metaLabel}>Assigned Crew</div>
                  <div className={styles.metaValue}>
                    {item.assignedStaff && item.assignedStaff.length > 0
                      ? item.assignedStaff.map((s) => s.name).join(", ")
                      : "Unassigned"}
                  </div>
                </div>
              </div>

              {item.adminNotes && (
                <div className={styles.adminFeedbackBox}>
                  <strong>Production Team Note:</strong> {item.adminNotes}
                </div>
              )}

              {editingRef === item.reference ? (
                <div className={styles.decisionBar}>
                  <div className={styles.metaLabel}>Amend Your Booking Details</div>
                  <div className={styles.metaGrid}>
                    <div>
                      <label htmlFor={`edit-date-${item.reference}`} className={styles.metaLabel}>
                        Start Date
                      </label>
                      <input
                        id={`edit-date-${item.reference}`}
                        type="date"
                        className={styles.noteInput}
                        value={editDate}
                        onChange={(e) => setEditDate(e.target.value)}
                      />
                    </div>
                    <div>
                      <label htmlFor={`edit-end-${item.reference}`} className={styles.metaLabel}>
                        End Date
                      </label>
                      <input
                        id={`edit-end-${item.reference}`}
                        type="date"
                        min={editDate}
                        className={styles.noteInput}
                        value={editEndDate}
                        onChange={(e) => setEditEndDate(e.target.value)}
                      />
                    </div>
                    <div>
                      <label htmlFor={`edit-time-${item.reference}`} className={styles.metaLabel}>
                        Time Window
                      </label>
                      <input
                        id={`edit-time-${item.reference}`}
                        type="text"
                        className={styles.noteInput}
                        value={editTimeRange}
                        onChange={(e) => setEditTimeRange(e.target.value)}
                      />
                    </div>
                  </div>
                  <label htmlFor={`edit-details-${item.reference}`} className={styles.metaLabel}>
                    Booking Details
                  </label>
                  <textarea
                    id={`edit-details-${item.reference}`}
                    rows={3}
                    className={styles.noteInput}
                    value={editDetails}
                    onChange={(e) => setEditDetails(e.target.value)}
                  />
                  <label htmlFor={`edit-notes-${item.reference}`} className={styles.metaLabel}>
                    Additional Notes
                  </label>
                  <textarea
                    id={`edit-notes-${item.reference}`}
                    rows={2}
                    placeholder="Additional notes..."
                    className={styles.noteInput}
                    value={editNotes}
                    onChange={(e) => setEditNotes(e.target.value)}
                  />
                  <div className={styles.buttonGroup}>
                    <button
                      type="button"
                      className={styles.btnApprove}
                      disabled={savingRef === item.reference}
                      onClick={() => submitTier3Amendment(item.reference)}
                    >
                      Save & Resubmit for Approval
                    </button>
                    <button
                      type="button"
                      className={styles.filterTab}
                      onClick={() => setEditingRef(null)}
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div>
                    <div className={styles.metaLabel} style={{ marginBottom: "4px" }}>
                      Booking Details
                    </div>
                    <div className={styles.detailsBox}>{item.bookingDetails}</div>
                  </div>

                  {item.deliverables && (
                    <div>
                      <div className={styles.metaLabel} style={{ marginBottom: "4px" }}>
                        Deliverables
                      </div>
                      <div className={styles.detailsBox}>{item.deliverables}</div>
                    </div>
                  )}

                  {item.notes && (
                    <div>
                      <div className={styles.metaLabel} style={{ marginBottom: "4px" }}>
                        Requester Notes
                      </div>
                      <div className={styles.detailsBox}>{item.notes}</div>
                    </div>
                  )}

                  {canReviewWorkflow && (
                    <div className={styles.decisionBar}>
                      {staffMembers.length > 0 && (
                        <div>
                          <div className={styles.metaLabel} style={{ marginBottom: "6px" }}>
                            Assign Production Staff
                          </div>
                          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                            {staffMembers.map((member) => {
                              const isAssigned = (item.assignedStaff || []).some(
                                (s) => s.id === member.id
                              );
                              return (
                                <label
                                  key={member.id}
                                  style={{
                                    display: "inline-flex",
                                    alignItems: "center",
                                    gap: "6px",
                                    padding: "4px 10px",
                                    borderRadius: "4px",
                                    border: "1px solid var(--color-border)",
                                    backgroundColor: isAssigned
                                      ? "var(--color-primary-light)"
                                      : "var(--color-bg-card)",
                                    color: isAssigned
                                      ? "var(--color-primary)"
                                      : "var(--color-text-main)",
                                    fontSize: "12px",
                                    fontWeight: 600,
                                    cursor: "pointer",
                                  }}
                                >
                                  <input
                                    type="checkbox"
                                    checked={isAssigned}
                                    disabled={savingRef === item.reference}
                                    onChange={() => handleToggleStaff(item, member)}
                                  />
                                  {member.name}
                                </label>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      <label htmlFor={`admin-note-${item.reference}`} className="sr-only">
                        Production team notes for {item.reference}
                      </label>
                      <input
                        id={`admin-note-${item.reference}`}
                        type="text"
                        className={styles.noteInput}
                        placeholder="Optional production notes or amendment instructions..."
                        value={notesDraft[item.reference] || ""}
                        onChange={(e) =>
                          setNotesDraft((prev) => ({
                            ...prev,
                            [item.reference]: e.target.value,
                          }))
                        }
                      />

                      <div className={styles.buttonGroup}>
                        <button
                          type="button"
                          className={styles.btnApprove}
                          disabled={savingRef === item.reference}
                          onClick={() => handleDecision(item.reference, "Approved")}
                        >
                          ✓ Approve
                        </button>
                        <button
                          type="button"
                          className={styles.btnAmend}
                          disabled={savingRef === item.reference}
                          onClick={() => handleDecision(item.reference, "Amended")}
                        >
                          ✎ Amend
                        </button>
                        <button
                          type="button"
                          className={styles.btnReject}
                          disabled={savingRef === item.reference}
                          onClick={() => handleDecision(item.reference, "Rejected")}
                        >
                          ✕ Reject
                        </button>
                      </div>
                    </div>
                  )}

                  {canUserAmendThis && (
                    <div className={styles.decisionBar}>
                      <div className={styles.buttonGroup}>
                        <button
                          type="button"
                          className={styles.btnAmend}
                          onClick={() => startTier3Edit(item)}
                        >
                          ✎ Amend & Resubmit Booking
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </article>
          );
        })
      )}
    </div>
  );
}
