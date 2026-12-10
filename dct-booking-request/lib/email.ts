import { getRequestContext } from "@cloudflare/next-on-pages";
import { buildBookingIcs } from "@/lib/ics";
import { findPhotographerEmailByName, listAdminEmails } from "@/lib/db";

export interface EmailBookingPayload {
  reference: string;
  projectTitle: string;
  brand: string;
  projectType: string;
  date: string;
  endDate?: string | null;
  timeRange: string;
  location: string;
  isOnline?: boolean;
  photographerRequired: boolean;
  bookingDetails: string;
  requesterName: string;
  requesterEmail: string;
  decisionNotes?: string | null;
}

interface ResendAttachment {
  filename: string;
  content: string;
  content_type?: string;
}

interface SendEmailOptions {
  to: string[];
  replyTo?: string[];
  subject: string;
  html: string;
  text: string;
  attachments?: ResendAttachment[];
}

interface MailRuntimeConfig {
  apiKey: string | null;
  fromEmail: string;
  teamCalendarEmail: string | null;
  appBaseUrl: string;
  testOverrideEmail: string | null;
}

function getMailConfig(): MailRuntimeConfig {
  let env: Record<string, unknown> = {};
  try {
    env = getRequestContext().env as Record<string, unknown>;
  } catch {
    env = process.env as Record<string, unknown>;
  }

  const read = (key: string): string | null => {
    const val = env[key] ?? process.env[key];
    return typeof val === "string" && val.trim() ? val.trim() : null;
  };

  return {
    apiKey: read("RESEND_API_KEY"),
    fromEmail: read("RESEND_FROM_EMAIL") || "Energy Video Bookings <bookings@evbooking.link>",
    teamCalendarEmail: read("TEAM_CALENDAR_EMAIL"),
    appBaseUrl: (read("APP_BASE_URL") || "https://evbooking.link").replace(/\/+$/, ""),
    testOverrideEmail: read("EMAIL_TEST_OVERRIDE"),
  };
}

function extractBareEmail(fromHeader: string): string {
  const match = fromHeader.match(/<([^>]+)>/);
  return (match ? match[1] : fromHeader).trim();
}

function toBase64Utf8(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatDateSpan(date: string, endDate?: string | null): string {
  if (endDate && endDate.trim() && endDate.trim() !== date.trim()) {
    return `${date} to ${endDate}`;
  }
  return date;
}

async function sendResendEmail(options: SendEmailOptions): Promise<void> {
  const config = getMailConfig();
  if (!config.apiKey) {
    console.warn("[email] RESEND_API_KEY is not configured; skipping email:", options.subject);
    return;
  }

  const intendedTo = Array.from(
    new Set(options.to.map((e) => e.trim().toLowerCase()).filter((e) => e.includes("@")))
  );
  if (intendedTo.length === 0) return;

  const intendedReplyTo = Array.from(
    new Set((options.replyTo ?? []).map((e) => e.trim().toLowerCase()).filter((e) => e.includes("@")))
  );

  let finalTo = intendedTo;
  let finalReplyTo = intendedReplyTo;
  let finalSubject = options.subject;
  let finalHtml = options.html;
  let finalText = options.text;

  if (config.testOverrideEmail) {
    const testAddr = config.testOverrideEmail.toLowerCase();
    finalTo = [testAddr];
    finalReplyTo = intendedReplyTo.length > 0 ? [testAddr] : [];
    finalSubject = `[TEST] ${options.subject}`;

    const bannerHtml = `
      <div style="background:#fef3c7;border:1px solid #f59e0b;color:#78350f;padding:12px 14px;border-radius:6px;margin-bottom:16px;font-size:13px;">
        <strong>TEST MODE OVERRIDE ACTIVE</strong><br/>
        Routed exclusively to <code>${escapeHtml(testAddr)}</code>.<br/>
        <strong>Intended Live Recipients:</strong> ${escapeHtml(intendedTo.join(", "))}<br/>
        ${intendedReplyTo.length > 0 ? `<strong>Intended Reply-To:</strong> ${escapeHtml(intendedReplyTo.join(", "))}` : ""}
      </div>
    `;
    finalHtml = finalHtml.replace("<!--TEST_BANNER-->", bannerHtml);
    finalText =
      `[TEST MODE OVERRIDE: Intended To: ${intendedTo.join(", ")}]\n\n` + finalText;
  } else {
    finalHtml = finalHtml.replace("<!--TEST_BANNER-->", "");
  }

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: config.fromEmail,
      to: finalTo,
      ...(finalReplyTo.length > 0 ? { reply_to: finalReplyTo } : {}),
      subject: finalSubject,
      html: finalHtml,
      text: finalText,
      ...(options.attachments && options.attachments.length > 0
        ? { attachments: options.attachments }
        : {}),
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    console.error(`[email] Resend API error (${res.status}):`, errText);
  }
}

