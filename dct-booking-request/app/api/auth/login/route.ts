import { NextRequest, NextResponse } from "next/server";
import {
  getSharedSessionCookieOptions,
  SESSION_COOKIE_NAME,
  signSessionToken,
  verifyPassword,
} from "@/lib/auth";
import { findUserByEmail } from "@/lib/db";
import { readJsonBody } from "@/lib/http-json";
import { checkEdgeRateLimit } from "@/lib/rate-limit";

export const runtime = "edge";

interface LoginBody extends Record<string, unknown> {
  email?: unknown;
  password?: unknown;
}

export async function POST(request: NextRequest) {
  const ip =
    request.headers.get("cf-connecting-ip") ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown";

  const rl = checkEdgeRateLimit({
    key: `login:${ip}`,
    limit: 12,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many login attempts. Please wait a minute and try again." },
      { status: 429 }
    );
  }

  try {
    const body = (await readJsonBody<LoginBody>(request)) || {};
    const email =
      typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";

    if (!email || !password) {
      return NextResponse.json(
        { error: "Email and password are required." },
        { status: 400 }
      );
    }

    const user = await findUserByEmail(email);
    if (!user) {
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
    }

    const valid = await verifyPassword(
      password,
      user.password_hash,
      user.salt ?? null
    );
    if (!valid) {
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
    }

    const rawRecord = user as unknown as Record<string, unknown>;
    const mustChangePassword = Boolean(
      rawRecord.must_reset_password ?? rawRecord.must_change_password
    );

    const sessionUser = {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      mustChangePassword,
    };

    const token = await signSessionToken(sessionUser);
    const response = NextResponse.json({ user: sessionUser }, { status: 200 });
    response.cookies.set(
      SESSION_COOKIE_NAME,
      token,
      getSharedSessionCookieOptions(60 * 60 * 24 * 7)
    );

    return response;
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Failed to complete login.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
