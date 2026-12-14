export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export async function sendResendEmail(params: {
  to: string[];
  subject: string;
  text: string;
  html: string;
  attachments?: Array<{
    filename: string;
    content: string;
  }>;
}): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    console.warn("RESEND_API_KEY not configured; skipping email dispatch.");
    return;
  }

  const fromAddress =
    process.env.EMAIL_FROM ||
    process.env.RESEND_FROM_EMAIL ||
    "Energy Video Production Desk <noreply@evbooking.link>";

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
      ? `<div style="padding:10px 12px;margin-bottom:14px;background:#fffbeb;border:1px solid #f59e0b;border-radius:6px;color:#92400e;font-size:12px;font-weight:700;">TEST MODE OVERRIDE — Intended recipients: ${escapeHtml(
          params.to.join(", ")
        )}</div>`
      : "";

  const payload: Record<string, unknown> = {
    from: fromAddress,
    to: recipients,
    subject: params.subject,
    text: params.text,
    html: `${testBanner}${params.html}`,
  };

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
    const errBody = await res.text().catch(() => "");
    console.error(`Resend email failed (${res.status}): ${errBody}`);
  }
}
