import { NextRequest, NextResponse } from "next/server";
import { findUserById, updateUserPassword } from "@/lib/db";
import { readJsonBody } from "@/lib/http-json";

export const runtime = "edge";

function base64UrlDecode(b64url: string): Uint8Array {
  const b64 = b64url.replace(/-/g, "+").replace(/_/g, "/");
  const padded = b64 + "=".repeat((4 - (b64.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function base64UrlEncode(data: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < data.length; i++) {
    binary += String.fromCharCode(data[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function verifyResetToken(token: string): Promise<{
  userId: string;
  email: string;
} | null> {
  const parts = token.split(".");
  if (parts.length !== 3) return null;

  const [headerB64, payloadB64, sigB64] = parts;
  const secret =
    process.env.AUTH_SECRET ||
    process.env.JWT_SECRET ||
    process.env.SESSION_SECRET ||
    "evbooking-default-reset-secret-change-in-cf";

  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );

  const expectedSigBuffer = await crypto.subtle.sign(
    "HMAC",
    key,
    enc.encode(`${headerB64}.${payloadB64}`)
  );
  const expectedSigB64 = base64UrlEncode(new Uint8Array(expectedSigBuffer));

  if (expectedSigB64 !== sigB64) return null;

  try {
    const payloadJson = new TextDecoder().decode(base64UrlDecode(payloadB64));
    const payload = JSON.parse(payloadJson);
    const now = Math.floor(Date.now() / 1000);

    if (
      payload.purpose !== "password_reset" ||
      typeof payload.userId !== "string" ||
      typeof payload.exp !== "number" ||
      payload.exp < now
    ) {
      return null;
    }

    return { userId: payload.userId, email: String(payload.email || "") };
  } catch {
    return null;
  }
}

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

export async function POST(request: NextRequest) {
  try {
    const body = await readJsonBody<{ token?: unknown; newPassword?: unknown; password?: unknown }>(request);
    const token = typeof body?.token === "string" ? body.token.trim() : "";
    const newPassword =
      typeof body?.newPassword === "string"
        ? body.newPassword
        : typeof body?.password === "string"
        ? body.password
        : "";

    if (!token) {
      return NextResponse.json(
        { error: "Reset token is missing." },
        { status: 400 }
      );
    }

    if (newPassword.length < 8) {
      return NextResponse.json(
        { error: "Password must be at least 8 characters long." },
        { status: 400 }
      );
    }

    const verified = await verifyResetToken(token);
    if (!verified) {
      return NextResponse.json(
        { error: "This password reset link is invalid or has expired." },
        { status: 400 }
      );
    }

    const user = await findUserById(verified.userId);
    if (!user) {
      return NextResponse.json(
        { error: "Account not found." },
        { status: 404 }
      );
    }

    const passwordHash = await hashPasswordPbkdf2(newPassword);
    const ok = await updateUserPassword(user.id, passwordHash, 0);

    if (!ok) {
      return NextResponse.json(
        { error: "Failed to save new password." },
        { status: 500 }
      );
    }

    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Unable to reset password.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
