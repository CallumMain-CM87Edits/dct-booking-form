import { BookingSubmissionResult } from "@/types/booking";

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");
}

function formatUtcTimestamp(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  const hh = String(date.getUTCHours()).padStart(2, "0");
  const mm = String(date.getUTCMinutes()).padStart(2, "0");
  const ss = String(date.getUTCSeconds()).padStart(2, "0");
  return `${y}${m}${d}T${hh}${mm}${ss}Z`;
}

function formatLocalDateTime(isoDate: string, hhmm: string): string {
  const cleanDate = isoDate.replace(/-/g, "");
  const parts = hhmm.trim().split(":");
  const hh = (parts[0] || "09").padStart(2, "0");
  const mm = (parts[1] || "00").padStart(2, "0");
  return `${cleanDate}T${hh}${mm}00`;
}

export function buildBookingIcs(params: {
  booking: BookingSubmissionResult;
  method: "REQUEST" | "CANCEL";
  organizerEmail: string;
  attendees: string[];
  bookingUrl: string;
}): string {
  const { booking, method, organizerEmail, attendees, bookingUrl } = params;

  const [rawStart = "09:00", rawEnd = "17:00"] = booking.timeRange
    .split("-")
    .map((s) => s.trim());

  const startDate = booking.date;
  const endDate = booking.endDate || booking.date;

  const dtStart = formatLocalDateTime(startDate, rawStart);
  const dtEnd = formatLocalDateTime(endDate, rawEnd);
  const dtStamp = formatUtcTimestamp(new Date());
  const uid = `${booking.reference}@dcthomson-energy-video`;
  const sequence = method === "CANCEL" ? 2 : 1;
  const status = method === "CANCEL" ? "CANCELLED" : "CONFIRMED";

  const location =
    booking.locationMode === "Riverside/Zencastr" || booking.locationMode === "Online Only"
      ? "Riverside/Zencastr"
      : booking.locationAddress || "Physical Location";

  const crewNames =
    booking.assignedStaff && booking.assignedStaff.length > 0
      ? booking.assignedStaff.map((s) => s.name).join(", ")
      : "Unassigned";

  const descLines = [
    `Booking Reference: ${booking.reference}`,
    `Brand: ${booking.brand} (${booking.classification})`,
    `Type: ${booking.bookingType}`,
    `Requester: ${booking.requesterName} (${booking.requesterEmail})`,
    `Photographer Required: ${booking.photographerRequired ? "Yes" : "No"}`,
    `Assigned Crew: ${crewNames}`,
    `Portal Link: ${bookingUrl}`,
    "",
    `Details: ${booking.bookingDetails}`,
  ];

  if (booking.deliverables) {
    descLines.push("", `Deliverables: ${booking.deliverables}`);
  }
  if (booking.adminNotes) {
    descLines.push("", `Production Notes: ${booking.adminNotes}`);
  }

  const summaryPrefix = method === "CANCEL" ? "CANCELLED: " : "";
  const summary = `${summaryPrefix}[${booking.brand}] ${booking.bookingType} — ${booking.reference}`;

  const uniqueAttendees = Array.from(
    new Set(
      attendees
        .map((e) => e.trim().toLowerCase())
        .filter((e) => Boolean(e) && e.includes("@"))
    )
  );

  const attendeeLines = uniqueAttendees.map(
    (email) =>
      `ATTENDEE;CUTYPE=INDIVIDUAL;ROLE=REQ-PARTICIPANT;PARTSTAT=NEEDS-ACTION;RSVP=TRUE:mailto:${email}`
  );

  const lines = [
    "BEGIN:VCALENDAR",
    "PRODID:-//DC Thomson//Energy Video Production System//EN",
    "VERSION:2.0",
    "CALSCALE:GREGORIAN",
    `METHOD:${method}`,
    "BEGIN:VEVENT",
    `UID:${uid}`,
    `SEQUENCE:${sequence}`,
    `DTSTAMP:${dtStamp}`,
    `DTSTART;TZID=Europe/London:${dtStart}`,
    `DTEND;TZID=Europe/London:${dtEnd}`,
    `SUMMARY:${escapeIcsText(summary)}`,
    `LOCATION:${escapeIcsText(location)}`,
    `DESCRIPTION:${escapeIcsText(descLines.join("\n"))}`,
    `URL:${bookingUrl}`,
    `STATUS:${status}`,
    `ORGANIZER;CN=Energy Video Production:mailto:${organizerEmail}`,
    ...attendeeLines,
    "END:VEVENT",
    "END:VCALENDAR",
  ];

  return lines.join("\r\n");
}