function renderEmailShell(params: {
  badgeText: string;
  badgeColor: string;
  heading: string;
  intro: string;
  booking: EmailBookingPayload;
  ctaLabel: string;
  ctaUrl: string;
  notesHeading?: string;
}): string {
  const { booking } = params;
  const dateDisplay = formatDateSpan(booking.date, booking.endDate);
  const locationDisplay = booking.isOnline
    ? `Online / Remote (${booking.location || "Microsoft Teams"})`
    : booking.location || "TBC";

  return `<!DOCTYPE html>
<html>
<body style="margin:0;padding:24px;background:#f4f5f7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#111827;">
  <div style="max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #e5e7eb;border-radius:8px;overflow:hidden;">
    <div style="background:#0f172a;color:#ffffff;padding:18px 24px;">
      <div style="font-size:12px;letter-spacing:0.06em;text-transform:uppercase;color:#94a3b8;font-weight:700;">
        Energy Video Production System
      </div>
      <div style="font-size:18px;font-weight:700;margin-top:4px;">
        ${escapeHtml(params.heading)}
      </div>
    </div>
    <div style="padding:24px;">
      <!--TEST_BANNER-->
      <div style="display:inline-block;background:${params.badgeColor};color:#ffffff;font-size:12px;font-weight:700;padding:4px 10px;border-radius:999px;margin-bottom:14px;">
        ${escapeHtml(params.badgeText)}
      </div>
      <p style="margin:0 0 18px;font-size:14px;line-height:1.55;color:#374151;">
        ${escapeHtml(params.intro)}
      </p>
      <table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:18px;">
        <tr>
          <td style="padding:8px 10px;border-bottom:1px solid #e5e7eb;font-weight:600;color:#4b5563;width:36%;">Reference</td>
          <td style="padding:8px 10px;border-bottom:1px solid #e5e7eb;font-weight:700;">${escapeHtml(booking.reference)}</td>
        </tr>
        <tr>
          <td style="padding:8px 10px;border-bottom:1px solid #e5e7eb;font-weight:600;color:#4b5563;">Project Title</td>
          <td style="padding:8px 10px;border-bottom:1px solid #e5e7eb;">${escapeHtml(booking.projectTitle)}</td>
        </tr>
        <tr>
          <td style="padding:8px 10px;border-bottom:1px solid #e5e7eb;font-weight:600;color:#4b5563;">Brand &amp; Type</td>
          <td style="padding:8px 10px;border-bottom:1px solid #e5e7eb;">${escapeHtml(booking.brand)} &bull; ${escapeHtml(booking.projectType)}</td>
        </tr>
        <tr>
          <td style="padding:8px 10px;border-bottom:1px solid #e5e7eb;font-weight:600;color:#4b5563;">Date &amp; Time</td>
          <td style="padding:8px 10px;border-bottom:1px solid #e5e7eb;">${escapeHtml(dateDisplay)} (${escapeHtml(booking.timeRange)})</td>
        </tr>
        <tr>
          <td style="padding:8px 10px;border-bottom:1px solid #e5e7eb;font-weight:600;color:#4b5563;">Location</td>
          <td style="padding:8px 10px;border-bottom:1px solid #e5e7eb;">${escapeHtml(locationDisplay)}</td>
        </tr>
        <tr>
          <td style="padding:8px 10px;border-bottom:1px solid #e5e7eb;font-weight:600;color:#4b5563;">Photographer</td>
          <td style="padding:8px 10px;border-bottom:1px solid #e5e7eb;">${booking.photographerRequired ? "Yes (Eve Conroy)" : "No"}</td>
        </tr>
        <tr>
          <td style="padding:8px 10px;border-bottom:1px solid #e5e7eb;font-weight:600;color:#4b5563;">Requester</td>
          <td style="padding:8px 10px;border-bottom:1px solid #e5e7eb;">${escapeHtml(booking.requesterName)} (${escapeHtml(booking.requesterEmail)})</td>
        </tr>
      </table>

      ${
        booking.decisionNotes
          ? `<div style="background:#f8fafc;border-left:4px solid #0284c7;padding:12px 14px;margin-bottom:18px;font-size:13px;">
              <strong>${escapeHtml(params.notesHeading || "Production Notes")}:</strong><br/>
              <span style="white-space:pre-wrap;color:#334155;">${escapeHtml(booking.decisionNotes)}</span>
            </div>`
          : ""
      }

      <div style="background:#f9fafb;border:1px solid #e5e7eb;border-radius:6px;padding:12px 14px;margin-bottom:20px;font-size:13px;">
        <div style="font-weight:600;color:#4b5563;margin-bottom:4px;">Booking Details / Brief</div>
        <div style="white-space:pre-wrap;color:#1f2937;">${escapeHtml(booking.bookingDetails)}</div>
      </div>

      <a href="${escapeHtml(params.ctaUrl)}" style="display:inline-block;background:#0284c7;color:#ffffff;text-decoration:none;font-size:13px;font-weight:600;padding:10px 18px;border-radius:6px;">
        ${escapeHtml(params.ctaLabel)}
      </a>
    </div>
  </div>
</body>
</html>`;
}

