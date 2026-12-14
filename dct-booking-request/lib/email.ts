import { getRequestContext } from "@cloudflare/next-on-pages";
import { BookingSubmissionResult, BookingStatus } from "@/types/booking";
import { listAdminEmails, findPhotographerEmailByName } from "./db";
import { buildBookingIcs } from "./ics";

interface EmailEnv {
  RESEND_API_KEY?: string;
  RESEND_FROM_EMAIL?: string;
  TEAM_CALENDAR_EMAIL?: string;
  EMAIL_TEST_OVERRIDE?: string;
  APP_BASE_URL?: string;
}

function getEmailEnv(): EmailEnv {
  try {
    const ctx = getRequestContext();
    return (ctx.env as EmailEnv) || {};
  } catch {
    return {};
  }
}

function extractBareAddress(fromHeader: string): string {
  const match = fromHeader.match(/<([^>]+)>/);
  return (match ? match[1] : fromHeader).trim();
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function toBase64Utf8(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function dedupeEmails(list: (string | null | undefined)[]): string[] {
  return Array.from(
    new Set(
      list
        .map((e) => (e || "").trim().toLowerCase())
        .filter((e) => Boolean(e) && e.includes("@"))
    )
  );
}

function applyTestOverride(
  intendedRecipients: string[],
  env: EmailEnv
): { effectiveTo: string[]; testBanner: string | null } {
  const overrideRaw = env.EMAIL_TEST_OVERRIDE?.trim();
  if (!overrideRaw) {
    return { effectiveTo: intendedRecipients, testBanner: null };
  }

  const overrideList = dedupeEmails(overrideRaw.split(","));
  if (overrideList.length === 0) {
    return { effectiveTo: intendedRecipients, testBanner: null };
  }

  return {
    effectiveTo: overrideList,
    testBanner: `TEST MODE OVERRIDE — Intended live recipients: ${intendedRecipients.join(", ")}`,
  };
}

interface ResendAttachment {
  filename: string;
  content: string;
  content_type?: string;
}

async function sendResendEmail(params: {
  to: string[];
  replyTo?: string[];
  subject: string;
  html: string;
  text: string;
  attachments?: ResendAttachment[];
}): Promise<void> {
  const env = getEmailEnv();
  const apiKey = env.RESEND_API_KEY?.trim();
  const from =
    env.RESEND_FROM_EMAIL?.trim() ||
    "Energy Video Bookings <bookings@evbooking.link>";

  const intendedRecipients = dedupeEmails(params.to);
  if (!apiKey || intendedRecipients.length === 0) {
    return;
  }

  const { effectiveTo, testBanner } = applyTestOverride(intendedRecipients, env);
  const replyToRecipients = testBanner
    ? effectiveTo
    : dedupeEmails(params.replyTo || []);

  const finalSubject = testBanner ? `[TEST] ${params.subject}` : params.subject;

  const finalHtml = testBanner
    ? `<div style="max-width:600px;margin:0 auto 12px;padding:10px 14px;background:#fff8c5;border:1px solid #d4a72c;border-radius:6px;font-family:sans-serif;font-size:12px;color:#4d3800;"><strong>${escapeHtml(testBanner)}</strong></div>${params.html}`
    : params.html;

  const finalText = testBanner ? `${testBanner}\n\n${params.text}` : params.text;

  try {
    const payload: Record<string, unknown> = {
      from,
      to: effectiveTo,
      subject: finalSubject,
      html: finalHtml,
      text: finalText,
    };

    if (replyToRecipients.length > 0) {
      payload.reply_to = replyToRecipients;
    }

    if (params.attachments && params.attachments.length > 0) {
      payload.attachments = params.attachments;
    }

    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      const errBody = await res.text();
      console.error("Resend email delivery failed:", res.status, errBody);
    }
  } catch (err) {
    console.error("Resend network error:", err);
  }
}

function resolveBookingUrl(reference: string, fallbackOrigin?: string): string {
  const env = getEmailEnv();
  const rawBase = (
    env.APP_BASE_URL ||
    fallbackOrigin ||
    "https://evbooking.link"
  )
    .trim()
    .replace(/\/+$/, "");
  const normalizedBase = /^https?:\/\//i.test(rawBase)
    ? rawBase
    : `https://${rawBase}`;
  return `${normalizedBase}/bookings/${encodeURIComponent(reference)}`;
}

function buildBookingSummaryHtml(
  booking: BookingSubmissionResult,
  bookingUrl: string,
  bannerTitle: string,
  bannerSub: string
): string {
  const isMultiDay = booking.endDate && booking.endDate !== booking.date;
  const dateLabel = isMultiDay
    ? `${booking.date} to ${booking.endDate}`
    : booking.date;
  const locationLabel =
    booking.locationMode === "Riverside/Zencastr" || booking.locationMode === "Online Only"
      ? "Riverside/Zencastr"
      : booking.locationAddress || "Physical Location";
  const safeUrl = escapeHtml(bookingUrl);

  return `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #1b1f24; border: 1px solid #d0d7de; border-radius: 8px; overflow: hidden;">
      <div style="background-color: #005a9e; color: #ffffff; padding: 18px 24px;">
        <div style="font-size: 12px; text-transform: uppercase; letter-spacing: 0.04em; opacity: 0.9;">Energy Video Production System</div>
        <h1 style="margin: 4px 0 0; font-size: 20px; color: #ffffff;">${escapeHtml(bannerTitle)}</h1>
        <p style="margin: 6px 0 0; font-size: 13px; opacity: 0.95; color: #ffffff;">${escapeHtml(bannerSub)}</p>
      </div>
      <div style="padding: 20px 24px; background-color: #ffffff;">
        <table style="width: 100%; border-collapse: collapse; font-size: 14px; margin-bottom: 16px;">
          <tr>
            <td style="padding: 6px 0; color: #525c68; width: 150px;"><strong>Reference:</strong></td>
            <td style="padding: 6px 0; font-family: monospace; font-weight: 700;">${escapeHtml(booking.reference)}</td>
          </tr>
          <tr>
            <td style="padding: 6px 0; color: #525c68;"><strong>Brand &amp; Scope:</strong></td>
            <td style="padding: 6px 0;">${escapeHtml(booking.brand)} (${escapeHtml(booking.classification)})</td>
          </tr>
          <tr>
            <td style="padding: 6px 0; color: #525c68;"><strong>Booking Type:</strong></td>
            <td style="padding: 6px 0;">${escapeHtml(booking.bookingType)}</td>
          </tr>
          <tr>
            <td style="padding: 6px 0; color: #525c68;"><strong>Schedule:</strong></td>
            <td style="padding: 6px 0;">${escapeHtml(dateLabel)} (${escapeHtml(booking.timeRange)})</td>
          </tr>
          <tr>
            <td style="padding: 6px 0; color: #525c68;"><strong>Location:</strong></td>
            <td style="padding: 6px 0;">${escapeHtml(locationLabel)}</td>
          </tr>
          <tr>
            <td style="padding: 6px 0; color: #525c68;"><strong>Photographer:</strong></td>
            <td style="padding: 6px 0;">${booking.photographerRequired ? "Yes (Eve Conroy notified)" : "Not required"}</td>
          </tr>
          <tr>
            <td style="padding: 6px 0; color: #525c68;"><strong>Requester:</strong></td>
            <td style="padding: 6px 0;">${escapeHtml(booking.requesterName)} (${escapeHtml(booking.requesterEmail)})</td>
          </tr>
        </table>

        <div style="background-color: #f5f6f8; border: 1px solid #d0d7de; border-radius: 6px; padding: 12px; font-size: 13px; margin-bottom: 14px;">
          <div style="font-weight: 600; margin-bottom: 4px; color: #525c68;">Booking Details</div>
          <div style="white-space: pre-wrap;">${escapeHtml(booking.bookingDetails)}</div>
        </div>

        ${
          booking.deliverables
            ? `<div style="background-color: #f5f6f8; border: 1px solid #d0d7de; border-radius: 6px; padding: 12px; font-size: 13px; margin-bottom: 14px;">
                <div style="font-weight: 600; margin-bottom: 4px; color: #525c68;">Expected Deliverables</div>
                <div style="white-space: pre-wrap;">${escapeHtml(booking.deliverables)}</div>
              </div>`
            : ""
        }

        ${
          booking.adminNotes
            ? `<div style="background-color: #e6f2fb; border: 1px solid #005a9e; border-radius: 6px; padding: 12px; font-size: 13px; margin-bottom: 16px;">
                <strong>Production Team Note:</strong> ${escapeHtml(booking.adminNotes)}
              </div>`
            : ""
        }

        <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin: 0 0 14px 0;">
          <tr>
            <td align="center" bgcolor="#005a9e" style="border-radius: 4px; background-color: #005a9e;">
              <a href="${safeUrl}" target="_blank" rel="noopener noreferrer" style="display: inline-block; padding: 12px 22px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; font-size: 14px; font-weight: 600; color: #ffffff; text-decoration: none; border-radius: 4px; border: 1px solid #005a9e;">
                Open Booking Record &rarr;
              </a>
            </td>
          </tr>
        </table>

        <p style="margin: 0; font-size: 12px; color: #525c68; word-break: break-all;">
          Direct link: <a href="${safeUrl}" target="_blank" rel="noopener noreferrer" style="color: #005a9e; text-decoration: underline;">${safeUrl}</a>
        </p>
      </div>
    </div>
  `;
}

export async function notifyBookingSubmitted(
  booking: BookingSubmissionResult,
  origin?: string
): Promise<void> {
  const adminEmails = await listAdminEmails();
  const eveEmail = booking.photographerRequired
    ? await findPhotographerEmailByName("Eve Conroy")
    : null;

  const recipients = dedupeEmails([...adminEmails, eveEmail]);
  if (recipients.length === 0) return;

  const bookingUrl = resolveBookingUrl(booking.reference, origin);
  const subject = `[New Booking] ${booking.reference} — ${booking.brand} (${booking.date})`;

  const html = buildBookingSummaryHtml(
    booking,
    bookingUrl,
    `New Booking Request: ${booking.reference}`,
    `Submitted by ${booking.requesterName} for ${booking.brand}.`
  );

  const text = [
    `New Energy Video Booking Request: ${booking.reference}`,
    `Requester: ${booking.requesterName} (${booking.requesterEmail})`,
    `Brand: ${booking.brand} (${booking.classification})`,
    `Type: ${booking.bookingType}`,
    `Date: ${booking.date}${booking.endDate && booking.endDate !== booking.date ? ` to ${booking.endDate}` : ""} (${booking.timeRange})`,
    `Photographer Required: ${booking.photographerRequired ? "Yes" : "No"}`,
    `Details: ${booking.bookingDetails}`,
    `View Booking: ${bookingUrl}`,
  ].join("\n");

  await sendResendEmail({
    to: recipients,
    replyTo: adminEmails,
    subject,
    html,
    text,
  });
}

export async function notifyBookingStatusChanged(params: {
  booking: BookingSubmissionResult;
  previousStatus: BookingStatus;
  newStatus: BookingStatus;
  adminNotes?: string;
  origin?: string;
}): Promise<void> {
  const { booking, previousStatus, newStatus, adminNotes, origin } = params;
  const updatedBooking: BookingSubmissionResult = {
    ...booking,
    status: newStatus,
    adminNotes: adminNotes ?? booking.adminNotes,
  };

  const bookingUrl = resolveBookingUrl(booking.reference, origin);
  const env = getEmailEnv();
  const organizerEmail = extractBareAddress(
    env.RESEND_FROM_EMAIL?.trim() || "bookings@evbooking.link"
  );

  const adminEmails = await listAdminEmails();
  const submitterEmails = dedupeEmails([
    booking.requesterEmail,
    booking.createdByEmail,
  ]);

  if (newStatus === "Approved") {
    const eveEmail = booking.photographerRequired
      ? await findPhotographerEmailByName("Eve Conroy")
      : null;

    const allInvitees = dedupeEmails([
      ...adminEmails,
      env.TEAM_CALENDAR_EMAIL,
      eveEmail,
      ...submitterEmails,
    ]);

    if (allInvitees.length === 0) return;

    const { effectiveTo } = applyTestOverride(allInvitees, env);

    const icsContent = buildBookingIcs({
      booking: updatedBooking,
      method: "REQUEST",
      organizerEmail,
      attendees: effectiveTo,
      bookingUrl,
    });

    const subject = `[Approved & Calendar Invite] ${booking.reference} — ${booking.brand} (${booking.date})`;
    const html = buildBookingSummaryHtml(
      updatedBooking,
      bookingUrl,
      `Booking Approved: ${booking.reference}`,
      "Your production booking has been approved. A calendar invite (.ics) is attached to this email."
    );
    const text = [
      `Booking Approved: ${booking.reference}`,
      `Brand: ${booking.brand} — ${booking.bookingType}`,
      `Schedule: ${booking.date}${booking.endDate && booking.endDate !== booking.date ? ` to ${booking.endDate}` : ""} (${booking.timeRange})`,
      adminNotes ? `Production Note: ${adminNotes}` : "",
      `View Booking: ${bookingUrl}`,
    ]
      .filter(Boolean)
      .join("\n");

    await sendResendEmail({
      to: allInvitees,
      replyTo: adminEmails,
      subject,
      html,
      text,
      attachments: [
        {
          filename: `${booking.reference}.ics`,
          content: toBase64Utf8(icsContent),
          content_type: "text/calendar; method=REQUEST",
        },
      ],
    });
    return;
  }

  if (newStatus === "Amended") {
    if (submitterEmails.length === 0) return;

    const subject = `[Amendments Requested] ${booking.reference} — ${booking.brand}`;
    const html = buildBookingSummaryHtml(
      updatedBooking,
      bookingUrl,
      `Amendments Requested: ${booking.reference}`,
      "The production team has requested updates to your booking before approval."
    );
    const text = [
      `Amendments Requested for Booking ${booking.reference}`,
      adminNotes ? `Production Team Note: ${adminNotes}` : "",
      `Please review and resubmit your booking here: ${bookingUrl}`,
    ]
      .filter(Boolean)
      .join("\n");

    await sendResendEmail({
      to: submitterEmails,
      replyTo: adminEmails,
      subject,
      html,
      text,
    });
    return;
  }

  if (newStatus === "Rejected") {
    const wasPreviouslyApproved = previousStatus === "Approved";
    let recipients = submitterEmails;
    let attachments: ResendAttachment[] | undefined;

    if (wasPreviouslyApproved) {
      const eveEmail = booking.photographerRequired
        ? await findPhotographerEmailByName("Eve Conroy")
        : null;

      recipients = dedupeEmails([
        ...submitterEmails,
        ...adminEmails,
        env.TEAM_CALENDAR_EMAIL,
        eveEmail,
      ]);

      const { effectiveTo } = applyTestOverride(recipients, env);

      const cancelIcs = buildBookingIcs({
        booking: updatedBooking,
        method: "CANCEL",
        organizerEmail,
        attendees: effectiveTo,
        bookingUrl,
      });

      attachments = [
        {
          filename: `${booking.reference}-cancel.ics`,
          content: toBase64Utf8(cancelIcs),
          content_type: "text/calendar; method=CANCEL",
        },
      ];
    }

    if (recipients.length === 0) return;

    const subject = `[Booking Cancelled] ${booking.reference} — ${booking.brand}`;
    const html = buildBookingSummaryHtml(
      updatedBooking,
      bookingUrl,
      `Booking Cancelled: ${booking.reference}`,
      wasPreviouslyApproved
        ? "This previously approved shoot has been cancelled. A calendar cancellation (.ics) is attached."
        : "Your booking request has been cancelled/declined by the production team."
    );
    const text = [
      `Booking Cancelled: ${booking.reference}`,
      adminNotes ? `Production Team Note: ${adminNotes}` : "",
      `View Booking Record: ${bookingUrl}`,
    ]
      .filter(Boolean)
      .join("\n");

    await sendResendEmail({
      to: recipients,
      replyTo: adminEmails,
      subject,
      html,
      text,
      attachments,
    });
  }
}
