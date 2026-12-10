export interface CalendarInviteInput {
  reference: string;
  projectTitle: string;
  brand: string;
  projectType: string;
  date: string; // YYYY-MM-DD
  endDate?: string | null; // YYYY-MM-DD
  timeRange: string; // e.g. "09:00 - 17:00"
  location: string;
  isOnline?: boolean;
  photographerRequired?: boolean;
  bookingDetails: string;
  requesterName: string;
  requesterEmail: string;
  organizerEmail: string;
  attendeeEmails: string[];
  method?: "REQUEST" | "CANCEL";
  sequence?: number;
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");
}

function formatUtcTimestamp(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}T` +
    `${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`
  );
}

function parseTimeBounds(timeRange: string): { startHHMM: string; endHHMM: string } {
  const matches = timeRange.match(/(\d{1,2}):(\d{2})/g);
  if (matches && matches.length >= 2) {
    const [sH, sM] = matches[0].split(":");
    const [eH, eM] = matches[1].split(":");
    return {
      startHHMM: `${sH.padStart(2, "0")}${sM}00`,
      endHHMM: `${eH.padStart(2, "0")}${eM}00`,
    };
  }
  if (matches && matches.length === 1) {
    const [sH, sM] = matches[0].split(":");
    const endHour = Math.min(23, Number(sH) + 1);
    return {
      startHHMM: `${sH.padStart(2, "0")}${sM}00`,
      endHHMM: `${String(endHour).padStart(2, "0")}${sM}00`,
    };
  }
  return { startHHMM: "090000", endHHMM: "170000" };
}

function formatLocalDateTime(dateStr: string, hhmmss: string): string {
  const cleanDate = dateStr.replace(/-/g, "").slice(0, 8);
  return `${cleanDate}T${hhmmss}`;
}

export function buildBookingIcs(input: CalendarInviteInput): string {
  const method = input.method ?? "REQUEST";
  const sequence = input.sequence ?? (method === "CANCEL" ? 1 : 0);
  const effectiveEndDate =
    input.endDate && input.endDate.trim() ? input.endDate.trim() : input.date.trim();
  const { startHHMM, endHHMM } = parseTimeBounds(input.timeRange);

  const dtStamp = formatUtcTimestamp(new Date());
  const dtStart = formatLocalDateTime(input.date.trim(), startHHMM);
  const dtEnd = formatLocalDateTime(effectiveEndDate, endHHMM);

  const locationDisplay = input.isOnline
    ? `Online / Remote (${input.location || "Microsoft Teams"})`
    : input.location || "TBC";

  const descriptionLines = [
    `Reference: ${input.reference}`,
    `Brand: ${input.brand}`,
    `Project Type: ${input.projectType}`,
    `Requester: ${input.requesterName} (${input.requesterEmail})`,
    `Photographer Required: ${input.photographerRequired ? "Yes (Eve Conroy)" : "No"}`,
    "",
    "Production Brief:",
    input.bookingDetails,
  ];

  const uniqueAttendees = Array.from(
    new Set(
      input.attendeeEmails
        .map((e) => e.trim().toLowerCase())
        .filter((e) => e.includes("@"))
    )
  );

  const attendeeLines = uniqueAttendees.map(
    (email) => `ATTENDEE;CN=${escapeIcsText(email)};RSVP=TRUE:mailto:${email}`
  );

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//DC Thomson//Energy Video Production System//EN",
    "CALSCALE:GREGORIAN",
    `METHOD:${method}`,
    "BEGIN:VEVENT",
    `UID:${escapeIcsText(input.reference)}@evbooking.link`,
    `DTSTAMP:${dtStamp}`,
    `DTSTART;TZID=Europe/London:${dtStart}`,
    `DTEND;TZID=Europe/London:${dtEnd}`,
    `SUMMARY:${escapeIcsText(`[${input.brand}] ${input.projectTitle} (${input.reference})`)}`,
    `LOCATION:${escapeIcsText(locationDisplay)}`,
    `DESCRIPTION:${escapeIcsText(descriptionLines.join("\n"))}`,
    `ORGANIZER;CN="Energy Video Bookings":mailto:${input.organizerEmail}`,
    ...attendeeLines,
    `STATUS:${method === "CANCEL" ? "CANCELLED" : "CONFIRMED"}`,
    `SEQUENCE:${sequence}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ];

  return lines.join("\r\n");
}
