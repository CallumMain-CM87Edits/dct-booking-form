import { NextRequest, NextResponse } from "next/server";
import { getRequestContext } from "@cloudflare/next-on-pages";
import { findUserByEmail } from "@/lib/db";

export const runtime = "edge";

interface ResetEnv {
  AUTH_SECRET?: string;
  RESEND_API_KEY?: string;
  RESEND_FROM_EMAIL?: string;
  EMAIL_TEST_OVERRIDE?: string;
  APP_BASE_URL?: string;
}

function getEnv(): ResetEnv {
  try {
    return (getRequestContext().env as ResetEnv) || {};
  } catch {
    return {};
  }
}

function resolveBaseUrl(raw: string | undefined, fallbackOrigin?: string): string {
  const base = (raw || fallbackOrigin || "https://evbooking.link")
    .trim()
    .replace(/\/+$/, "");
  return /^https?:\/\//i.test(base) ? base : `https://${base}`;
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function createPasswordResetToken(
  userId: string,
  email: string,
  secret: string
): Promise<string> {
  const exp = Math.floor(Date.now() / 1000) + 60 * 30;
  const payloadObj = { purpose: "password_reset", userId, email, exp };
  const payloadB64 = toBase64Url(
    new TextEncoder().encode(JSON.stringify(payloadObj))
  );

  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sigBuffer = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(payloadB64)
  );
  const sigB64 = toBase64Url(new Uint8Array(sigBuffer));
  return `${payloadB64}.${sigB64}`;
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const email =
      typeof body.email === "string" ? body.email.trim().toLowerCase() : "";

    if (!email || !email.includes("@")) {
      return NextResponse.json(
        { error: "Please enter a valid email address." },
        { status: 400 }
      );
    }

    const env = getEnv();
    const apiKey = env.RESEND_API_KEY?.trim();
    const secret =
      env.AUTH_SECRET?.trim() ||
      process.env.AUTH_SECRET ||
      "fallback-dev-secret-change-in-production-00";

    if (!apiKey) {
      return NextResponse.json(
        { error: "Email delivery (RESEND_API_KEY) is not configured." },
        { status: 500 }
      );
    }

    const user = await findUserByEmail(email);

    if (user) {
      const token = await createPasswordResetToken(user.id, user.email, secret);
      const baseUrl = resolveBaseUrl(env.APP_BASE_URL, request.nextUrl.origin);
      const resetUrl = `${baseUrl}/reset-password?token=${encodeURIComponent(token)}`;

      const from =
        env.RESEND_FROM_EMAIL?.trim() ||
        "Energy Video Bookings <bookings@evbooking.link>";
      const override = env.EMAIL_TEST_OVERRIDE?.trim();
      const effectiveTo = override
        ? override
            .split(",")
            .map((e) => e.trim())
            .filter(Boolean)
        : [user.email];

      const subject = override
        ? `[TEST] Password Reset — Energy Video Production System`
        : `Password Reset — Energy Video Production System`;

      const banner = override
        ? `<div style="max-width:560px;margin:0 auto 12px;padding:10px 14px;background:#fff8c5;border:1px solid #d4a72c;border-radius:6px;font-family:sans-serif;font-size:12px;color:#4d3800;"><strong>TEST MODE OVERRIDE — Intended recipient: ${user.email}</strong></div>`
        : "";

      const html = `${banner}
        <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;max-width:560px;margin:0 auto;border:1px solid #d0d7de;border-radius:8px;overflow:hidden;color:#1b1f24;">
          <div style="background-color:#005a9e;color:#ffffff;padding:18px 24px;">
            <div style="font-size:12px;text-transform:uppercase;letter-spacing:0.04em;opacity:0.9;">Energy Video Production System</div>
            <h1 style="margin:4px 0 0;font-size:20px;color:#ffffff;">Reset Your Password</h1>
          </div>
          <div style="padding:22px 24px;background-color:#ffffff;">
            <p style="margin:0 0 14px;font-size:14px;">Hi ${user.name},</p>
            <p style="margin:0 0 18px;font-size:14px;line-height:1.5;">
              We received a request to reset your password for the Energy Video Production System. Click the button below to choose a new password. This link expires in 30 minutes.
            </p>
            <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 18px 0;">
              <tr>
                <td align="center" bgcolor="#005a9e" style="border-radius:4px;background-color:#005a9e;">
                  <a href="${resetUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:12px 22px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;font-size:14px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:4px;border:1px solid #005a9e;">
                    Set New Password &rarr;
                  </a>
                </td>
              </tr>
            </table>
            <p style="margin:0 0 8px;font-size:12px;color:#525c68;">
              If the button above does not work, copy and paste this link into your browser:
            </p>
            <p style="margin:0 0 16px;font-size:12px;word-break:break-all;">
              <a href="${resetUrl}" target="_blank" rel="noopener noreferrer" style="color:#005a9e;text-decoration:underline;">${resetUrl}</a>
            </p>
            <p style="margin:0;font-size:12px;color:#525c68;">
              If you did not request a password reset, you can safely ignore this email.
            </p>
          </div>
        </div>`;

      const text = `Hi ${user.name},\n\nReset your Energy Video Production System password using this link (expires in 30 minutes):\n${resetUrl}\n`;

      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from,
          to: effectiveTo,
          subject,
          html,
          text,
        }),
      });

      if (!res.ok) {
        const errBody = await res.text();
        console.error("Failed to send password reset email:", res.status, errBody);
        return NextResponse.json(
          { error: "Could not send password reset email via Resend." },
          { status: 502 }
        );
      }
    }

    return NextResponse.json(
      {
        success: true,
        message:
          "If an account exists for that email address, a password reset link has been sent.",
      },
      { status: 200 }
    );
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Failed to process reset request.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
