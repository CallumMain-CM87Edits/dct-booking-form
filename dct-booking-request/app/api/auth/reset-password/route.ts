import { NextRequest, NextResponse } from "next/server";
import { getRequestContext } from "@cloudflare/next-on-pages";
import {
  getSessionUserFromRequest,
  hashPassword,
  createSessionCookie,
} from "@/lib/auth";
import { findUserById, updateUserPassword } from "@/lib/db";

export const runtime = "edge";

function getSecret(): string {
  try {
    const ctx = getRequestContext();
    const env = ctx.env as { AUTH_SECRET?: string };
    if (env?.AUTH_SECRET && env.AUTH_SECRET.trim().length > 0) {
      return env.AUTH_SECRET.trim();
    }
  } catch {
    // Fallback
  }
  return process.env.AUTH_SECRET || "fallback-dev-secret-change-in-production-00";
}

function fromBase64Url(str: string): Uint8Array<ArrayBuffer> {
  const normalized = str.trim().replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "===".slice((normalized.length + 3) % 4);
  const binary = atob(padded);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function verifyPasswordResetToken(
  token: string
): Promise<{ userId: string; email: string } | null> {
  if (!token || !token.includes(".")) return null;
  const [payloadB64, sigB64] = token.split(".");
  if (!payloadB64 || !sigB64) return null;

  try {
    const key = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(getSecret()),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["verify"]
    );
    const valid = await crypto.subtle.verify(
      "HMAC",
      key,
      fromBase64Url(sigB64),
      new TextEncoder().encode(payloadB64)
    );
    if (!valid) return null;

    const payloadJson = new TextDecoder().decode(fromBase64Url(payloadB64));
    const parsed = JSON.parse(payloadJson) as {
      purpose?: string;
      userId?: string;
      email?: string;
      exp?: number;
    };

    if (
      parsed.purpose !== "password_reset" ||
      !parsed.userId ||
      !parsed.email ||
      !parsed.exp ||
      parsed.exp < Math.floor(Date.now() / 1000)
    ) {
      return null;
    }

    return { userId: parsed.userId, email: parsed.email };
  } catch {
    return null;
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const newPassword =
      typeof body.newPassword === "string" ? body.newPassword : "";
    const resetToken =
      typeof body.token === "string" ? body.token.trim() : "";

    if (newPassword.length < 8) {
      return NextResponse.json(
        { error: "New password must be at least 8 characters long." },
        { status: 400 }
      );
    }

    let targetUser = await getSessionUserFromRequest(request);

    if (!targetUser && resetToken) {
      const verified = await verifyPasswordResetToken(resetToken);
      if (!verified) {
        return NextResponse.json(
          { error: "This password reset link is invalid or has expired." },
          { status: 401 }
        );
      }
      const dbUser = await findUserById(verified.userId);
      if (!dbUser) {
        return NextResponse.json({ error: "User not found." }, { status: 404 });
      }
      targetUser = {
        id: dbUser.id,
        email: dbUser.email,
        name: dbUser.name,
        role: dbUser.role,
        mustChangePassword: false,
      };
    }

    if (!targetUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const hashed = await hashPassword(newPassword);
    await updateUserPassword(targetUser.id, hashed, 0);

    const cookie = await createSessionCookie({
      ...targetUser,
      mustChangePassword: false,
    });

    const response = NextResponse.json({ success: true }, { status: 200 });
    response.cookies.set(cookie);
    return response;
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Failed to update password.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
