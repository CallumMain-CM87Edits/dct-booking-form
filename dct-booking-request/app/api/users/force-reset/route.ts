import { NextRequest, NextResponse } from "next/server";
import { getSessionUserFromRequest } from "@/lib/auth";
import { findUserById, updateUserPassword } from "@/lib/db";
import { readJsonBody } from "@/lib/http-json";

export const runtime = "edge";

async function hashPasswordPbkdf2(password: string): Promise<string> {
  const iterations = 100000;
  const saltBytes = crypto.getRandomValues(new Uint8Array(16));
  const saltHex = Array.from(saltBytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    enc.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );

  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: saltBytes,
      iterations,
      hash: "SHA-256",
    },
    keyMaterial,
    256
  );

  const hashHex = Array.from(new Uint8Array(derivedBits))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

  return `pbkdf2$${iterations}$${saltHex}$${hashHex}`;
}

function generateTempPassword(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$";
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  return Array.from(bytes)
    .map((b) => chars[b % chars.length])
    .join("");
}

async function sendAdminResetEmail(params: {
  toEmail: string;
  userName: string;
  tempPassword: string;
  origin: string;
}): Promise<{ sent: boolean; error?: string }> {
  const apiKey = process.env.RESEND_API_KEY;
  const fromAddress =
    process.env.EMAIL_FROM ||
    process.env.RESEND_FROM_EMAIL ||
    "EV Booking System <noreply@evbooking.link>";

  if (!apiKey) {
    return { sent: false, error: "RESEND_API_KEY is not configured." };
  }

  const loginUrl = `${params.origin}/login`;
  const subject = "Your password has been reset on the EV Booking System";
  const textBody = [
    `Hi ${params.userName},`,
    "",
    "Your password has been reset on the EV Booking System by an Admin.",
    "",
    `Temporary Password: ${params.tempPassword}`,
    `Sign in here: ${loginUrl}`,
    "",
    "You will be asked to choose a new password as soon as you sign in.",
  ].join("\n");

  const htmlBody = `
    <div style="font-family: Arial, sans-serif; color: #111827; line-height: 1.5; max-width: 560px;">
      <p>Hi ${params.userName},</p>
      <p><strong>Your password has been reset on the EV Booking System by an Admin.</strong></p>
      <p style="padding: 12px 14px; background: #f3f4f6; border-radius: 6px; font-family: monospace; font-size: 14px;">
        Temporary Password: <strong>${params.tempPassword}</strong>
      </p>
      <p>
        Sign in at <a href="${loginUrl}">${loginUrl}</a>. You will be prompted to set a new password immediately after logging in.
      </p>
    </div>
  `;

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: fromAddress,
        to: [params.toEmail],
        subject,
        text: textBody,
        html: htmlBody,
      }),
    });

    if (!res.ok) {
      const errBody = await res.text().catch(() => "");
      return {
        sent: false,
        error: `Email provider returned ${res.status}${errBody ? `: ${errBody}` : ""}`,
      };
    }

    return { sent: true };
  } catch (err: unknown) {
    return {
      sent: false,
      error: err instanceof Error ? err.message : "Email dispatch error",
    };
  }
}

export async function POST(request: NextRequest) {
  try {
    const sessionUser = await getSessionUserFromRequest(request);
    if (!sessionUser || sessionUser.role !== "ADMIN") {
      return NextResponse.json(
        { error: "Admin access required." },
        { status: 403 }
      );
    }

    const body = (await readJsonBody<{ userId?: unknown }>(request)) || {};
    const userId = typeof body?.userId === "string" ? body.userId.trim() : "";

    if (!userId) {
      return NextResponse.json(
        { error: "User ID is required." },
        { status: 400 }
      );
    }

    const targetUser = await findUserById(userId);
    if (!targetUser) {
      return NextResponse.json({ error: "User not found." }, { status: 404 });
    }

    const tempPassword = generateTempPassword();
    const passwordHash = await hashPasswordPbkdf2(tempPassword);
    const updated = await updateUserPassword(targetUser.id, passwordHash, 1);

    if (!updated) {
      return NextResponse.json(
        { error: "Failed to update password in database." },
        { status: 500 }
      );
    }

    const emailResult = await sendAdminResetEmail({
      toEmail: targetUser.email,
      userName: targetUser.name,
      tempPassword,
      origin: request.nextUrl.origin,
    });

    return NextResponse.json(
      {
        email: targetUser.email,
        name: targetUser.name,
        tempPassword,
        emailSent: emailResult.sent,
        emailWarning: emailResult.error || null,
      },
      { status: 200 }
    );
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Failed to force password reset.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
