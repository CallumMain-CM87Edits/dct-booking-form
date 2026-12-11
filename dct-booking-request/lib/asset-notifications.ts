import { BookingSubmissionResult } from "@/types/booking";
import { formatDisplayDate } from "./utils";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

async function sendResendEmail(params: {
  to: string[];
  subject: string;
  text: string;
  html: string;
}): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    console.warn("RESEND_API_KEY not configured; skipping asset notification email.");
    return;
  }

  const fromAddress =
    process.env.EMAIL_FROM ||
    process.env.RESEND_FROM_EMAIL ||
    "Energy Video Booking System <noreply@evbooking.link>";

  const testMode =
    String(process.env.EMAIL_TEST_MODE || "").toLowerCase() === "true";
  const testRecipient = (
    process.env.EMAIL_TEST_RECIPIENT ||
    process.env.TEST_EMAIL_TO ||
    ""
  ).trim();

  const recipients =
    testMode && testRecipient ? [testRecipient] : params.to.filter(Boolean);

  if (recipients.length === 0) return;

  const testBanner =
    testMode && testRecipient
      ? `<div style="padding:10px 12px;margin-bottom:14px;background:#fef3c7;border:1px solid #f59e0b;border-radius:6px;color:#92400e;font-size:12px;font-weight:700;">TEST MODE OVERRIDE — Intended recipients: ${escapeHtml(
          params.to.join(", ")
        )}</div>`
      : "";

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: fromAddress,
      to: recipients,
      subject: params.subject,
      text: params.text,
      html: `${testBanner}${params.html}`,
    }),
  });

  if (!res.ok) {
    const errBody = await res.text().catch(() => "");
    console.error(`Resend asset alert failed (${res.status}): ${errBody}`);
  }
}

export async function notifyBookingAssetLinksAdded(params: {
  booking: BookingSubmissionResult;
  frameioAddedUrl?: string | null;
  sharepointAddedUrl?: string | null;
  updatedByName: string;
  origin: string;
}): Promise<void> {
  const { booking, frameioAddedUrl, sharepointAddedUrl, updatedByName, origin } =
    params;

  if (!frameioAddedUrl && !sharepointAddedUrl) return;

  const recipientSet = new Set<string>();
  if (booking.requesterEmail?.trim()) {
    recipientSet.add(booking.requesterEmail.trim().toLowerCase());
  }
  if (booking.createdByEmail?.trim()) {
    recipientSet.add(booking.createdByEmail.trim().toLowerCase());
  }
  const recipients = Array.from(recipientSet);
  if (recipients.length === 0) return;

  const bookingUrl = `${origin}/bookings/${encodeURIComponent(
    booking.reference
  )}`;
  const shootDateLabel = formatDisplayDate(booking.date);

  // Build subject and exact requested notification lines
  let subject = "";
  const headlines: string[] = [];

  if (frameioAddedUrl && sharepointAddedUrl) {
    subject = `Frame.io Review Link & Event Images Added — ${booking.reference}`;
    headlines.push(
      "A Frame.IO share link for review has been added to your booking."
    );
    headlines.push("Event images have been added to your booking.");
  } else if (frameioAddedUrl) {
    subject = `Frame.io Review Link Added — ${booking.reference}`;
    headlines.push(
      "A Frame.IO share link for review has been added to your booking."
    );
  } else if (sharepointAddedUrl) {
    subject = `Event Images Added — ${booking.reference}`;
    headlines.push("Event images have been added to your booking.");
  }

  const textLines: string[] = [
    `Hi ${booking.requesterName},`,
    "",
    ...headlines,
    "",
    `Booking Reference: ${booking.reference}`,
    `Brand / Project: ${booking.brand} (${booking.bookingType})`,
    `Shoot Date: ${shootDateLabel}`,
  ];

  if (frameioAddedUrl) {
    textLines.push(`Frame.io Review Link: ${frameioAddedUrl}`);
  }
  if (sharepointAddedUrl) {
    textLines.push(`SharePoint / Event Images Link: ${sharepointAddedUrl}`);
  }

  textLines.push("", `View full booking record: ${bookingUrl}`);

  const linksHtmlBlocks: string[] = [];
  if (frameioAddedUrl) {
    linksHtmlBlocks.push(`
      <div style="margin:12px 0;padding:12px 14px;background:#f8fafc;border:1px solid #cbd5e1;border-radius:6px;">
        <div style="font-size:12px;font-weight:700;color:#0f172a;margin-bottom:4px;">Frame.IO Review Link</div>
        <a href="${escapeHtml(
          frameioAddedUrl
        )}" style="color:#005a9e;font-weight:600;word-break:break-all;">${escapeHtml(
      frameioAddedUrl
    )}</a>
      </div>
    `);
  }
  if (sharepointAddedUrl) {
    linksHtmlBlocks.push(`
      <div style="margin:12px 0;padding:12px 14px;background:#f8fafc;border:1px solid #cbd5e1;border-radius:6px;">
        <div style="font-size:12px;font-weight:700;color:#0f172a;margin-bottom:4px;">Event Images / SharePoint Assets</div>
        <a href="${escapeHtml(
          sharepointAddedUrl
        )}" style="color:#005a9e;font-weight:600;word-break:break-all;">${escapeHtml(
      sharepointAddedUrl
    )}</a>
      </div>
    `);
  }

  const html = `
    <div style="font-family: Arial, sans-serif; color: #111827; line-height: 1.5; max-width: 600px;">
      <div style="background:#005a9e;color:#ffffff;padding:16px 20px;border-radius:6px 6px 0 0;">
        <div style="font-size:11px;letter-spacing:0.08em;text-transform:uppercase;opacity:0.9;">Energy Video Production System</div>
        <h2 style="margin:4px 0 0;font-size:19px;">Booking Media &amp; Review Update (${escapeHtml(
          booking.reference
        )})</h2>
      </div>
      <div style="padding:20px;border:1px solid #e5e7eb;border-top:none;border-radius:0 0 6px 6px;">
        <p>Hi ${escapeHtml(booking.requesterName)},</p>
        ${headlines
          .map(
            (line) =>
              `<p style="font-size:15px;font-weight:700;color:#0f172a;margin:8px 0;">${escapeHtml(
                line
              )}</p>`
          )
          .join("")}
        <p style="font-size:13px;color:#4b5563;">
          <strong>Booking:</strong> ${escapeHtml(booking.reference)} · ${escapeHtml(
    booking.brand
  )} — ${escapeHtml(booking.bookingType)} (${escapeHtml(shootDateLabel)})<br/>
          <strong>Updated by:</strong> ${escapeHtml(updatedByName)}
        </p>
        ${linksHtmlBlocks.join("")}
        <p style="margin-top:18px;">
          <a href="${escapeHtml(
            bookingUrl
          )}" style="display:inline-block;padding:10px 16px;background:#005a9e;color:#ffffff;text-decoration:none;border-radius:4px;font-weight:700;font-size:13px;">
            Open Booking Record &rarr;
          </a>
        </p>
      </div>
    </div>
  `;

  await sendResendEmail({
    to: recipients,
    subject,
    text: textLines.join("
"),
    html,
  });
}
