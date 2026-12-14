"use client";

export const runtime = "edge";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import {
  AssignedStaffMember,
  BookingStatus,
  BookingSubmissionResult,
  MemberRecord,
} from "@/types/booking";
import {
  getFirstMondayOfNextMonthIsoDate,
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

interface AuthMeResponse {
  user?: SessionUser | null;
}

interface BookingDetailApiResponse {
  error?: string;
  booking?: BookingSubmissionResult;
  staffUsers?: AssignedStaffMember[];
}

function buildMemberSlugFromCompany(companyName: string): string {
  const clean = companyName.trim().toLowerCase();
  if (!clean) return "";
  return clean
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

interface BookingPatchApiResponse {
  error?: string;
  booking?: BookingSubmissionResult;
}

interface BookingConflictsApiResponse {
  crewConflictsByUserId?: Record<string, ConflictItem[]>;
  photographerConflicts?: ConflictItem[];
}

function IconCheck() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

function IconX() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <line x1="18" y1="6" x2="6" y2="18" />
      <line x1="6" y1="6" x2="18" y2="18" />
    </svg>
  );
}

function IconEdit() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
      <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
    </svg>
  );
}

function IconPause() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="6" y="4" width="4" height="16" />
      <rect x="14" y="4" width="4" height="16" />
    </svg>
  );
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

  const [companyNameInput, setCompanyNameInput] = useState("");
  const [membersList, setMembersList] = useState<MemberRecord[]>([]);
  const [statusInput, setStatusInput] = useState<BookingStatus>("Pending");
  const [adminNotesInput, setAdminNotesInput] = useState("");
  const [selectedStaffIds, setSelectedStaffIds] = useState<string[]>([]);
  const [staffMasterUrl, setStaffMasterUrl] = useState("");
  const [frameioUrl, setFrameioUrl] = useState("");
  const [sharepointUrl, setSharepointUrl] = useState("");
  const [deliverablesInput, setDeliverablesInput] = useState("");
  const [meetingTranscriptUrl, setMeetingTranscriptUrl] = useState("");
  const [meetingNotes, setMeetingNotes] = useState("");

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
  const [amendDeliverables, setAmendDeliverables] = useState("");
  const [amendPhotographerRequired, setAmendPhotographerRequired] = useState(false);

  const [adminEditDate, setAdminEditDate] = useState("");
  const [adminEditEndDate, setAdminEditEndDate] = useState("");
  const [adminEditTimeRange, setAdminEditTimeRange] = useState("");
  const [adminEditLocationMode, setAdminEditLocationMode] = useState("Physical Location");
  const [adminEditLocationAddress, setAdminEditLocationAddress] = useState("");
  const [deletingBooking, setDeletingBooking] = useState(false);
  const [actionReason, setActionReason] = useState("");

  const syncFormState = (b: BookingSubmissionResult) => {
    setCompanyNameInput(b.companyName || "");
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
    setAmendDeliverables(b.deliverables || "");
    setAmendPhotographerRequired(Boolean(b.photographerRequired));
    setAdminEditDate(b.date || "");
    setAdminEditEndDate(b.endDate || b.date || "");
    setAdminEditTimeRange(b.timeRange || "");
    setAdminEditLocationMode(b.locationMode || "Physical Location");
    setAdminEditLocationAddress(b.locationAddress || "");
  };

  useEffect(() => {
    fetch("/api/members")
      .then(async (r) => (r.ok ? ((await r.json()) as { members?: MemberRecord[] }) : null))
      .then((d) => { if (Array.isArray(d?.members)) setMembersList(d.members); })
      .catch(() => {});
  }, []);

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
          const meData = (await meRes.json()) as AuthMeResponse;
          setUser(meData.user || null);
        }

        const data = (await bookingRes.json()) as BookingDetailApiResponse;
        if (!bookingRes.ok || !data.booking) {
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
        const data = (await res.json()) as BookingConflictsApiResponse;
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

      const data = (await res.json()) as BookingPatchApiResponse;
      setActionBusy(false);

      if (!res.ok || !data.booking) {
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
    const previewDate = formatDisplayDate(getFirstMondayOfNextMonthIsoDate(booking.date));
    const confirmText =
      action === "postpone"
        ? `Postpone ${booking.reference}? This will mark the booking as Postponed and move the date to the first Monday of the next month ${previewDate}.`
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

      const data = (await res.json()) as BookingPatchApiResponse;
      setActionBusy(false);

      if (!res.ok || !data.booking) {
        setError(data.error || `Failed to ${action} booking.`);
        return;
      }

      setBooking(data.booking);
      syncFormState(data.booking);
      setActionReason("");
      setSuccessMsg(
        action === "postpone"
          ? `Booking postponed and highlighted — rescheduled to the first Monday of next month (${formatDisplayDate(
              data.booking.date
            )}).`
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
              amendLocationMode === "Online Only" || amendLocationMode === "Riverside/Zencastr"
                ? ""
                : amendLocationAddress,
            photographerRequired: amendPhotographerRequired,
            bookingDetails: amendDetails,
            deliverables: amendDeliverables,
            notes: amendNotes,
          }),
        }
      );

      const data = (await res.json()) as BookingPatchApiResponse;
      setActionBusy(false);

      if (!res.ok || !data.booking) {
        setError(data.error || "Failed to submit booking amendment.");
        return;
      }

      setBooking(data.booking);
      syncFormState(data.booking);
      setShowAmendForm(false);
      setSuccessMsg("Amendments resubmitted — booking is now Pending review.");
    } catch {
      setActionBusy(false);
      setError("Network error while saving amendment.");
    }
  };

  const handleAdminDeleteBooking = async () => {
    if (!booking || user?.role !== "ADMIN" || deletingBooking) return;
    if (
      !window.confirm(
        `Permanently delete booking ${booking.reference}? This cannot be undone.`
      )
    ) {
      return;
    }

    setDeletingBooking(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/bookings/${encodeURIComponent(booking.reference)}`,
        { method: "DELETE" }
      );
      setDeletingBooking(false);
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as { error?: string } | null;
        setError(data?.error || "Failed to delete booking.");
        return;
      }
      window.location.assign("/admin");
    } catch {
      setDeletingBooking(false);
      setError("Network error while deleting booking.");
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
                  companyName: companyNameInput,
                  status: statusInput,
                  ...(user?.role === "ADMIN"
                    ? {
                        date: adminEditDate || booking.date,
                        endDate: adminEditEndDate || adminEditDate || booking.endDate || booking.date,
                        timeRange: adminEditTimeRange || booking.timeRange,
                        locationMode: adminEditLocationMode || booking.locationMode,
                        locationAddress:
                          adminEditLocationMode === "Riverside/Zencastr" ||
                          adminEditLocationMode === "Online Only"
                            ? ""
                            : adminEditLocationAddress,
                      }
                    : {}),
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

      const data = (await res.json()) as BookingPatchApiResponse;
      setSaving(false);

      if (!res.ok || !data.booking) {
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
      <div style={{ maxWidth: "960px", margin: "32px auto", padding: "0 16px" }}>
        <p style={{ fontSize: "14px", color: "var(--color-text-subtle)" }}>
          Loading booking record...
        </p>
      </div>
    );
  }

  if (error && !booking) {
    return (
      <div style={{ maxWidth: "960px", margin: "32px auto", padding: "0 16px" }}>
        <div role="alert" className="desk-banner desk-banner-danger" style={{ fontWeight: 600, marginBottom: "16px" }}>
          {error}
        </div>
        <a
          href="/"
          style={{
            display: "inline-block",
            padding: "8px 14px",
            borderRadius: "var(--radius-sm)",
            border: "1px solid var(--color-border-strong)",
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
  const isPastEvent = (() => {
    const rawDay = (booking.endDate || booking.date || "").split("T")[0].trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(rawDay)) return false;
    const [y, m, d] = rawDay.split("-").map(Number);
    let endHour = 23;
    let endMin = 59;
    if (booking.timeRange && booking.timeRange.includes("-")) {
      const right = booking.timeRange.split("-")[1]?.trim() || "";
      const tm = right.match(/^(\d{1,2}):(\d{2})$/);
      if (tm) {
        endHour = Math.min(23, Math.max(0, Number(tm[1])));
        endMin = Math.min(59, Math.max(0, Number(tm[2])));
      }
    }
    const endLocal = new Date(y, m - 1, d, endHour, endMin, 59, 999).getTime();
    return Date.now() > endLocal;
  })();
  const isEfwd = booking.brand === "E-FWD";
  const postponedPreviewDate = formatDisplayDate(
    getFirstMondayOfNextMonthIsoDate(booking.date)
  );

  return (
    <div style={{ maxWidth: "960px", margin: "24px auto", padding: "0 16px 48px" }}>
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "space-between",
          alignItems: "center",
          gap: "12px",
          paddingBottom: "14px",
          borderBottom: `3px solid ${isEfwd ? "var(--color-efwd)" : "var(--color-primary)"}`,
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
          <span
            style={{
              padding: "3px 8px",
              borderRadius: "var(--radius-sm)",
              fontFamily: "var(--font-display)",
              fontSize: "13px",
              fontWeight: 700,
              letterSpacing: "0.06em",
              textTransform: "uppercase",
              backgroundColor: isEfwd
                ? "var(--color-efwd-bg)"
                : "var(--color-primary-light)",
              border: `1px solid ${
                isEfwd ? "var(--color-efwd-border)" : "var(--color-primary-border)"
              }`,
              color: isEfwd ? "var(--color-efwd)" : "var(--color-primary)",
            }}
          >
            {booking.brand}
          </span>

          <h1
            style={{
              fontFamily: "var(--font-display)",
              fontSize: "30px",
              fontWeight: 800,
              letterSpacing: "0.02em",
              margin: 0,
              lineHeight: 1,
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
            <span>{statusMeta.label}</span>
          </span>

      {booking.status === "Postponed" && (
        <div
          role="status"
          style={{
            padding: "12px 16px",
            borderRadius: "6px",
            backgroundColor: "#ede9fe",
            border: "2px solid #7c3aed",
            boxShadow: "0 0 0 3px rgba(124, 58, 237, 0.16)",
            color: "#4c1d95",
            fontSize: "13px",
            fontWeight: 800,
            width: "100%",
          }}
        >
          POSTPONED — Rescheduled to the first Monday of next month ({formatDisplayDate(booking.date)}).
        </div>
      )}

          {isStaffOrAdmin && !isPastEvent && (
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
                    fontWeight: 700,
                    color: "var(--color-text-subtle)",
                    backgroundColor: "var(--color-bg-card)",
                    border: "1px solid var(--color-border)",
                    borderRadius: "var(--radius-sm)",
                    padding: "3px 8px",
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
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "5px",
                    padding: "5px 12px",
                    borderRadius: "var(--radius-sm)",
                    border: "1px solid var(--status-approved-border)",
                    backgroundColor: "var(--status-approved-bg)",
                    color: "var(--status-approved-text)",
                    fontSize: "12px",
                    fontWeight: 700,
                    cursor: actionBusy ? "not-allowed" : "pointer",
                  }}
                >
                  <IconCheck />
                  <span>Approve</span>
                </button>
              )}

              {booking.status !== "Rejected" && (
                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={() =>
                    booking.status === "Approved"
                      ? void handleRequesterAction("cancel")
                      : void handleQuickDecision("Rejected")
                  }
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "5px",
                    padding: "5px 12px",
                    borderRadius: "var(--radius-sm)",
                    border: "1px solid var(--status-rejected-border)",
                    backgroundColor: "var(--status-rejected-bg)",
                    color: "var(--status-rejected-text)",
                    fontSize: "12px",
                    fontWeight: 700,
                    cursor: actionBusy ? "not-allowed" : "pointer",
                  }}
                >
                  <IconX />
                  <span>{booking.status === "Approved" ? "Cancel" : "Reject"}</span>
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
              borderRadius: "var(--radius-sm)",
              border: "1px solid var(--color-border-strong)",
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
              borderRadius: "var(--radius-sm)",
              border: "1px solid var(--color-border-strong)",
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
        <div role="alert" className="desk-banner desk-banner-danger" style={{ fontWeight: 600, marginBottom: "14px" }}>
          {error}
        </div>
      )}

      {successMsg && (
        <div role="status" className="desk-banner desk-banner-success" style={{ fontWeight: 600, marginBottom: "14px" }}>
          {successMsg}
        </div>
      )}

      <div
        style={{
          backgroundColor: "var(--color-bg-card)",
          border: "1px solid var(--color-border)",
          borderRadius: "var(--radius-md)",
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
            <div style={{ color: "var(--color-text-subtle)", fontSize: "11px", textTransform: "uppercase", fontWeight: 600 }}>
              Company
            </div>
            <div style={{ fontWeight: 700, marginTop: "2px" }}>
              {booking.companyName ? (() => {
                const matchedMember = membersList.find(
                  (m: MemberRecord) =>
                    m.companyName.trim().toLowerCase() ===
                    booking.companyName!.trim().toLowerCase()
                );
                const targetSlug =
                  matchedMember?.slug ||
                  buildMemberSlugFromCompany(booking.companyName!);
                return targetSlug ? (
                  <a
                    href={`/members/${encodeURIComponent(targetSlug)}`}
                    style={{
                      color: "var(--color-primary)",
                      textDecoration: "underline",
                    }}
                  >
                    {booking.companyName}
                  </a>
                ) : (
                  booking.companyName
                );
              })() : (
                "—"
              )}
            </div>
          </div>

          <div>
            <div style={{ color: "var(--color-text-subtle)", fontSize: "11px", textTransform: "uppercase", fontWeight: 600 }}>
              Brand &amp; Classification
            </div>
            <div style={{ fontWeight: 700, marginTop: "2px" }}>
              {booking.brand} ({booking.classification})
              {booking.efwdFormat ? ` — ${booking.efwdFormat}` : ""}
            </div>
          </div>

          <div>
            <div style={{ color: "var(--color-text-subtle)", fontSize: "11px", textTransform: "uppercase", fontWeight: 600 }}>
              Booking Type
            </div>
            <div style={{ fontWeight: 700, marginTop: "2px" }}>
              {booking.bookingType}
            </div>
          </div>

          <div>
            <div style={{ color: "var(--color-text-subtle)", fontSize: "11px", textTransform: "uppercase", fontWeight: 600 }}>
              Schedule
            </div>
            <div className="tabular-nums" style={{ fontWeight: 700, marginTop: "2px" }}>
              {formatDisplayDate(booking.date)}
              {isMultiDay ? ` -> ${formatDisplayDate(booking.endDate)}` : ""} (
              {booking.timeRange})
            </div>
          </div>

          <div>
            <div style={{ color: "var(--color-text-subtle)", fontSize: "11px", textTransform: "uppercase", fontWeight: 600 }}>
              Location
            </div>
            <div style={{ fontWeight: 700, marginTop: "2px" }}>
              {booking.locationMode === "Online Only"
                ? "Online Only"
                : booking.locationAddress || "Physical Location"}
            </div>
          </div>

          <div>
            <div style={{ color: "var(--color-text-subtle)", fontSize: "11px", textTransform: "uppercase", fontWeight: 600 }}>
              Requester
            </div>
            <div style={{ fontWeight: 700, marginTop: "2px" }}>
              {booking.requesterName} ({booking.requesterEmail})
            </div>
          </div>

          <div>
            <div style={{ color: "var(--color-text-subtle)", fontSize: "11px", textTransform: "uppercase", fontWeight: 600 }}>
              Photographer Required
            </div>
            <div style={{ fontWeight: 700, marginTop: "2px" }}>
              {booking.photographerRequired ? "Yes (Eve Conroy)" : "No"}
            </div>
          </div>
        </div>

        {photographerConflicts.length > 0 && (
          <div role="alert" className="desk-banner desk-banner-warning" style={{ fontWeight: 600, marginBottom: "12px" }}>
            Photographer Overlap Warning: Eve Conroy is also requested on{" "}
            {photographerConflicts
              .map(
                (c) =>
                  `${c.reference} [${c.status}] (${formatDisplayDate(c.date)}, ${c.timeRange})`
              )
              .join("; ")}
            .
          </div>
        )}

        <div
          style={{
            padding: "14px",
            borderRadius: "var(--radius-sm)",
            backgroundColor: "var(--color-bg-canvas)",
            border: "1px solid var(--color-border)",
            fontSize: "14px",
            marginBottom: booking.notes ? "12px" : 0,
          }}
        >
          <div
            style={{
              fontSize: "11px",
              fontWeight: 700,
              textTransform: "uppercase",
              color: "var(--color-text-subtle)",
              marginBottom: "4px",
            }}
          >
            Booking Brief &amp; Details
          </div>
          <div style={{ whiteSpace: "pre-wrap", lineHeight: 1.55 }}>
            {booking.bookingDetails}
          </div>
        </div>

        {booking.notes && (
          <div
            style={{
              padding: "10px 14px",
              borderRadius: "var(--radius-sm)",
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

      {!isStaffOrAdmin && (
        <div
          style={{
            backgroundColor: "var(--color-bg-card)",
            border: "1px solid var(--color-border)",
            borderRadius: "var(--radius-md)",
            padding: "16px 20px",
            marginBottom: "16px",
            boxShadow: "var(--shadow-card)",
          }}
        >
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              justifyContent: "space-between",
              alignItems: "center",
              gap: "12px",
            }}
          >
            <div>
              <h2 style={{ fontSize: "17px", fontWeight: 700, margin: 0 }}>
                Booking Amendments
              </h2>
              <p style={{ fontSize: "12px", color: "var(--color-text-subtle)", margin: "2px 0 0" }}>
                Update dates, times, location, photographer, brief, or notes and resubmit to return the booking to Pending.
              </p>
            </div>

            <button
              type="button"
              disabled={actionBusy}
              onClick={() => {
                setShowAmendForm((prev) => !prev);
              }}
              style={{
                padding: "8px 14px",
                borderRadius: "var(--radius-sm)",
                border: "1px solid var(--color-primary)",
                backgroundColor: showAmendForm ? "var(--color-primary)" : "var(--color-primary-light)",
                color: showAmendForm ? "#ffffff" : "var(--color-primary)",
                fontSize: "13px",
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              {showAmendForm ? "Close Amendments Form" : "Request Amendments"}
            </button>
          </div>

          {showAmendForm && (
            <form
              onSubmit={handleAmendSubmit}
              style={{
                marginTop: "14px",
                paddingTop: "14px",
                borderTop: "1px solid var(--color-border)",
                display: "flex",
                flexDirection: "column",
                gap: "12px",
              }}
            >
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "10px" }}>
                <div>
                  <label htmlFor="amend-date" style={{ display: "block", fontSize: "12px", fontWeight: 600, marginBottom: "4px" }}>
                    Start Date
                  </label>
                  <input
                    id="amend-date"
                    type="date"
                    required
                    value={amendDate}
                    onChange={(e) => setAmendDate(e.target.value)}
                    style={{ width: "100%", padding: "7px 10px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-border-strong)", fontSize: "13px" }}
                  />
                </div>
                <div>
                  <label htmlFor="amend-end-date" style={{ display: "block", fontSize: "12px", fontWeight: 600, marginBottom: "4px" }}>
                    End Date
                  </label>
                  <input
                    id="amend-end-date"
                    type="date"
                    value={amendEndDate}
                    onChange={(e) => setAmendEndDate(e.target.value)}
                    style={{ width: "100%", padding: "7px 10px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-border-strong)", fontSize: "13px" }}
                  />
                </div>
                <div>
                  <label htmlFor="amend-time-range" style={{ display: "block", fontSize: "12px", fontWeight: 600, marginBottom: "4px" }}>
                    Time Range
                  </label>
                  <input
                    id="amend-time-range"
                    type="text"
                    required
                    value={amendTimeRange}
                    onChange={(e) => setAmendTimeRange(e.target.value)}
                    placeholder="09:00 - 17:00"
                    style={{ width: "100%", padding: "7px 10px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-border-strong)", fontSize: "13px" }}
                  />
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "10px" }}>
                <div>
                  <label htmlFor="amend-location-mode" style={{ display: "block", fontSize: "12px", fontWeight: 600, marginBottom: "4px" }}>
                    Location Mode
                  </label>
                  <select
                    id="amend-location-mode"
                    value={amendLocationMode}
                    onChange={(e) => setAmendLocationMode(e.target.value)}
                    style={{ width: "100%", padding: "7px 10px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-border-strong)", fontSize: "13px" }}
                  >
                    <option value="Physical Location">Physical Location</option>
                    <option value="Aberdeen Studio">Aberdeen Studio</option>
                    <option value="Dundee Studio">Dundee Studio</option>
                    <option value="Fleet Street">Fleet Street</option>
                    <option value="Riverside/Zencastr">Riverside/Zencastr</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="amend-location-address" style={{ display: "block", fontSize: "12px", fontWeight: 600, marginBottom: "4px" }}>
                    Location / Address
                  </label>
                  <input
                    id="amend-location-address"
                    type="text"
                    value={amendLocationAddress}
                    onChange={(e) => setAmendLocationAddress(e.target.value)}
                    placeholder="Venue or address..."
                    style={{ width: "100%", padding: "7px 10px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-border-strong)", fontSize: "13px" }}
                  />
                </div>
              </div>

              <label style={{ display: "inline-flex", alignItems: "center", gap: "8px", fontSize: "13px", fontWeight: 600 }}>
                <input
                  type="checkbox"
                  checked={amendPhotographerRequired}
                  onChange={(e) => setAmendPhotographerRequired(e.target.checked)}
                />
                Photographer Required (Eve Conroy)
              </label>

              <div>
                <label htmlFor="amend-details" style={{ display: "block", fontSize: "12px", fontWeight: 600, marginBottom: "4px" }}>
                  Booking Brief &amp; Details
                </label>
                <textarea
                  id="amend-details"
                  rows={3}
                  required
                  value={amendDetails}
                  onChange={(e) => setAmendDetails(e.target.value)}
                  style={{ width: "100%", padding: "8px 10px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-border-strong)", fontSize: "13px" }}
                />
              </div>

              <div>
                <label htmlFor="amend-deliverables" style={{ display: "block", fontSize: "12px", fontWeight: 600, marginBottom: "4px" }}>
                  Deliverables
                </label>
                <input
                  id="amend-deliverables"
                  type="text"
                  value={amendDeliverables}
                  onChange={(e) => setAmendDeliverables(e.target.value)}
                  style={{ width: "100%", padding: "7px 10px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-border-strong)", fontSize: "13px" }}
                />
              </div>

              <div>
                <label htmlFor="amend-notes" style={{ display: "block", fontSize: "12px", fontWeight: 600, marginBottom: "4px" }}>
                  Notes / Amendment Context
                </label>
                <input
                  id="amend-notes"
                  type="text"
                  value={amendNotes}
                  onChange={(e) => setAmendNotes(e.target.value)}
                  style={{ width: "100%", padding: "7px 10px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-border-strong)", fontSize: "13px" }}
                />
              </div>

              <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
                <button
                  type="submit"
                  disabled={actionBusy}
                  style={{
                    padding: "9px 18px",
                    borderRadius: "var(--radius-sm)",
                    border: "none",
                    backgroundColor: "var(--color-primary)",
                    color: "#ffffff",
                    fontSize: "13px",
                    fontWeight: 700,
                    cursor: actionBusy ? "not-allowed" : "pointer",
                  }}
                >
                  {actionBusy ? "Resubmitting..." : "Resubmit (Return to Pending)"}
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
          borderRadius: "var(--radius-md)",
          padding: "20px",
          boxShadow: "var(--shadow-card)",
          display: "flex",
          flexDirection: "column",
          gap: "16px",
        }}
      >
        <h2 style={{ fontSize: "21px", fontWeight: 700, textTransform: "uppercase", margin: 0 }}>
          Booking Details, Schedule, Crew, Assets &amp; Review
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
              <label htmlFor="booking-company-name" style={{ display: "block", fontSize: "13px", fontWeight: 600, marginBottom: "4px" }}>
                Company
              </label>
              <select
                id="booking-company-name"
                value={companyNameInput}
                onChange={(e) => setCompanyNameInput(e.target.value)}
                style={{ width: "100%", padding: "8px 10px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-border-strong)", fontSize: "14px" }}
              >
                <option value="">Select a listed company...</option>
                {membersList.map((m: MemberRecord) => (
                  <option key={m.id} value={m.companyName}>
                    {m.companyName}
                  </option>
                ))}
              </select>
            </div>

              <div>
                <label htmlFor="booking-status" style={{ display: "block", fontSize: "13px", fontWeight: 600, marginBottom: "4px" }}>
                  Booking Status
                </label>
                <select
                  id="booking-status"
                  value={statusInput}
                  onChange={(e) => setStatusInput(e.target.value as BookingStatus)}
                  style={{ width: "100%", padding: "8px 10px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-border-strong)", fontSize: "14px" }}
                >
                  <option value="Pending">Pending</option>
                  <option value="Approved">Approved</option>
                  <option value="Amended">Amended (Request Changes)</option>
                  <option value="Postponed">Postponed (1st Monday Next Month)</option>
                  <option value="Rejected">Rejected / Cancelled</option>
                </select>
              </div>

              <div>
                <label htmlFor="admin-notes" style={{ display: "block", fontSize: "13px", fontWeight: 600, marginBottom: "4px" }}>
                  Production Team Notes (sent on status change)
                </label>
                <input
                  id="admin-notes"
                  type="text"
                  value={adminNotesInput}
                  onChange={(e) => setAdminNotesInput(e.target.value)}
                  placeholder="Optional notes for requester / crew..."
                  style={{ width: "100%", padding: "8px 10px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-border-strong)", fontSize: "14px" }}
                />
              </div>
            </div>

            {user?.role === "ADMIN" && (
              <div
                style={{
                  padding: "12px 14px",
                  borderRadius: "var(--radius-sm)",
                  backgroundColor: "var(--color-bg-canvas)",
                  border: "1px solid var(--color-border)",
                  display: "flex",
                  flexDirection: "column",
                  gap: "12px",
                }}
              >
                <div style={{ fontSize: "13px", fontWeight: 700 }}>
                  Admin Schedule &amp; Location Controls
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "10px" }}>
                  <div>
                    <label htmlFor="admin-edit-date" style={{ display: "block", fontSize: "12px", fontWeight: 600, marginBottom: "4px" }}>
                      Start Date
                    </label>
                    <input
                      id="admin-edit-date"
                      type="date"
                      value={adminEditDate}
                      onChange={(e) => setAdminEditDate(e.target.value)}
                      style={{ width: "100%", padding: "7px 10px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-border-strong)", fontSize: "13px", backgroundColor: "#ffffff" }}
                    />
                  </div>
                  <div>
                    <label htmlFor="admin-edit-end-date" style={{ display: "block", fontSize: "12px", fontWeight: 600, marginBottom: "4px" }}>
                      End Date
                    </label>
                    <input
                      id="admin-edit-end-date"
                      type="date"
                      value={adminEditEndDate}
                      onChange={(e) => setAdminEditEndDate(e.target.value)}
                      style={{ width: "100%", padding: "7px 10px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-border-strong)", fontSize: "13px", backgroundColor: "#ffffff" }}
                    />
                  </div>
                  <div>
                    <label htmlFor="admin-edit-time-range" style={{ display: "block", fontSize: "12px", fontWeight: 600, marginBottom: "4px" }}>
                      Time Range
                    </label>
                    <input
                      id="admin-edit-time-range"
                      type="text"
                      value={adminEditTimeRange}
                      onChange={(e) => setAdminEditTimeRange(e.target.value)}
                      placeholder="09:00 - 17:00"
                      style={{ width: "100%", padding: "7px 10px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-border-strong)", fontSize: "13px", backgroundColor: "#ffffff" }}
                    />
                  </div>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "10px" }}>
                  <div>
                    <label htmlFor="admin-edit-location-mode" style={{ display: "block", fontSize: "12px", fontWeight: 600, marginBottom: "4px" }}>
                      Location Mode
                    </label>
                    <select
                      id="admin-edit-location-mode"
                      value={adminEditLocationMode}
                      onChange={(e) => setAdminEditLocationMode(e.target.value)}
                      style={{ width: "100%", padding: "7px 10px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-border-strong)", fontSize: "13px", backgroundColor: "#ffffff" }}
                    >
                      <option value="Physical Location">Physical Location</option>
                      <option value="Aberdeen Studio">Aberdeen Studio</option>
                      <option value="Dundee Studio">Dundee Studio</option>
                      <option value="Fleet Street">Fleet Street</option>
                      <option value="Riverside/Zencastr">Riverside/Zencastr</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="admin-edit-location-address" style={{ display: "block", fontSize: "12px", fontWeight: 600, marginBottom: "4px" }}>
                      Location Address / Venue
                    </label>
                    <input
                      id="admin-edit-location-address"
                      type="text"
                      value={adminEditLocationAddress}
                      onChange={(e) => setAdminEditLocationAddress(e.target.value)}
                      placeholder="Address or venue..."
                      style={{ width: "100%", padding: "7px 10px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-border-strong)", fontSize: "13px", backgroundColor: "#ffffff" }}
                    />
                  </div>
                </div>
              </div>
            )}

            {staffUsers.length > 0 && (
              <div>
                <div style={{ fontSize: "13px", fontWeight: 600, marginBottom: "6px" }}>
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
                          borderRadius: "var(--radius-sm)",
                          border: hasClash
                            ? "1px solid var(--status-pending-border)"
                            : "1px solid var(--color-border-strong)",
                          backgroundColor: hasClash
                            ? "var(--status-pending-bg)"
                            : "var(--color-bg-canvas)",
                          color: hasClash
                            ? "var(--status-pending-text)"
                            : "var(--color-text-main)",
                          fontSize: "13px",
                          cursor: "pointer",
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleStaffMember(member.id)}
                          style={{ accentColor: "var(--color-primary)" }}
                        />
                        <span>{member.name}</span>
                        {hasClash && (
                          <span
                            style={{
                              fontSize: "11px",
                              fontWeight: 700,
                              padding: "1px 6px",
                              borderRadius: "999px",
                              backgroundColor: "var(--status-pending-border)",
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
                  <div role="alert" className="desk-banner desk-banner-warning" style={{ marginTop: "10px" }}>
                    <strong>Crew Double-Booking Warning:</strong>
                    <ul style={{ margin: "4px 0 0 18px", padding: 0 }}>
                      {selectedCrewConflicts.map(({ memberName, conflict }, i) => (
                        <li key={`${memberName}-${conflict.reference}-${i}`}>
                          <strong>{memberName}</strong> is already assigned to{" "}
                          <strong>{conflict.reference}</strong> [{conflict.status}] (
                          {conflict.brand} · {conflict.bookingType}) on{" "}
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
                alignItems: "start",
              }}
            >
              <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", gap: "6px" }}>
                <label htmlFor="frameio-url" style={{ display: "block", fontSize: "13px", fontWeight: 600, lineHeight: 1.35, minHeight: "35px" }}>
                  Frame.io Review URL (sends alert email when added)
                </label>
                <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                  <input
                    id="frameio-url"
                    type="url"
                    placeholder="https://app.frame.io/..."
                    value={frameioUrl}
                    onChange={(e) => setFrameioUrl(e.target.value)}
                    style={{ flex: 1, minWidth: 0, height: "36px", padding: "8px 10px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-border-strong)", fontSize: "13px" }}
                  />
                  {frameioUrl.trim() && (
                    <a
                      href={
                        /^https?:\/\//i.test(frameioUrl.trim())
                          ? frameioUrl.trim()
                          : `https://${frameioUrl.trim()}`
                      }
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        height: "36px",
                        padding: "0 12px",
                        borderRadius: "var(--radius-sm)",
                        backgroundColor: "var(--color-primary)",
                        color: "#ffffff",
                        fontSize: "12px",
                        fontWeight: 700,
                        textDecoration: "none",
                        whiteSpace: "nowrap",
                      }}
                    >
                      View Frame Assets
                      <span className="sr-only"> (opens in new tab)</span>
                    </a>
                  )}
                </div>
              </div>

              <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", gap: "6px" }}>
                <label htmlFor="sharepoint-url" style={{ display: "block", fontSize: "13px", fontWeight: 600, lineHeight: 1.35, minHeight: "35px" }}>
                  SharePoint / Event Images URL (sends alert email when added)
                </label>
                <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                  <input
                    id="sharepoint-url"
                    type="url"
                    placeholder="https://..."
                    value={sharepointUrl}
                    onChange={(e) => setSharepointUrl(e.target.value)}
                    style={{ flex: 1, minWidth: 0, height: "36px", padding: "8px 10px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-border-strong)", fontSize: "13px" }}
                  />
                  {sharepointUrl.trim() && (
                    <a
                      href={
                        /^https?:\/\//i.test(sharepointUrl.trim())
                          ? sharepointUrl.trim()
                          : `https://${sharepointUrl.trim()}`
                      }
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        height: "36px",
                        padding: "0 12px",
                        borderRadius: "var(--radius-sm)",
                        backgroundColor: "var(--color-primary)",
                        color: "#ffffff",
                        fontSize: "12px",
                        fontWeight: 700,
                        textDecoration: "none",
                        whiteSpace: "nowrap",
                      }}
                    >
                      View Photos
                      <span className="sr-only"> (opens in new tab)</span>
                    </a>
                  )}
                </div>
              </div>

              <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", gap: "6px" }}>
                <label htmlFor="staff-master-url" style={{ display: "block", fontSize: "13px", fontWeight: 600, lineHeight: 1.35, minHeight: "35px" }}>
                  Staff Master / Trello URL
                </label>
                <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                  <input
                    id="staff-master-url"
                    type="url"
                    placeholder="https://..."
                    value={staffMasterUrl}
                    onChange={(e) => setStaffMasterUrl(e.target.value)}
                    style={{ flex: 1, minWidth: 0, height: "36px", padding: "8px 10px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-border-strong)", fontSize: "13px" }}
                  />
                  {staffMasterUrl.trim() && (
                    <a
                      href={
                        /^https?:\/\//i.test(staffMasterUrl.trim())
                          ? staffMasterUrl.trim()
                          : `https://${staffMasterUrl.trim()}`
                      }
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        height: "36px",
                        padding: "0 12px",
                        borderRadius: "var(--radius-sm)",
                        backgroundColor: "var(--color-primary)",
                        color: "#ffffff",
                        fontSize: "12px",
                        fontWeight: 700,
                        textDecoration: "none",
                        whiteSpace: "nowrap",
                      }}
                    >
                      View Trello
                      <span className="sr-only"> (opens in new tab)</span>
                    </a>
                  )}
                </div>
              </div>
            </div>
          </>
        )}

        <div>
          <label htmlFor="deliverables-input" style={{ display: "block", fontSize: "13px", fontWeight: 600, marginBottom: "4px" }}>
            Expected / Completed Deliverables
          </label>
          <textarea
            id="deliverables-input"
            rows={3}
            value={deliverablesInput}
            onChange={(e) => setDeliverablesInput(e.target.value)}
            placeholder="List video edits, social cutdowns, thumbnails, or master files..."
            style={{ width: "100%", padding: "8px 10px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-border-strong)", fontSize: "13px" }}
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
            <label htmlFor="meeting-transcript-url" style={{ display: "block", fontSize: "13px", fontWeight: 600, marginBottom: "4px" }}>
              Pre-Shoot / Review Meeting Transcript URL
            </label>
            <input
              id="meeting-transcript-url"
              type="url"
              placeholder="https://..."
              value={meetingTranscriptUrl}
              onChange={(e) => setMeetingTranscriptUrl(e.target.value)}
              style={{ width: "100%", padding: "8px 10px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-border-strong)", fontSize: "13px" }}
            />
          </div>

          <div>
            <label htmlFor="meeting-notes" style={{ display: "block", fontSize: "13px", fontWeight: 600, marginBottom: "4px" }}>
              Post-Production / Review Notes
            </label>
            <textarea
              id="meeting-notes"
              rows={3}
              placeholder="Review feedback, cut timestamps, or sign-off notes..."
              value={meetingNotes}
              onChange={(e) => setMeetingNotes(e.target.value)}
              style={{ width: "100%", padding: "8px 10px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-border-strong)", fontSize: "13px" }}
            />
          </div>
        </div>

        {canManageBooking && (
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              gap: "12px",
              paddingTop: "8px",
            }}
          >
            <button
              type="submit"
              disabled={saving}
              style={{
                padding: "10px 22px",
                borderRadius: "var(--radius-sm)",
                border: "none",
                backgroundColor: "var(--color-primary)",
                color: "#ffffff",
                fontSize: "14px",
                fontWeight: 700,
                cursor: saving ? "not-allowed" : "pointer",
              }}
            >
              {saving ? "Saving..." : "Save Booking Updates"}
            </button>

            {user?.role === "ADMIN" && booking.status !== "Rejected" && (
              <button
                type="button"
                disabled={actionBusy}
                onClick={() => void handleRequesterAction("cancel")}
                style={{
                  padding: "10px 18px",
                  borderRadius: "var(--radius-sm)",
                  border: "1px solid var(--status-rejected-border)",
                  backgroundColor: "var(--status-rejected-bg)",
                  color: "var(--status-rejected-text)",
                  fontSize: "13px",
                  fontWeight: 700,
                  cursor: actionBusy ? "not-allowed" : "pointer",
                }}
              >
                Cancel Booking
              </button>
            )}

            {user?.role === "ADMIN" && (
              <button
                type="button"
                disabled={deletingBooking}
                onClick={() => void handleAdminDeleteBooking()}
                style={{
                  padding: "10px 18px",
                  borderRadius: "var(--radius-sm)",
                  border: "1px solid #991b1b",
                  backgroundColor: "#991b1b",
                  color: "#ffffff",
                  fontSize: "13px",
                  fontWeight: 700,
                  cursor: deletingBooking ? "not-allowed" : "pointer",
                }}
              >
                {deletingBooking ? "Deleting..." : "Delete Booking"}
              </button>
            )}
          </div>
        )}
      </form>
    </div>
  );
}