export async function sendBookingSubmittedEmail(booking: EmailBookingPayload): Promise<void> {
  const config = getMailConfig();
  const adminEmails = await listAdminEmails();
  const recipients = [...adminEmails];

  if (booking.photographerRequired) {
    const eveEmail = await findPhotographerEmailByName("Eve Conroy");
    if (eveEmail) recipients.push(eveEmail);
  }

  const bookingUrl = `${config.appBaseUrl}/bookings/${encodeURIComponent(booking.reference)}`;
  const queueUrl = `${config.appBaseUrl}/admin`;

  const html = renderEmailShell({
    badgeText: "New Booking Request",
    badgeColor: "#d97706",
    heading: `[${booking.brand}] ${booking.projectTitle}`,
    intro: `${booking.requesterName} submitted a new production booking request awaiting review.`,
    booking,
    ctaLabel: "Review in Booking Queue",
    ctaUrl: queueUrl,
  });

  const text = [
    `New Booking Request: ${booking.projectTitle} (${booking.reference})`,
    `Brand: ${booking.brand} | Type: ${booking.projectType}`,
    `Date: ${formatDateSpan(booking.date, booking.endDate)} (${booking.timeRange})`,
    `Location: ${booking.location}`,
    `Requester: ${booking.requesterName} <${booking.requesterEmail}>`,
    `Photographer Required: ${booking.photographerRequired ? "Yes" : "No"}`,
    `Details: ${booking.bookingDetails}`,
    `View Booking: ${bookingUrl}`,
  ].join("\n");

  await sendResendEmail({
    to: recipients,
    replyTo: [booking.requesterEmail],
    subject: `[New Booking] ${booking.brand}: ${booking.projectTitle} (${booking.reference})`,
    html,
    text,
  });
}

export async function sendBookingApprovedEmail(booking: EmailBookingPayload): Promise<void> {
  const config = getMailConfig();
  const adminEmails = await listAdminEmails();
  const recipients = [booking.requesterEmail, ...adminEmails];

  if (config.teamCalendarEmail) {
    recipients.push(config.teamCalendarEmail);
  }
  if (booking.photographerRequired) {
    const eveEmail = await findPhotographerEmailByName("Eve Conroy");
    if (eveEmail) recipients.push(eveEmail);
  }

  const bookingUrl = `${config.appBaseUrl}/bookings/${encodeURIComponent(booking.reference)}`;
  const organizerEmail = extractBareEmail(config.fromEmail);
  const effectiveAttendees = config.testOverrideEmail
    ? [config.testOverrideEmail]
    : recipients;

  const icsContent = buildBookingIcs({
    reference: booking.reference,
    projectTitle: booking.projectTitle,
    brand: booking.brand,
    projectType: booking.projectType,
    date: booking.date,
    endDate: booking.endDate,
    timeRange: booking.timeRange,
    location: booking.location,
    isOnline: booking.isOnline,
    photographerRequired: booking.photographerRequired,
    bookingDetails: booking.bookingDetails,
    requesterName: booking.requesterName,
    requesterEmail: booking.requesterEmail,
    organizerEmail,
    attendeeEmails: effectiveAttendees,
    method: "REQUEST",
    sequence: 0,
  });

  const html = renderEmailShell({
    badgeText: "Approved & Scheduled",
    badgeColor: "#15803d",
    heading: `[${booking.brand}] ${booking.projectTitle}`,
    intro:
      "Your video production booking has been approved. A calendar invite (.ics) is attached to add this shoot directly to your Outlook or Teams calendar.",
    booking,
    ctaLabel: "View Booking Details",
    ctaUrl: bookingUrl,
    notesHeading: "Approval Notes",
  });

  const text = [
    `Booking Approved: ${booking.projectTitle} (${booking.reference})`,
    `Brand: ${booking.brand} | Type: ${booking.projectType}`,
    `Date: ${formatDateSpan(booking.date, booking.endDate)} (${booking.timeRange})`,
    `Location: ${booking.location}`,
    booking.decisionNotes ? `Approval Notes: ${booking.decisionNotes}` : "",
    `View Booking: ${bookingUrl}`,
  ]
    .filter(Boolean)
    .join("\n");

  await sendResendEmail({
    to: recipients,
    replyTo: adminEmails,
    subject: `[Approved & Calendar Invite] ${booking.brand}: ${booking.projectTitle} (${booking.reference})`,
    html,
    text,
    attachments: [
      {
        filename: `${booking.reference}.ics`,
        content: toBase64Utf8(icsContent),
        content_type: "text/calendar; method=REQUEST; charset=UTF-8",
      },
    ],
  });
}

