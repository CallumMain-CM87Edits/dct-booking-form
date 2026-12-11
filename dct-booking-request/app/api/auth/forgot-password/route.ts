import { NextRequest, NextResponse } from "next/server";
import { findUserByEmail } from "@/lib/db";

export const runtime = "edge";

function base64UrlEncode(data: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < data.length; i++) {
    binary += String.fromCharCode(data[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function signResetToken(payload: {
  purpose: string;
  userId: string;
  email: string;
  exp: number;
}): Promise<string> {
  const secret =
    process.env.AUTH_SECRET ||
    process.env.JWT_SECRET ||
    process.env.SESSION_SECRET ||
    "evbooking-default-reset-secret-change-in-cf";

  const enc = new TextEncoder();
  const headerB64 = base64UrlEncode(
    enc.encode(JSON.stringify({ alg: "HS256", typ: "JWT" }))
  );
  const payloadB64 = base64UrlEncode(enc.encode(JSON.stringify(payload)));
  const unsigned = `${headerB64}.${payloadB64}`;

  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sigBuffer = await crypto.subtle.sign("HMAC", key, enc.encode(unsigned));
  const sigB64 = base64UrlEncode(new Uint8Array(sigBuffer));

  return `${unsigned}.${sigB64}`;
}

async function sendPasswordResetEmail(params: {
  toEmail: string;
  userName: string;
  resetUrl: string;
}): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY;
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

  const actualRecipient =
    testMode && testRecipient ? testRecipient : params.toEmail;

  if (!apiKey) {
    console.warn("RESEND_API_KEY not configured; reset link:", params.resetUrl);
    return;
  }

  const testBanner =
    testMode && testRecipient
      ? `<div style="padding:10px 12px;margin-bottom:14px;background:#fef3c7;border:1px solid #f59e0b;border-radius:6px;color:#92400e;font-size:12px;font-weight:700;">TEST MODE OVERRIDE — Intended recipient: ${params.toEmail}</div>`
      : "";

  const htmlBody = `
    <div style="font-family: Arial, sans-serif; color: #111827; line-height: 1.5; max-width: 560px;">
      ${testBanner}
      <div style="background:#005a9e;color:#ffffff;padding:16px 20px;border-radius:6px 6px 0 0;">
        <div style="font-size:11px;letter-spacing:0.08em;text-transform:uppercase;opacity:0.9;">Energy Video Production System</div>
        <h2 style="margin:4px 0 0;font-size:20px;">Reset Your Password</h2>
      </div>
      <div style="padding:20px;border:1px solid #e5e7eb;border-top:none;border-radius:0 0 6px 6px;">
        <p>Hi ${params.userName},</p>
        <p>We received a request to reset your password for the Energy Video Production System. Click the button below to choose a new password. This link expires in 30 minutes.</p>
        <p style="margin:20px 0;">
          <a href="${params.resetUrl}" style="display:inline-block;padding:11px 18px;background:#005a9e;color:#ffffff;text-decoration:none;border-radius:4px;font-weight:700;">
            Set New Password &rarr;
          </a>
        </p>
        <p style="font-size:12px;color:#4b5563;">
          If the button above does not work, copy and paste this link into your browser:<br/>
          <a href="${params.resetUrl}" style="color:#005a9e;word-break:break-all;">${params.resetUrl}</a>
        </p>
        <p style="font-size:12px;color:#6b7280;">If you did not request a password reset, you can safely ignore this email.</p>
      </div>
    </div>
  `;

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: fromAddress,
      to: [actualRecipient],
      subject: "Reset Your Password — Energy Video Production System",
      text: `Hi ${params.userName},\n\nReset your password using this link (expires in 30 minutes):\n${params.resetUrl}\n\nIf you did not request this, ignore this email.`,
      html: htmlBody,
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Email service error (${res.status}): ${errText}`);
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const email =
      typeof body.email === "string" ? body.email.trim().toLowerCase() : "";

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json(
        { error: "Please enter a valid email address." },
        { status: 400 }
      );
    }

    const user = await findUserByEmail(email);

    // Always return 200 even if user is not found to prevent account enumeration
    if (user) {
      const exp = Math.floor(Date.now() / 1000) + 30 * 60; // 30 minutes
      const token = await signResetToken({
        purpose: "password_reset",
        userId: user.id,
        email: user.email,
        exp,
      });

      const resetUrl = `${request.nextUrl.origin}/reset-password?token=${encodeURIComponent(
        token
      )}`;

      await sendPasswordResetEmail({
        toEmail: user.email,
        userName: user.name,
        resetUrl,
      });
    }

    return NextResponse.json(
      {
        ok: true,
        message:
          "If an account exists for that email, a password reset link has been sent.",
      },
      { status: 200 }
    );
  } catch (err: unknown) {
    const message =
      err instanceof Error
        ? err.message
        : "Unable to process password reset request.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
