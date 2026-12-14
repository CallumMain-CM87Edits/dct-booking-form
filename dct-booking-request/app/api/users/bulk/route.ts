import { NextRequest, NextResponse } from "next/server";
import { getSessionUserFromRequest, UserRole } from "@/lib/auth";
import { findUserByEmail, insertUser } from "@/lib/db";
import { readJsonBody } from "@/lib/http-json";

export const runtime = "edge";

const VALID_ROLES: UserRole[] = ["ADMIN", "AV_STAFF", "BOOKING"];

async function hashPasswordPbkdf2(password: string): Promise<{
  passwordHash: string;
  salt: string;
}> {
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

  return {
    passwordHash: `pbkdf2$${iterations}$${saltHex}$${hashHex}`,
    salt: saltHex,
  };
}

function generateTempPassword(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$";
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  return Array.from(bytes)
    .map((b) => chars[b % chars.length])
    .join("");
}

export async function POST(request: NextRequest) {
  try {
    const sessionUser = await getSessionUserFromRequest(request);
    if (!sessionUser || sessionUser.role !== "ADMIN") {
      return NextResponse.json({ error: "Admin access required." }, { status: 403 });
    }

    const body = (await readJsonBody<{ users?: unknown; sharedTempPassword?: unknown }>(request)) || {};
    const rawUsers = Array.isArray(body?.users) ? body.users : [];
    const sharedTempPassword =
      typeof body?.sharedTempPassword === "string"
        ? body.sharedTempPassword.trim()
        : "";

    if (rawUsers.length === 0) {
      return NextResponse.json(
        { error: "No users provided for bulk creation." },
        { status: 400 }
      );
    }

    if (sharedTempPassword && sharedTempPassword.length < 8) {
      return NextResponse.json(
        { error: "Shared temporary password must be at least 8 characters." },
        { status: 400 }
      );
    }

    const created: Array<{
      name: string;
      email: string;
      role: UserRole;
      tempPassword: string;
    }> = [];
    const skipped: Array<{ email: string; reason: string }> = [];

    for (const entry of rawUsers) {
      const name = String(entry?.name || "").trim();
      const email = String(entry?.email || "").trim().toLowerCase();
      const roleCandidate = String(entry?.role || "BOOKING")
        .trim()
        .toUpperCase() as UserRole;
      const role: UserRole = VALID_ROLES.includes(roleCandidate)
        ? roleCandidate
        : "BOOKING";

      if (!name || !email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        skipped.push({
          email: email || "(blank)",
          reason: "Invalid name or email address",
        });
        continue;
      }

      const existing = await findUserByEmail(email);
      if (existing) {
        skipped.push({ email, reason: "Account already exists" });
        continue;
      }

      const tempPassword = sharedTempPassword || generateTempPassword();
      const { passwordHash, salt } = await hashPasswordPbkdf2(tempPassword);

      await insertUser({
        name,
        email,
        role,
        passwordHash,
        salt,
        mustChangePassword: 1,
      });

      created.push({ name, email, role, tempPassword });
    }

    return NextResponse.json({ created, skipped }, { status: 200 });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Failed to bulk create users.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