export async function sendBookingAmendmentsRequestedEmail(
  booking: EmailBookingPayload
): Promise<void> {
  const config = getMailConfig();
  const adminEmails = await listAdminEmails();
  const bookingUrl = `${config.appBaseUrl}/bookings/${encodeURIComponent(booking.reference)}`;

  const html = renderEmailShell({
    badgeText: "Amendments Requested",
    badgeColor: "#b45309",
    heading: `[${booking.brand}] ${booking.projectTitle}`,
    intro:
      "The production team has requested updates to your booking before it can be approved. Please review the notes below and update your request.",
    booking,
    ctaLabel: "Edit & Resubmit Booking",
    ctaUrl: bookingUrl,
    notesHeading: "Requested Amendments",
  });

  const text = [
    `Amendments Requested: ${booking.projectTitle} (${booking.reference})`,
    booking.decisionNotes ? `Requested Amendments: ${booking.decisionNotes}` : "",
    `Update Booking: ${bookingUrl}`,
  ]
    .filter(Boolean)
    .join("\n");

  await sendResendEmail({
    to: [booking.requesterEmail],
    replyTo: adminEmails,
    subject: `[Amendments Requested] ${booking.brand}: ${booking.projectTitle} (${booking.reference})`,
    html,
    text,
  });
}

export async function sendBookingCancelledEmail(
  booking: EmailBookingPayload,
  wasPreviouslyApproved: boolean
): Promise<void> {
  const config = getMailConfig();
  const adminEmails = await listAdminEmails();
  const recipients = [booking.requesterEmail];

  if (wasPreviouslyApproved) {
    recipients.push(...adminEmails);
    if (config.teamCalendarEmail) recipients.push(config.teamCalendarEmail);
    if (booking.photographerRequired) {
      const eveEmail = await findPhotographerEmailByName("Eve Conroy");
      if (eveEmail) recipients.push(eveEmail);
    }
  }

  const bookingUrl = `${config.appBaseUrl}/bookings/${encodeURIComponent(booking.reference)}`;
  const attachments: ResendAttachment[] = [];

  if (wasPreviouslyApproved) {
    const organizerEmail = extractBareEmail(config.fromEmail);
    const effectiveAttendees = config.testOverrideEmail
      ? [config.testOverrideEmail]
      : recipients;

    const cancelIcs = buildBookingIcs({
      reference: booking.reference,
      projectTitle: booking.projectTitle,
      brand: booking.brand,
      projectType: booking.projectType,
      date: booking.date,
      endDate: booking.endDate,
      timeRange: booking.timeRange,
      location: booking.location,
      isOnline: booking.isOnline,
      photographerRequired: booking.photographerRequired,
      bookingDetails: booking.bookingDetails,
      requesterName: booking.requesterName,
      requesterEmail: booking.requesterEmail,
      organizerEmail,
      attendeeEmails: effectiveAttendees,
      method: "CANCEL",
      sequence: 1,
    });

    attachments.push({
      filename: `${booking.reference}-cancel.ics`,
      content: toBase64Utf8(cancelIcs),
      content_type: "text/calendar; method=CANCEL; charset=UTF-8",
    });
  }

  const html = renderEmailShell({
    badgeText: "Booking Cancelled / Declined",
    badgeColor: "#b91c1c",
    heading: `[${booking.brand}] ${booking.projectTitle}`,
    intro: wasPreviouslyApproved
      ? "This previously approved shoot has been cancelled. A calendar cancellation (.ics) is attached to remove the hold from your calendar."
      : "Your video production booking request has been declined or cancelled. Please review the notes below.",
    booking,
    ctaLabel: "View Booking Record",
    ctaUrl: bookingUrl,
    notesHeading: "Cancellation / Decision Notes",
  });

  const text = [
    `Booking Cancelled / Declined: ${booking.projectTitle} (${booking.reference})`,
    booking.decisionNotes ? `Notes: ${booking.decisionNotes}` : "",
    `View Booking: ${bookingUrl}`,
  ]
    .filter(Boolean)
    .join("\n");

  await sendResendEmail({
    to: recipients,
    replyTo: adminEmails,
    subject: `[Cancelled] ${booking.brand}: ${booking.projectTitle} (${booking.reference})`,
    html,
    text,
    attachments,
  });
}
