"use client";

export const runtime = "edge";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import {
  AssignedStaffMember,
  BookingStatus,
  BookingSubmissionResult,
} from "@/types/booking";
import {
  addSixMonthsIsoDate,
  formatDisplayDate,
  getStatusMeta,
} from "@/lib/utils";
import type { ConflictItem } from "@/lib/conflicts";

interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: "ADMIN" | "AV_STAFF" | "BOOKING";
}

export default function BookingDetailPage() {
  const params = useParams<{ reference: string }>();
  const referenceParam = params?.reference
    ? decodeURIComponent(params.reference)
    : "";

  const [user, setUser] = useState<SessionUser | null>(null);
  const [booking, setBooking] = useState<BookingSubmissionResult | null>(null);
  const [staffUsers, setStaffUsers] = useState<AssignedStaffMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [statusInput, setStatusInput] = useState<BookingStatus>("Pending");
  const [adminNotesInput, setAdminNotesInput] = useState("");
  const [selectedStaffIds, setSelectedStaffIds] = useState<string[]>([]);
  const [staffMasterUrl, setStaffMasterUrl] = useState("");
  const [frameioUrl, setFrameioUrl] = useState("");
  const [sharepointUrl, setSharepointUrl] = useState("");
  const [deliverablesInput, setDeliverablesInput] = useState("");
  const [meetingTranscriptUrl, setMeetingTranscriptUrl] = useState("");
  const [meetingNotes, setMeetingNotes] = useState("");

  // Crew & Schedule Conflict tracking
  const [crewConflictsByUserId, setCrewConflictsByUserId] = useState<
    Record<string, ConflictItem[]>
  >({});
  const [photographerConflicts, setPhotographerConflicts] = useState<
    ConflictItem[]
  >([]);

  const [showAmendForm, setShowAmendForm] = useState(false);
  const [amendDate, setAmendDate] = useState("");
  const [amendEndDate, setAmendEndDate] = useState("");
  const [amendTimeRange, setAmendTimeRange] = useState("");
  const [amendLocationMode, setAmendLocationMode] = useState("Physical Location");
  const [amendLocationAddress, setAmendLocationAddress] = useState("");
  const [amendDetails, setAmendDetails] = useState("");
  const [amendNotes, setAmendNotes] = useState("");
  const [actionReason, setActionReason] = useState("");

  const syncFormState = (b: BookingSubmissionResult) => {
    setStatusInput(b.status);
    setAdminNotesInput(b.adminNotes || "");
    setSelectedStaffIds((b.assignedStaff || []).map((s) => s.id));
    setStaffMasterUrl(b.staffMasterUrl || "");
    setFrameioUrl(b.frameioUrl || "");
    setSharepointUrl(b.sharepointUrl || "");
    setDeliverablesInput(b.deliverables || "");
    setMeetingTranscriptUrl(b.meetingTranscriptUrl || "");
    setMeetingNotes(b.meetingNotes || "");

    setAmendDate(b.date || "");
    setAmendEndDate(b.endDate || b.date || "");
    setAmendTimeRange(b.timeRange || "");
    setAmendLocationMode(b.locationMode || "Physical Location");
    setAmendLocationAddress(b.locationAddress || "");
    setAmendDetails(b.bookingDetails || "");
    setAmendNotes(b.notes || "");
  };

  useEffect(() => {
    if (!referenceParam) return;
    let active = true;

    async function loadRecord() {
      try {
        const [meRes, bookingRes] = await Promise.all([
          fetch("/api/auth/me"),
          fetch(`/api/bookings/${encodeURIComponent(referenceParam)}`),
        ]);

        if (!active) return;

        if (meRes.ok) {
          const meData = await meRes.json();
          setUser(meData.user || null);
        }

        const data = await bookingRes.json();
        if (!bookingRes.ok) {
          setError(data.error || "Booking not found.");
          setLoading(false);
          return;
        }

        const b: BookingSubmissionResult = data.booking;
        setBooking(b);
        setStaffUsers(Array.isArray(data.staffUsers) ? data.staffUsers : []);
        syncFormState(b);
        setLoading(false);
      } catch {
        if (active) {
          setError("Network error while loading booking record.");
          setLoading(false);
        }
      }
    }

    loadRecord();
    return () => {
      active = false;
    };
  }, [referenceParam]);

  // Fetch crew & photographer conflicts for this booking's date/time window
  useEffect(() => {
    if (!booking?.date) return;
    let active = true;

    async function loadBookingConflicts() {
      if (!booking) return;
      try {
        const params = new URLSearchParams({
          date: booking.date,
          endDate: booking.endDate || booking.date,
          timeRange: booking.timeRange || "",
          photographerRequired: String(Boolean(booking.photographerRequired)),
          excludeRef: booking.reference,
        });
        const res = await fetch(`/api/bookings/conflicts?${params.toString()}`);
        if (!active || !res.ok) return;
        const data = await res.json();
        setCrewConflictsByUserId(data.crewConflictsByUserId || {});
        setPhotographerConflicts(
          Array.isArray(data.photographerConflicts)
            ? data.photographerConflicts
            : []
        );
      } catch {
        // Ignore non-critical background conflict lookup errors
      }
    }

    loadBookingConflicts();
    return () => {
      active = false;
    };
  }, [booking]);

  const isStaffOrAdmin = user?.role === "ADMIN" || user?.role === "AV_STAFF";
  const tierLabel =
    user?.role === "ADMIN"
      ? "Tier 1 Approver"
      : user?.role === "AV_STAFF"
      ? "Tier 2 Approver"
      : null;

  const isOwner = Boolean(
    user &&
      booking &&
      (booking.requesterEmail?.trim().toLowerCase() ===
        user.email.trim().toLowerCase() ||
        booking.createdByEmail?.trim().toLowerCase() ===
          user.email.trim().toLowerCase())
  );
  const canManageBooking = isStaffOrAdmin || isOwner;

  const selectedCrewConflicts = selectedStaffIds.flatMap((staffId) => {
    const member = staffUsers.find((s) => s.id === staffId);
    const clashes = crewConflictsByUserId[staffId] || [];
    return clashes.map((c) => ({
      memberName: member?.name || "Crew member",
      conflict: c,
    }));
  });

  const toggleStaffMember = (memberId: string) => {
    setSelectedStaffIds((prev) =>
      prev.includes(memberId)
        ? prev.filter((id) => id !== memberId)
        : [...prev, memberId]
    );
  };

  const handleQuickDecision = async (nextStatus: "Approved" | "Rejected") => {
    if (!booking || !isStaffOrAdmin) return;
    if (
      nextStatus === "Rejected" &&
      !window.confirm(`Reject booking ${booking.reference}?`)
    ) {
      return;
    }

    setActionBusy(true);
    setError(null);
    setSuccessMsg(null);

    try {
      const res = await fetch(
        `/api/bookings/${encodeURIComponent(booking.reference)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            status: nextStatus,
            adminNotes: adminNotesInput,
          }),
        }
      );

      const data = await res.json();
      setActionBusy(false);

      if (!res.ok) {
        setError(data.error || `Failed to mark booking as ${nextStatus}.`);
        return;
      }

      setBooking(data.booking);
      syncFormState(data.booking);
      setSuccessMsg(
        nextStatus === "Approved"
          ? `Booking ${booking.reference} approved.`
          : `Booking ${booking.reference} rejected.`
      );
    } catch {
      setActionBusy(false);
      setError(`Network error while updating status to ${nextStatus}.`);
    }
  };

  const handleRequesterAction = async (action: "postpone" | "cancel") => {
    if (!booking) return;
    const previewDate = formatDisplayDate(addSixMonthsIsoDate(booking.date));
    const confirmText =
      action === "postpone"
        ? `Postpone ${booking.reference}? This will mark the booking as Postponed and automatically move the date 6 months forward to ${previewDate}.`
        : `Cancel ${booking.reference}? This will mark the booking as Cancelled / Rejected.`;

    if (!window.confirm(confirmText)) return;

    setActionBusy(true);
    setError(null);
    setSuccessMsg(null);

    try {
      const res = await fetch(
        `/api/bookings/${encodeURIComponent(booking.reference)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            requesterAction: action,
            reason: actionReason.trim(),
          }),
        }
      );

      const data = await res.json();
      setActionBusy(false);

      if (!res.ok) {
        setError(data.error || `Failed to ${action} booking.`);
        return;
      }

      setBooking(data.booking);
      syncFormState(data.booking);
      setActionReason("");
      setSuccessMsg(
        action === "postpone"
          ? `Booking postponed — date moved forward 6 months to ${formatDisplayDate(
              data.booking.date
            )}.`
          : "Booking has been cancelled."
      );
    } catch {
      setActionBusy(false);
      setError(`Network error while trying to ${action} booking.`);
    }
  };

  const handleAmendSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!booking) return;
    setActionBusy(true);
    setError(null);
    setSuccessMsg(null);

    try {
      const res = await fetch(
        `/api/bookings/${encodeURIComponent(booking.reference)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            resubmitByUser: true,
            date: amendDate,
            endDate: amendEndDate || amendDate,
            timeRange: amendTimeRange,
            locationMode: amendLocationMode,
            locationAddress:
              amendLocationMode === "Online Only" ? "" : amendLocationAddress,
            bookingDetails: amendDetails,
            notes: amendNotes,
          }),
        }
      );

      const data = await res.json();
      setActionBusy(false);

      if (!res.ok) {
        setError(data.error || "Failed to submit booking amendment.");
        return;
      }

      setBooking(data.booking);
      syncFormState(data.booking);
      setShowAmendForm(false);
      setSuccessMsg("Booking amended and saved.");
    } catch {
      setActionBusy(false);
      setError("Network error while saving amendment.");
    }
  };

  const handleSaveChanges = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!booking) return;
    setSaving(true);
    setError(null);
    setSuccessMsg(null);

    const assignedStaffPayload = staffUsers.filter((s) =>
      selectedStaffIds.includes(s.id)
    );

    const prevFrameio = (booking.frameioUrl || "").trim();
    const prevSharepoint = (booking.sharepointUrl || "").trim();
    const nextFrameio = frameioUrl.trim();
    const nextSharepoint = sharepointUrl.trim();

    const frameioAdded = Boolean(nextFrameio && nextFrameio !== prevFrameio);
    const sharepointAdded = Boolean(
      nextSharepoint && nextSharepoint !== prevSharepoint
    );

    try {
      const res = await fetch(
        `/api/bookings/${encodeURIComponent(booking.reference)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            isStaffOrAdmin
              ? {
                  status: statusInput,
                  adminNotes: adminNotesInput,
                  assignedStaff: assignedStaffPayload,
                  staffMasterUrl,
                  frameioUrl,
                  sharepointUrl,
                  deliverables: deliverablesInput,
                  meetingTranscriptUrl,
                  meetingNotes,
                }
              : {
                  deliverables: deliverablesInput,
                  meetingTranscriptUrl,
                  meetingNotes,
                }
          ),
        }
      );

      const data = await res.json();
      setSaving(false);

      if (!res.ok) {
        setError(data.error || "Failed to save booking updates.");
        return;
      }

      setBooking(data.booking);
      syncFormState(data.booking);

      if (frameioAdded && sharepointAdded) {
        setSuccessMsg(
          "Booking updated — Frame.io review link and event images email alert sent to requester."
        );
      } else if (frameioAdded) {
        setSuccessMsg(
          "Booking updated — Frame.io review link email alert sent to requester."
        );
      } else if (sharepointAdded) {
        setSuccessMsg(
          "Booking updated — Event images email alert sent to requester."
        );
      } else {
        setSuccessMsg("Booking record updated successfully.");
      }
    } catch {
      setSaving(false);
      setError("Network error while saving changes.");
    }
  };

  if (loading) {
    return (
      <div style={{ maxWidth: "920px", margin: "32px auto", padding: "0 16px" }}>
        <p style={{ fontSize: "14px", color: "var(--color-text-subtle)" }}>
          Loading booking record...
        </p>
      </div>
    );
  }

  if (error && !booking) {
    return (
      <div style={{ maxWidth: "920px", margin: "32px auto", padding: "0 16px" }}>
        <div
          role="alert"
          style={{
            padding: "16px",
            borderRadius: "6px",
            backgroundColor: "var(--status-rejected-bg)",
            border: "1px solid var(--status-rejected-border)",
            color: "var(--status-rejected-text)",
            fontSize: "14px",
            fontWeight: 600,
            marginBottom: "16px",
          }}
        >
          {error}
        </div>
        <a
          href="/"
          style={{
            display: "inline-block",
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
          &larr; Back to Dashboard
        </a>
      </div>
    );
  }

  if (!booking) return null;

  const statusMeta = getStatusMeta(booking.status);
  const isMultiDay = booking.endDate && booking.endDate !== booking.date;
  const postponedPreviewDate = formatDisplayDate(
    addSixMonthsIsoDate(booking.date)
  );

  return (
    <div style={{ maxWidth: "960px", margin: "24px auto", padding: "0 16px" }}>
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
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            gap: "10px",
          }}
        >
          <h1
            style={{
              fontSize: "22px",
              fontWeight: 700,
              fontFamily: "monospace",
              margin: 0,
            }}
          >
            {booking.reference}
          </h1>

          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "4px",
              padding: "3px 10px",
              borderRadius: "999px",
              fontSize: "12px",
              fontWeight: 700,
              backgroundColor: statusMeta.bgVar,
              border: `1px solid ${statusMeta.borderVar}`,
              color: statusMeta.textVar,
            }}
          >
            <span>{statusMeta.symbol}</span>
            <span>{statusMeta.label}</span>
          </span>

          {isStaffOrAdmin && (
            <div
              style={{
                display: "inline-flex",
                flexWrap: "wrap",
                alignItems: "center",
                gap: "6px",
                paddingLeft: "4px",
              }}
            >
              {tierLabel && (
                <span
                  style={{
                    fontSize: "11px",
                    fontWeight: 600,
                    color: "var(--color-text-subtle)",
                    backgroundColor: "var(--color-bg-card)",
                    border: "1px solid var(--color-border)",
                    borderRadius: "4px",
                    padding: "3px 7px",
                  }}
                >
                  {tierLabel}
                </span>
              )}

              {booking.status !== "Approved" && (
                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={() => handleQuickDecision("Approved")}
                  style={{
                    padding: "5px 12px",
                    borderRadius: "4px",
                    border: "1px solid var(--status-approved-border)",
                    backgroundColor: "var(--status-approved-bg)",
                    color: "var(--status-approved-text)",
                    fontSize: "12px",
                    fontWeight: 700,
                    cursor: actionBusy ? "not-allowed" : "pointer",
                    whiteSpace: "nowrap",
                  }}
                >
                  ✓ Approve
                </button>
              )}

              {booking.status !== "Rejected" && (
                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={() => handleQuickDecision("Rejected")}
                  style={{
                    padding: "5px 12px",
                    borderRadius: "4px",
                    border: "1px solid var(--status-rejected-border)",
                    backgroundColor: "var(--status-rejected-bg)",
                    color: "var(--status-rejected-text)",
                    fontSize: "12px",
                    fontWeight: 700,
                    cursor: actionBusy ? "not-allowed" : "pointer",
                    whiteSpace: "nowrap",
                  }}
                >
                  ✕ Reject
                </button>
              )}
            </div>
          )}
        </div>

        <div style={{ display: "flex", gap: "8px" }}>
          <a
            href="/calendar"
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
            Schedule Calendar
          </a>
          <a
            href="/"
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
            &larr; Dashboard
          </a>
        </div>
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
            marginBottom: "14px",
          }}
        >
          {error}
        </div>
      )}

      {successMsg && (
        <div
          role="status"
          style={{
            padding: "12px",
            borderRadius: "6px",
            backgroundColor: "var(--status-approved-bg)",
            border: "1px solid var(--status-approved-border)",
            color: "var(--status-approved-text)",
            fontSize: "13px",
            fontWeight: 600,
            marginBottom: "14px",
          }}
        >
          {successMsg}
        </div>
      )}

      <div
        style={{
          backgroundColor: "var(--color-bg-card)",
          border: "1px solid var(--color-border)",
          borderRadius: "8px",
          padding: "20px",
          marginBottom: "20px",
          boxShadow: "var(--shadow-card)",
        }}
      >
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
            gap: "14px",
            marginBottom: "18px",
            fontSize: "13px",
          }}
        >
          <div>
            <div style={{ color: "var(--color-text-subtle)", fontSize: "11px" }}>
              Brand &amp; Classification
            </div>
            <div style={{ fontWeight: 700, marginTop: "2px" }}>
              {booking.brand} ({booking.classification})
              {booking.efwdFormat ? ` — ${booking.efwdFormat}` : ""}
            </div>
          </div>

          <div>
            <div style={{ color: "var(--color-text-subtle)", fontSize: "11px" }}>
              Booking Type
            </div>
            <div style={{ fontWeight: 700, marginTop: "2px" }}>
              {booking.bookingType}
            </div>
          </div>

          <div>
            <div style={{ color: "var(--color-text-subtle)", fontSize: "11px" }}>
              Schedule
            </div>
            <div style={{ fontWeight: 700, marginTop: "2px" }}>
              {formatDisplayDate(booking.date)}
              {isMultiDay ? ` → ${formatDisplayDate(booking.endDate)}` : ""} (
              {booking.timeRange})
            </div>
          </div>

          <div>
            <div style={{ color: "var(--color-text-subtle)", fontSize: "11px" }}>
              Location
            </div>
            <div style={{ fontWeight: 700, marginTop: "2px" }}>
              {booking.locationMode === "Online Only"
                ? "Online Only"
                : booking.locationAddress || "Physical Location"}
            </div>
          </div>

          <div>
            <div style={{ color: "var(--color-text-subtle)", fontSize: "11px" }}>
              Requester
            </div>
            <div style={{ fontWeight: 700, marginTop: "2px" }}>
              {booking.requesterName} ({booking.requesterEmail})
            </div>
          </div>

          <div>
            <div style={{ color: "var(--color-text-subtle)", fontSize: "11px" }}>
              Photographer Required
            </div>
            <div style={{ fontWeight: 700, marginTop: "2px" }}>
              {booking.photographerRequired ? "Yes (Eve Conroy)" : "No"}
            </div>
          </div>
        </div>

        {photographerConflicts.length > 0 && (
          <div
            role="alert"
            style={{
              padding: "10px 12px",
              borderRadius: "6px",
              backgroundColor: "#fef3c7",
              border: "1px solid #f59e0b",
              color: "#92400e",
              fontSize: "12px",
              fontWeight: 600,
              marginBottom: "12px",
            }}
          >
            Photographer Overlap Warning: Eve Conroy is also requested on{" "}
            {photographerConflicts
              .map(
                (c) =>
                  `${c.reference} (${formatDisplayDate(c.date)}, ${c.timeRange})`
              )
              .join("; ")}
            .
          </div>
        )}

        <div
          style={{
            padding: "12px",
            borderRadius: "6px",
            backgroundColor: "var(--color-bg-canvas)",
            border: "1px solid var(--color-border)",
            fontSize: "13px",
            marginBottom: booking.notes ? "12px" : 0,
          }}
        >
          <div
            style={{
              fontSize: "11px",
              fontWeight: 700,
              color: "var(--color-text-subtle)",
              marginBottom: "4px",
            }}
          >
            Booking Brief &amp; Details
          </div>
          <div style={{ whiteSpace: "pre-wrap", lineHeight: 1.5 }}>
            {booking.bookingDetails}
          </div>
        </div>

        {booking.notes && (
          <div
            style={{
              padding: "10px 12px",
              borderRadius: "6px",
              backgroundColor: "var(--color-bg-canvas)",
              border: "1px solid var(--color-border)",
              fontSize: "12px",
              color: "var(--color-text-subtle)",
              whiteSpace: "pre-wrap",
            }}
          >
            <strong>Notes / Activity Log:</strong> {booking.notes}
          </div>
        )}
      </div>

      {canManageBooking && (
        <div
          style={{
            backgroundColor: "var(--color-bg-card)",
            border: "1px solid var(--color-border)",
            borderRadius: "8px",
            padding: "20px",
            marginBottom: "20px",
            boxShadow: "var(--shadow-card)",
          }}
        >
          <h2 style={{ fontSize: "17px", fontWeight: 700, margin: "0 0 6px" }}>
            Manage Booking Request
          </h2>
          <p
            style={{
              fontSize: "13px",
              color: "var(--color-text-subtle)",
              margin: "0 0 14px",
            }}
          >
            Amend details, postpone this booking automatically by 6 months (to{" "}
            <strong>{postponedPreviewDate}</strong>), or cancel the request.
          </p>

          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: "10px",
              alignItems: "center",
              marginBottom: showAmendForm ? "16px" : 0,
            }}
          >
            <button
              type="button"
              onClick={() => setShowAmendForm((prev) => !prev)}
              style={{
                padding: "8px 14px",
                borderRadius: "4px",
                border: "1px solid var(--color-border)",
                backgroundColor: "var(--color-bg-canvas)",
                color: "var(--color-text-main)",
                fontSize: "13px",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              {showAmendForm ? "Close Amend Form" : "✎ Amend Booking"}
            </button>

            <input
              type="text"
              placeholder="Optional reason for postponing or cancelling..."
              value={actionReason}
              onChange={(e) => setActionReason(e.target.value)}
              style={{
                flex: "1 1 220px",
                minWidth: 0,
                padding: "8px 10px",
                borderRadius: "4px",
                border: "1px solid var(--color-border)",
                backgroundColor: "var(--color-bg-canvas)",
                color: "var(--color-text-main)",
                fontSize: "13px",
              }}
            />

            <button
              type="button"
              disabled={actionBusy}
              onClick={() => handleRequesterAction("postpone")}
              style={{
                padding: "8px 14px",
                borderRadius: "4px",
                border: "1px solid #d8b4fe",
                backgroundColor: "#f3e8ff",
                color: "#6b21a8",
                fontSize: "13px",
                fontWeight: 700,
                cursor: actionBusy ? "not-allowed" : "pointer",
              }}
            >
              ⏸ Postpone (+6 Months)
            </button>

            <button
              type="button"
              disabled={actionBusy || booking.status === "Rejected"}
              onClick={() => handleRequesterAction("cancel")}
              style={{
                padding: "8px 14px",
                borderRadius: "4px",
                border: "1px solid var(--status-rejected-border)",
                backgroundColor: "var(--status-rejected-bg)",
                color: "var(--status-rejected-text)",
                fontSize: "13px",
                fontWeight: 700,
                cursor:
                  actionBusy || booking.status === "Rejected"
                    ? "not-allowed"
                    : "pointer",
              }}
            >
              ✕ Cancel Booking
            </button>
          </div>

          {showAmendForm && (
            <form
              onSubmit={handleAmendSubmit}
              style={{
                paddingTop: "16px",
                borderTop: "1px solid var(--color-border)",
                display: "flex",
                flexDirection: "column",
                gap: "12px",
              }}
            >
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
                  gap: "12px",
                }}
              >
                <div>
                  <label
                    htmlFor="amend-date"
                    style={{
                      display: "block",
                      fontSize: "12px",
                      fontWeight: 600,
                      marginBottom: "4px",
                    }}
                  >
                    Start Date
                  </label>
                  <input
                    id="amend-date"
                    type="date"
                    required
                    value={amendDate}
                    onChange={(e) => setAmendDate(e.target.value)}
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
                  <label
                    htmlFor="amend-end-date"
                    style={{
                      display: "block",
                      fontSize: "12px",
                      fontWeight: 600,
                      marginBottom: "4px",
                    }}
                  >
                    End Date
                  </label>
                  <input
                    id="amend-end-date"
                    type="date"
                    value={amendEndDate}
                    onChange={(e) => setAmendEndDate(e.target.value)}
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
                  <label
                    htmlFor="amend-time"
                    style={{
                      display: "block",
                      fontSize: "12px",
                      fontWeight: 600,
                      marginBottom: "4px",
                    }}
                  >
                    Time Range
                  </label>
                  <input
                    id="amend-time"
                    type="text"
                    required
                    value={amendTimeRange}
                    onChange={(e) => setAmendTimeRange(e.target.value)}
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

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                  gap: "12px",
                }}
              >
                <div>
                  <label
                    htmlFor="amend-loc-mode"
                    style={{
                      display: "block",
                      fontSize: "12px",
                      fontWeight: 600,
                      marginBottom: "4px",
                    }}
                  >
                    Location Mode
                  </label>
                  <select
                    id="amend-loc-mode"
                    value={amendLocationMode}
                    onChange={(e) => setAmendLocationMode(e.target.value)}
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
                    <option value="Physical Location">Physical Location</option>
                    <option value="Online Only">Online Only</option>
                  </select>
                </div>

                {amendLocationMode !== "Online Only" && (
                  <div>
                    <label
                      htmlFor="amend-loc-address"
                      style={{
                        display: "block",
                        fontSize: "12px",
                        fontWeight: 600,
                        marginBottom: "4px",
                      }}
                    >
                      Venue / Address
                    </label>
                    <input
                      id="amend-loc-address"
                      type="text"
                      value={amendLocationAddress}
                      onChange={(e) => setAmendLocationAddress(e.target.value)}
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
                )}
              </div>

              <div>
                <label
                  htmlFor="amend-details"
                  style={{
                    display: "block",
                    fontSize: "12px",
                    fontWeight: 600,
                    marginBottom: "4px",
                  }}
                >
                  Amended Booking Brief &amp; Details
                </label>
                <textarea
                  id="amend-details"
                  rows={3}
                  required
                  value={amendDetails}
                  onChange={(e) => setAmendDetails(e.target.value)}
                  style={{
                    width: "100%",
                    padding: "8px 10px",
                    borderRadius: "4px",
                    border: "1px solid var(--color-border)",
                    backgroundColor: "var(--color-bg-canvas)",
                    color: "var(--color-text-main)",
                    fontSize: "13px",
                  }}
                />
              </div>

              <div>
                <label
                  htmlFor="amend-notes"
                  style={{
                    display: "block",
                    fontSize: "12px",
                    fontWeight: 600,
                    marginBottom: "4px",
                  }}
                >
                  Amendment Notes
                </label>
                <input
                  id="amend-notes"
                  type="text"
                  value={amendNotes}
                  onChange={(e) => setAmendNotes(e.target.value)}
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
                <button
                  type="submit"
                  disabled={actionBusy}
                  style={{
                    padding: "8px 16px",
                    borderRadius: "4px",
                    border: "none",
                    backgroundColor: "var(--color-primary)",
                    color: "#ffffff",
                    fontSize: "13px",
                    fontWeight: 600,
                    cursor: actionBusy ? "not-allowed" : "pointer",
                  }}
                >
                  {actionBusy ? "Saving Amendment..." : "Save Amendment"}
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      <form
        onSubmit={handleSaveChanges}
        style={{
          backgroundColor: "var(--color-bg-card)",
          border: "1px solid var(--color-border)",
          borderRadius: "8px",
          padding: "20px",
          boxShadow: "var(--shadow-card)",
          display: "flex",
          flexDirection: "column",
          gap: "16px",
        }}
      >
        <h2 style={{ fontSize: "17px", fontWeight: 700, margin: 0 }}>
          Production Review &amp; Deliverables
        </h2>

        {isStaffOrAdmin && (
          <>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                gap: "14px",
              }}
            >
              <div>
                <label
                  htmlFor="booking-status"
                  style={{
                    display: "block",
                    fontSize: "13px",
                    fontWeight: 600,
                    marginBottom: "4px",
                  }}
                >
                  Booking Status
                </label>
                <select
                  id="booking-status"
                  value={statusInput}
                  onChange={(e) =>
                    setStatusInput(e.target.value as BookingStatus)
                  }
                  style={{
                    width: "100%",
                    padding: "8px 10px",
                    borderRadius: "4px",
                    border: "1px solid var(--color-border)",
                    backgroundColor: "var(--color-bg-canvas)",
                    color: "var(--color-text-main)",
                    fontSize: "14px",
                  }}
                >
                  <option value="Pending">Pending</option>
                  <option value="Approved">Approved</option>
                  <option value="Amended">Amended (Request Changes)</option>
                  <option value="Postponed">Postponed (+6 Months)</option>
                  <option value="Rejected">Rejected / Cancelled</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="admin-notes"
                  style={{
                    display: "block",
                    fontSize: "13px",
                    fontWeight: 600,
                    marginBottom: "4px",
                  }}
                >
                  Production Team Notes (sent on status change)
                </label>
                <input
                  id="admin-notes"
                  type="text"
                  value={adminNotesInput}
                  onChange={(e) => setAdminNotesInput(e.target.value)}
                  placeholder="Optional notes for requester / crew..."
                  style={{
                    width: "100%",
                    padding: "8px 10px",
                    borderRadius: "4px",
                    border: "1px solid var(--color-border)",
                    backgroundColor: "var(--color-bg-canvas)",
                    color: "var(--color-text-main)",
                    fontSize: "14px",
                  }}
                />
              </div>
            </div>

            {staffUsers.length > 0 && (
              <div>
                <div
                  style={{
                    fontSize: "13px",
                    fontWeight: 600,
                    marginBottom: "6px",
                  }}
                >
                  Assigned Production Crew
                </div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "10px" }}>
                  {staffUsers.map((member) => {
                    const memberConflicts =
                      crewConflictsByUserId[member.id] || [];
                    const hasClash = memberConflicts.length > 0;
                    const isChecked = selectedStaffIds.includes(member.id);

                    return (
                      <label
                        key={member.id}
                        title={
                          hasClash
                            ? `Already assigned to: ${memberConflicts
                                .map((c) => `${c.reference} (${c.timeRange})`)
                                .join(", ")}`
                            : undefined
                        }
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "6px",
                          padding: "6px 10px",
                          borderRadius: "4px",
                          border: hasClash
                            ? "1px solid #f59e0b"
                            : "1px solid var(--color-border)",
                          backgroundColor: hasClash
                            ? "#fef3c7"
                            : "var(--color-bg-canvas)",
                          color: hasClash ? "#92400e" : "var(--color-text-main)",
                          fontSize: "13px",
                          cursor: "pointer",
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleStaffMember(member.id)}
                        />
                        <span>{member.name}</span>
                        {hasClash && (
                          <span
                            style={{
                              fontSize: "11px",
                              fontWeight: 700,
                              padding: "1px 5px",
                              borderRadius: "999px",
                              backgroundColor: "#f59e0b",
                              color: "#ffffff",
                            }}
                          >
                            Booked ({memberConflicts.length})
                          </span>
                        )}
                      </label>
                    );
                  })}
                </div>

                {selectedCrewConflicts.length > 0 && (
                  <div
                    role="alert"
                    style={{
                      marginTop: "10px",
                      padding: "10px 12px",
                      borderRadius: "6px",
                      backgroundColor: "#fef3c7",
                      border: "1px solid #f59e0b",
                      color: "#92400e",
                      fontSize: "12px",
                    }}
                  >
                    <strong>Crew Double-Booking Warning:</strong>
                    <ul style={{ margin: "4px 0 0 18px", padding: 0 }}>
                      {selectedCrewConflicts.map(({ memberName, conflict }, i) => (
                        <li key={`${memberName}-${conflict.reference}-${i}`}>
                          <strong>{memberName}</strong> is already assigned to{" "}
                          <strong>{conflict.reference}</strong> ({conflict.brand} ·{" "}
                          {conflict.bookingType}) on{" "}
                          {formatDisplayDate(conflict.date)} ({conflict.timeRange},{" "}
                          {conflict.locationLabel})
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
                gap: "12px",
              }}
            >
              <div>
                <label
                  htmlFor="frameio-url"
                  style={{
                    display: "block",
                    fontSize: "13px",
                    fontWeight: 600,
                    marginBottom: "4px",
                  }}
                >
                  Frame.io Review URL (sends alert email when added)
                </label>
                <input
                  id="frameio-url"
                  type="url"
                  placeholder="https://app.frame.io/..."
                  value={frameioUrl}
                  onChange={(e) => setFrameioUrl(e.target.value)}
                  style={{
                    width: "100%",
                    padding: "8px 10px",
                    borderRadius: "4px",
                    border: "1px solid var(--color-border)",
                    backgroundColor: "var(--color-bg-canvas)",
                    color: "var(--color-text-main)",
                    fontSize: "13px",
                  }}
                />
              </div>

              <div>
                <label
                  htmlFor="sharepoint-url"
                  style={{
                    display: "block",
                    fontSize: "13px",
                    fontWeight: 600,
                    marginBottom: "4px",
                  }}
                >
                  SharePoint / Event Images URL (sends alert email when added)
                </label>
                <input
                  id="sharepoint-url"
                  type="url"
                  placeholder="https://..."
                  value={sharepointUrl}
                  onChange={(e) => setSharepointUrl(e.target.value)}
                  style={{
                    width: "100%",
                    padding: "8px 10px",
                    borderRadius: "4px",
                    border: "1px solid var(--color-border)",
                    backgroundColor: "var(--color-bg-canvas)",
                    color: "var(--color-text-main)",
                    fontSize: "13px",
                  }}
                />
              </div>

              <div>
                <label
                  htmlFor="staff-master-url"
                  style={{
                    display: "block",
                    fontSize: "13px",
                    fontWeight: 600,
                    marginBottom: "4px",
                  }}
                >
                  Staff Master / Trello URL
                </label>
                <input
                  id="staff-master-url"
                  type="url"
                  placeholder="https://..."
                  value={staffMasterUrl}
                  onChange={(e) => setStaffMasterUrl(e.target.value)}
                  style={{
                    width: "100%",
                    padding: "8px 10px",
                    borderRadius: "4px",
                    border: "1px solid var(--color-border)",
                    backgroundColor: "var(--color-bg-canvas)",
                    color: "var(--color-text-main)",
                    fontSize: "13px",
                  }}
                />
              </div>
            </div>
          </>
        )}

        <div>
          <label
            htmlFor="deliverables-input"
            style={{
              display: "block",
              fontSize: "13px",
              fontWeight: 600,
              marginBottom: "4px",
            }}
          >
            Expected / Completed Deliverables
          </label>
          <textarea
            id="deliverables-input"
            rows={3}
            value={deliverablesInput}
            onChange={(e) => setDeliverablesInput(e.target.value)}
            placeholder="List video edits, social cutdowns, thumbnails, or master files..."
            style={{
              width: "100%",
              padding: "8px 10px",
              borderRadius: "4px",
              border: "1px solid var(--color-border)",
              backgroundColor: "var(--color-bg-canvas)",
              color: "var(--color-text-main)",
              fontSize: "13px",
            }}
          />
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
            gap: "12px",
          }}
        >
          <div>
            <label
              htmlFor="meeting-transcript-url"
              style={{
                display: "block",
                fontSize: "13px",
                fontWeight: 600,
                marginBottom: "4px",
              }}
            >
              Pre-Shoot / Review Meeting Transcript URL
            </label>
            <input
              id="meeting-transcript-url"
              type="url"
              placeholder="https://..."
              value={meetingTranscriptUrl}
              onChange={(e) => setMeetingTranscriptUrl(e.target.value)}
              style={{
                width: "100%",
                padding: "8px 10px",
                borderRadius: "4px",
                border: "1px solid var(--color-border)",
                backgroundColor: "var(--color-bg-canvas)",
                color: "var(--color-text-main)",
                fontSize: "13px",
              }}
            />
          </div>

          <div>
            <label
              htmlFor="meeting-notes"
              style={{
                display: "block",
                fontSize: "13px",
                fontWeight: 600,
                marginBottom: "4px",
              }}
            >
              Post-Production / Review Notes
            </label>
            <textarea
              id="meeting-notes"
              rows={3}
              placeholder="Review feedback, cut timestamps, or sign-off notes..."
              value={meetingNotes}
              onChange={(e) => setMeetingNotes(e.target.value)}
              style={{
                width: "100%",
                padding: "8px 10px",
                borderRadius: "4px",
                border: "1px solid var(--color-border)",
                backgroundColor: "var(--color-bg-canvas)",
                color: "var(--color-text-main)",
                fontSize: "13px",
              }}
            />
          </div>
        </div>

        {canManageBooking && (
          <div>
            <button
              type="submit"
              disabled={saving}
              style={{
                padding: "10px 18px",
                borderRadius: "4px",
                border: "none",
                backgroundColor: "var(--color-primary)",
                color: "#ffffff",
                fontSize: "14px",
                fontWeight: 600,
                cursor: saving ? "not-allowed" : "pointer",
              }}
            >
              {saving ? "Saving..." : "Save Booking Updates"}
            </button>
          </div>
        )}
      </form>
    </div>
  );
}
