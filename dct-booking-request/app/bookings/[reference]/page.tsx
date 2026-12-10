"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { BookingSubmissionResult, AssignedStaffMember, BookingStatus } from "@/types/booking";
import { SessionUser } from "@/lib/auth";

export const runtime = "edge";

function formatStatusLabel(status: BookingStatus): string {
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

export default function BookingDetailPage() {
  const params = useParams();
  const rawRef = typeof params?.reference === "string" ? decodeURIComponent(params.reference) : "";

  const [booking, setBooking] = useState<BookingSubmissionResult | null>(null);
  const [staffMembers, setStaffMembers] = useState<AssignedStaffMember[]>([]);
  const [currentUser, setCurrentUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  // SharePoint Staff Master & Post-Booking Deliverable Links state
  const [staffMasterInput, setStaffMasterInput] = useState("");
  const [frameioInput, setFrameioInput] = useState("");
  const [sharepointInput, setSharepointInput] = useState("");
  const [savingLinks, setSavingLinks] = useState(false);
  const [linkFeedback, setLinkFeedback] = useState<string | null>(null);

  // Deliverables & Meeting Notes / Transcripts state
  const [deliverablesInput, setDeliverablesInput] = useState("");
  const [transcriptUrlInput, setTranscriptUrlInput] = useState("");
  const [meetingNotesInput, setMeetingNotesInput] = useState("");
  const [savingScope, setSavingScope] = useState(false);
  const [scopeFeedback, setScopeFeedback] = useState<string | null>(null);

  // Admin / AV Staff controls
  const [adminNotes, setAdminNotes] = useState("");
  const [savingAction, setSavingAction] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!rawRef) return;
    setLoading(true);
    fetch(`/api/bookings/${encodeURIComponent(rawRef)}`, { cache: "no-store" })
      .then(async (res) => {
        if (res.status === 404) {
          setNotFound(true);
          return null;
        }
        return res.ok ? res.json() : null;
      })
      .then((data) => {
        if (data?.booking) {
          setBooking(data.booking);
          setStaffMasterInput(data.booking.staffMasterUrl || "");
          setFrameioInput(data.booking.frameioUrl || "");
          setSharepointInput(data.booking.sharepointUrl || "");
          setDeliverablesInput(data.booking.deliverables || "");
          setTranscriptUrlInput(data.booking.meetingTranscriptUrl || "");
          setMeetingNotesInput(data.booking.meetingNotes || "");
          setAdminNotes(data.booking.adminNotes || "");
          setStaffMembers(data.staffMembers || []);
          setCurrentUser(data.currentUser || null);
        }
      })
      .finally(() => setLoading(false));
  }, [rawRef]);

  const handleCopyUrl = () => {
    if (typeof window !== "undefined") {
      navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleSaveLinks = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!booking) return;
    setSavingLinks(true);
    setLinkFeedback(null);

    try {
      const res = await fetch(`/api/bookings/${encodeURIComponent(booking.reference)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "UPDATE_LINKS",
          staffMasterUrl: staffMasterInput,
          frameioUrl: frameioInput,
          sharepointUrl: sharepointInput,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setLinkFeedback(data.error || "Failed to save links.");
      } else {
        setBooking((prev) =>
          prev
            ? {
                ...prev,
                staffMasterUrl: data.staffMasterUrl,
                frameioUrl: data.frameioUrl,
                sharepointUrl: data.sharepointUrl,
              }
            : null
        );
        setLinkFeedback("Production & deliverable links saved.");
      }
    } finally {
      setSavingLinks(false);
    }
  };

  const handleSaveScopeAndMeeting = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!booking) return;
    setSavingScope(true);
    setScopeFeedback(null);

    try {
      const res = await fetch(`/api/bookings/${encodeURIComponent(booking.reference)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "UPDATE_DELIVERABLES_AND_MEETING",
          deliverables: deliverablesInput,
          meetingTranscriptUrl: transcriptUrlInput,
          meetingNotes: meetingNotesInput,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setScopeFeedback(data.error || "Failed to save deliverables & meeting notes.");
      } else {
        setBooking((prev) =>
          prev
            ? {
                ...prev,
                deliverables: data.deliverables || undefined,
                meetingTranscriptUrl: data.meetingTranscriptUrl || undefined,
                meetingNotes: data.meetingNotes || undefined,
              }
            : null
        );
        setScopeFeedback("Deliverables and meeting notes saved.");
      }
    } finally {
      setSavingScope(false);
    }
  };

  const handleToggleStaff = async (member: AssignedStaffMember) => {
    if (!booking) return;
    const current = booking.assignedStaff || [];
    const exists = current.some((s) => s.id === member.id);
    const updated = exists
      ? current.filter((s) => s.id !== member.id)
      : [...current, member];

    setSavingAction(true);
    try {
      const res = await fetch(`/api/bookings/${encodeURIComponent(booking.reference)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "ASSIGN_STAFF",
          assignedStaff: updated,
        }),
      });
      if (res.ok) {
        setBooking((prev) => (prev ? { ...prev, assignedStaff: updated } : null));
      }
    } finally {
      setSavingAction(false);
    }
  };

  const handleStatusChange = async (status: BookingStatus) => {
    if (!booking) return;
    setSavingAction(true);
    try {
      const res = await fetch(`/api/bookings/${encodeURIComponent(booking.reference)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, adminNotes }),
      });
      if (res.ok) {
        setBooking((prev) => (prev ? { ...prev, status, adminNotes } : null));
      }
    } finally {
      setSavingAction(false);
    }
  };

  if (loading) {
    return <div style={{ padding: "40px", textAlign: "center" }}>Loading booking record...</div>;
  }

  if (notFound || !booking) {
    return (
      <div
        style={{
          backgroundColor: "var(--color-bg-card)",
          border: "1px solid var(--color-border)",
          borderRadius: "8px",
          padding: "32px",
          textAlign: "center",
        }}
      >
        <h1 style={{ fontSize: "20px", marginBottom: "8px" }}>Booking Not Found</h1>
        <p style={{ color: "var(--color-text-subtle)", marginBottom: "16px" }}>
          No booking exists with reference <strong>{rawRef}</strong>.
        </p>
        <Link href="/" style={{ color: "var(--color-primary)", fontWeight: 600 }}>
          &larr; Return to Dashboard
        </Link>
      </div>
    );
  }

  const isMultiDay = booking.endDate && booking.endDate !== booking.date;
  const canReviewWorkflow = currentUser?.role === "ADMIN" || currentUser?.role === "AV_STAFF";

  const statusStyles: Record<BookingStatus, React.CSSProperties> = {
    Approved: {
      backgroundColor: "var(--status-approved-bg)",
      color: "var(--status-approved-text)",
      border: "1px solid var(--status-approved-border)",
    },
    Pending: {
      backgroundColor: "var(--status-pending-bg)",
      color: "var(--status-pending-text)",
      border: "1px dashed var(--status-pending-border)",
    },
    Amended: {
      backgroundColor: "var(--status-amended-bg)",
      color: "var(--status-amended-text)",
      border: "1px dotted var(--status-amended-border)",
    },
    Rejected: {
      backgroundColor: "var(--status-rejected-bg)",
      color: "var(--status-rejected-text)",
      border: "1px solid var(--status-rejected-border)",
    },
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
        <Link href="/" style={{ color: "var(--color-primary)", fontSize: "13px", fontWeight: 600, textDecoration: "none" }}>
          &larr; Back to Dashboard
        </Link>
        <div aria-live="polite">
          <button
            type="button"
            onClick={handleCopyUrl}
            style={{
              padding: "6px 12px",
              borderRadius: "4px",
              border: "1px solid var(--color-border)",
              backgroundColor: "var(--color-bg-card)",
              color: "var(--color-text-main)",
              fontSize: "12px",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            {copied ? "✓ Direct Link Copied!" : "Copy Direct Booking URL"}
          </button>
        </div>
      </div>

      {/* Main Booking Summary Card */}
      <section
        aria-labelledby="booking-ref-heading"
        style={{
          backgroundColor: "var(--color-bg-card)",
          border: "1px solid var(--color-border)",
          borderRadius: "8px",
          padding: "22px",
          boxShadow: "var(--shadow-card)",
          display: "flex",
          flexDirection: "column",
          gap: "16px",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px", borderBottom: "1px solid var(--color-border)", paddingBottom: "12px" }}>
          <div>
            <div style={{ fontSize: "11px", textTransform: "uppercase", color: "var(--color-text-subtle)", fontWeight: 600 }}>
              Unique Booking Reference
            </div>
            <h1 id="booking-ref-heading" style={{ fontFamily: "monospace", fontSize: "22px", color: "var(--color-primary)" }}>
              {booking.reference}
            </h1>
          </div>
          <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
            <span style={{ fontSize: "12px", fontWeight: 600, padding: "4px 10px", borderRadius: "4px", backgroundColor: "var(--color-primary-light)", color: "var(--color-primary)" }}>
              {booking.classification}
            </span>
            <span style={{ fontSize: "12px", fontWeight: 700, padding: "4px 10px", borderRadius: "4px", ...statusStyles[booking.status] }}>
              {formatStatusLabel(booking.status)}
            </span>
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "14px" }}>
          <div>
            <div style={{ fontSize: "11px", textTransform: "uppercase", color: "var(--color-text-subtle)", fontWeight: 600 }}>Brand</div>
            <div style={{ fontSize: "14px", fontWeight: 600 }}>{booking.brand}</div>
          </div>
          <div>
            <div style={{ fontSize: "11px", textTransform: "uppercase", color: "var(--color-text-subtle)", fontWeight: 600 }}>Booking Type</div>
            <div style={{ fontSize: "14px", fontWeight: 600 }}>{booking.bookingType}</div>
          </div>
          <div>
            <div style={{ fontSize: "11px", textTransform: "uppercase", color: "var(--color-text-subtle)", fontWeight: 600 }}>Schedule</div>
            <div style={{ fontSize: "14px", fontWeight: 600 }}>
              {isMultiDay ? `${booking.date} to ${booking.endDate}` : booking.date} ({booking.timeRange})
            </div>
          </div>
          <div>
            <div style={{ fontSize: "11px", textTransform: "uppercase", color: "var(--color-text-subtle)", fontWeight: 600 }}>Requester</div>
            <div style={{ fontSize: "14px", fontWeight: 600 }}>
              {booking.requesterName} ({booking.requesterEmail})
            </div>
          </div>
          <div>
            <div style={{ fontSize: "11px", textTransform: "uppercase", color: "var(--color-text-subtle)", fontWeight: 600 }}>Location</div>
            <div style={{ fontSize: "14px", fontWeight: 600 }}>
              {booking.locationMode === "Online Only" ? "Online Only" : booking.locationAddress || "Physical Location"}
            </div>
          </div>
          <div>
            <div style={{ fontSize: "11px", textTransform: "uppercase", color: "var(--color-text-subtle)", fontWeight: 600 }}>Photographer</div>
            <div style={{ fontSize: "14px", fontWeight: 600 }}>
              {booking.photographerRequired ? "Photographer Required" : "Not Required"}
            </div>
          </div>
        </div>

        <div>
          <div style={{ fontSize: "11px", textTransform: "uppercase", color: "var(--color-text-subtle)", fontWeight: 600, marginBottom: "4px" }}>
            Booking Details
          </div>
          <div style={{ backgroundColor: "var(--color-bg-canvas)", border: "1px solid var(--color-border)", borderRadius: "4px", padding: "12px", fontSize: "14px", whiteSpace: "pre-wrap" }}>
            {booking.bookingDetails}
          </div>
        </div>

        {booking.notes && (
          <div>
            <div style={{ fontSize: "11px", textTransform: "uppercase", color: "var(--color-text-subtle)", fontWeight: 600, marginBottom: "4px" }}>
              Requester Notes
            </div>
            <div style={{ backgroundColor: "var(--color-bg-canvas)", border: "1px solid var(--color-border)", borderRadius: "4px", padding: "12px", fontSize: "13px", whiteSpace: "pre-wrap" }}>
              {booking.notes}
            </div>
          </div>
        )}

        {booking.adminNotes && (
          <div style={{ backgroundColor: "var(--color-primary-light)", border: "1px solid var(--color-primary)", borderRadius: "4px", padding: "10px 12px", fontSize: "13px" }}>
            <strong>Production Team Note:</strong> {booking.adminNotes}
          </div>
        )}
      </section>

      {/* Deliverables & Meeting Notes / Transcripts */}
      <section
        aria-labelledby="scope-meeting-heading"
        style={{
          backgroundColor: "var(--color-bg-card)",
          border: "1px solid var(--color-border)",
          borderRadius: "8px",
          padding: "22px",
          boxShadow: "var(--shadow-card)",
          display: "flex",
          flexDirection: "column",
          gap: "14px",
        }}
      >
        <div>
          <h2 id="scope-meeting-heading" style={{ fontSize: "16px", fontWeight: 600 }}>
            Deliverables &amp; Meeting Notes / Transcripts
          </h2>
          <p style={{ fontSize: "13px", color: "var(--color-text-subtle)" }}>
            Track expected video/audio deliverables and link or paste planning meeting transcripts.
          </p>
        </div>

        {booking.meetingTranscriptUrl && (
          <div>
            <a
              href={booking.meetingTranscriptUrl}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                display: "inline-block",
                padding: "8px 14px",
                borderRadius: "4px",
                backgroundColor: "var(--color-primary-light)",
                border: "1px solid var(--color-primary)",
                color: "var(--color-primary)",
                fontSize: "13px",
                fontWeight: 600,
                textDecoration: "none",
              }}
            >
              Open Linked Meeting Transcript
              <span className="sr-only"> (opens in new tab)</span>
            </a>
          </div>
        )}

        <form onSubmit={handleSaveScopeAndMeeting} style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          <div>
            <label htmlFor="detail-deliverables" style={{ display: "block", fontSize: "12px", fontWeight: 600, marginBottom: "4px" }}>
              Expected Deliverables
            </label>
            <textarea
              id="detail-deliverables"
              rows={3}
              placeholder="List expected outputs, cutdowns, aspect ratios, or masters..."
              value={deliverablesInput}
              onChange={(e) => setDeliverablesInput(e.target.value)}
              style={{
                width: "100%",
                padding: "9px 12px",
                borderRadius: "4px",
                border: "1px solid var(--color-border)",
                backgroundColor: "var(--color-bg-canvas)",
                color: "var(--color-text-main)",
                fontFamily: "inherit",
              }}
            />
          </div>

          <div>
            <label htmlFor="detail-transcript-url" style={{ display: "block", fontSize: "12px", fontWeight: 600, marginBottom: "4px" }}>
              Meeting Transcript Link (SharePoint / Teams URL)
            </label>
            <input
              id="detail-transcript-url"
              type="url"
              placeholder="https://dcthomson.sharepoint.com/..."
              value={transcriptUrlInput}
              onChange={(e) => setTranscriptUrlInput(e.target.value)}
              style={{
                width: "100%",
                padding: "9px 12px",
                borderRadius: "4px",
                border: "1px solid var(--color-border)",
                backgroundColor: "var(--color-bg-canvas)",
                color: "var(--color-text-main)",
              }}
            />
          </div>

          <div>
            <label htmlFor="detail-meeting-notes" style={{ display: "block", fontSize: "12px", fontWeight: 600, marginBottom: "4px" }}>
              Pasted Meeting Notes / Transcript
            </label>
            <textarea
              id="detail-meeting-notes"
              rows={5}
              placeholder="Paste meeting notes or transcript text here..."
              value={meetingNotesInput}
              onChange={(e) => setMeetingNotesInput(e.target.value)}
              style={{
                width: "100%",
                padding: "9px 12px",
                borderRadius: "4px",
                border: "1px solid var(--color-border)",
                backgroundColor: "var(--color-bg-canvas)",
                color: "var(--color-text-main)",
                fontFamily: "inherit",
              }}
            />
          </div>

          {scopeFeedback && (
            <div role="status" aria-live="polite" style={{ fontSize: "13px", fontWeight: 600, color: "var(--color-primary)" }}>
              {scopeFeedback}
            </div>
          )}

          <div>
            <button
              type="submit"
              disabled={savingScope}
              style={{
                padding: "9px 16px",
                borderRadius: "4px",
                border: "none",
                backgroundColor: "var(--color-primary)",
                color: "#ffffff",
                fontSize: "13px",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              {savingScope ? "Saving..." : "Save Deliverables & Meeting Notes"}
            </button>
          </div>
        </form>
      </section>

      {/* Production Documents & Post-Booking Deliverable Links */}
      <section
        aria-labelledby="deliverables-heading"
        style={{
          backgroundColor: "var(--color-bg-card)",
          border: "1px solid var(--color-border)",
          borderRadius: "8px",
          padding: "22px",
          boxShadow: "var(--shadow-card)",
          display: "flex",
          flexDirection: "column",
          gap: "14px",
        }}
      >
        <div>
          <h2 id="deliverables-heading" style={{ fontSize: "16px", fontWeight: 600 }}>
            Production Documents &amp; Asset Folder Links
          </h2>
          <p style={{ fontSize: "13px", color: "var(--color-text-subtle)" }}>
            Manage the SharePoint Staff Master Excel sheet link, Frame.io video review links, and SharePoint stills folder links.
          </p>
        </div>

        {(booking.staffMasterUrl || booking.frameioUrl || booking.sharepointUrl) && (
          <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
            {booking.staffMasterUrl && (
              <a
                href={booking.staffMasterUrl}
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  padding: "8px 14px",
                  borderRadius: "4px",
                  backgroundColor: "var(--status-approved-bg)",
                  border: "1px solid var(--status-approved-border)",
                  color: "var(--status-approved-text)",
                  fontSize: "13px",
                  fontWeight: 700,
                  textDecoration: "none",
                }}
              >
                Open Staff Master Excel (SharePoint)
                <span className="sr-only"> (opens in new tab)</span>
              </a>
            )}
            {booking.frameioUrl && (
              <a
                href={booking.frameioUrl}
                target="_blank"
                rel="noopener noreferrer"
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
                Open Frame.io Video Assets
                <span className="sr-only"> (opens in new tab)</span>
              </a>
            )}
            {booking.sharepointUrl && (
              <a
                href={booking.sharepointUrl}
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  padding: "8px 14px",
                  borderRadius: "4px",
                  backgroundColor: "var(--color-primary-light)",
                  border: "1px solid var(--color-primary)",
                  color: "var(--color-primary)",
                  fontSize: "13px",
                  fontWeight: 600,
                  textDecoration: "none",
                }}
              >
                Open SharePoint Image Folder
                <span className="sr-only"> (opens in new tab)</span>
              </a>
            )}
          </div>
        )}

        <form onSubmit={handleSaveLinks} style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          <div>
            <label htmlFor="detail-staff-master-url" style={{ display: "block", fontSize: "12px", fontWeight: 600, marginBottom: "4px" }}>
              Staff Master Excel File (SharePoint Link)
            </label>
            <input
              id="detail-staff-master-url"
              type="url"
              placeholder="https://dcthomson.sharepoint.com/..."
              value={staffMasterInput}
              onChange={(e) => setStaffMasterInput(e.target.value)}
              style={{
                width: "100%",
                padding: "9px 12px",
                borderRadius: "4px",
                border: "1px solid var(--color-border)",
                backgroundColor: "var(--color-bg-canvas)",
                color: "var(--color-text-main)",
              }}
            />
          </div>

          <div>
            <label htmlFor="detail-frameio-url" style={{ display: "block", fontSize: "12px", fontWeight: 600, marginBottom: "4px" }}>
              Frame.io Link (Video Files)
            </label>
            <input
              id="detail-frameio-url"
              type="url"
              placeholder="https://app.frame.io/reviews/..."
              value={frameioInput}
              onChange={(e) => setFrameioInput(e.target.value)}
              style={{
                width: "100%",
                padding: "9px 12px",
                borderRadius: "4px",
                border: "1px solid var(--color-border)",
                backgroundColor: "var(--color-bg-canvas)",
                color: "var(--color-text-main)",
              }}
            />
          </div>

          <div>
            <label htmlFor="detail-sharepoint-url" style={{ display: "block", fontSize: "12px", fontWeight: 600, marginBottom: "4px" }}>
              SharePoint Link (Images / Stills)
            </label>
            <input
              id="detail-sharepoint-url"
              type="url"
              placeholder="https://dcthomson.sharepoint.com/..."
              value={sharepointInput}
              onChange={(e) => setSharepointInput(e.target.value)}
              style={{
                width: "100%",
                padding: "9px 12px",
                borderRadius: "4px",
                border: "1px solid var(--color-border)",
                backgroundColor: "var(--color-bg-canvas)",
                color: "var(--color-text-main)",
              }}
            />
          </div>

          {linkFeedback && (
            <div role="status" aria-live="polite" style={{ fontSize: "13px", fontWeight: 600, color: "var(--color-primary)" }}>
              {linkFeedback}
            </div>
          )}

          <div>
            <button
              type="submit"
              disabled={savingLinks}
              style={{
                padding: "9px 16px",
                borderRadius: "4px",
                border: "none",
                backgroundColor: "var(--color-primary)",
                color: "#ffffff",
                fontSize: "13px",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              {savingLinks ? "Saving Links..." : "Save Links"}
            </button>
          </div>
        </form>
      </section>

      {/* Crew Assignment & Status Controls for Tier 1 & Tier 2 */}
      {canReviewWorkflow && (
        <section
          aria-labelledby="crew-controls-heading"
          style={{
            backgroundColor: "var(--color-bg-card)",
            border: "1px solid var(--color-border)",
            borderRadius: "8px",
            padding: "22px",
            boxShadow: "var(--shadow-card)",
            display: "flex",
            flexDirection: "column",
            gap: "14px",
          }}
        >
          <h2 id="crew-controls-heading" style={{ fontSize: "16px", fontWeight: 600 }}>
            Production Crew &amp; Status Controls
          </h2>

          <div>
            <div style={{ fontSize: "12px", fontWeight: 600, marginBottom: "6px" }}>
              Assigned Staff
            </div>
            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
              {staffMembers.map((member) => {
                const isAssigned = (booking.assignedStaff || []).some((s) => s.id === member.id);
                return (
                  <label
                    key={member.id}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "6px",
                      padding: "6px 12px",
                      borderRadius: "4px",
                      border: "1px solid var(--color-border)",
                      backgroundColor: isAssigned ? "var(--color-primary-light)" : "var(--color-bg-canvas)",
                      color: isAssigned ? "var(--color-primary)" : "var(--color-text-main)",
                      fontSize: "13px",
                      fontWeight: 600,
                      cursor: "pointer",
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={isAssigned}
                      disabled={savingAction}
                      onChange={() => handleToggleStaff(member)}
                    />
                    {member.name}
                  </label>
                );
              })}
            </div>
          </div>

          <div>
            <label htmlFor="detail-admin-notes" style={{ display: "block", fontSize: "12px", fontWeight: 600, marginBottom: "4px" }}>
              Production Team Notes
            </label>
            <input
              id="detail-admin-notes"
              type="text"
              value={adminNotes}
              onChange={(e) => setAdminNotes(e.target.value)}
              placeholder="Optional notes or amendment instructions..."
              style={{
                width: "100%",
                padding: "9px 12px",
                borderRadius: "4px",
                border: "1px solid var(--color-border)",
                backgroundColor: "var(--color-bg-canvas)",
                color: "var(--color-text-main)",
              }}
            />
          </div>

          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
            <button
              type="button"
              disabled={savingAction}
              onClick={() => handleStatusChange("Approved")}
              style={{
                padding: "8px 14px",
                borderRadius: "4px",
                border: "1px solid var(--status-approved-border)",
                backgroundColor: "var(--status-approved-bg)",
                color: "var(--status-approved-text)",
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              ✓ Approve
            </button>
            <button
              type="button"
              disabled={savingAction}
              onClick={() => handleStatusChange("Amended")}
              style={{
                padding: "8px 14px",
                borderRadius: "4px",
                border: "1px solid var(--status-amended-border)",
                backgroundColor: "var(--status-amended-bg)",
                color: "var(--status-amended-text)",
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              ✎ Amend
            </button>
            <button
              type="button"
              disabled={savingAction}
              onClick={() => handleStatusChange("Rejected")}
              style={{
                padding: "8px 14px",
                borderRadius: "4px",
                border: "1px solid var(--status-rejected-border)",
                backgroundColor: "var(--status-rejected-bg)",
                color: "var(--status-rejected-text)",
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              ✕ Reject
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
