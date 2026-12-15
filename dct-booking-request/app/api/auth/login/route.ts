import { NextRequest, NextResponse } from "next/server";
import {
  createSessionToken,
  getSharedSessionCookieOptions,
  SESSION_COOKIE_NAME,
  verifyPassword,
} from "@/lib/auth";
import { findUserByEmail } from "@/lib/db";
import { readJsonBody } from "@/lib/http-json";
import { checkRateLimit } from "@/lib/rate-limit";

export const runtime = "edge";

interface LoginBody {
  email?: unknown;
  password?: unknown;
}

export async function POST(request: NextRequest) {
  const ip =
    request.headers.get("cf-connecting-ip") ||
    request.headers.get("x-forwarded-for") ||
    "unknown";
  const rl = checkRateLimit(`login:${ip}`, 12, 60_000);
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

    const valid = await verifyPassword(password, user.salt, user.password_hash);
    if (!valid) {
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
    }

    const mustChangePassword = Boolean(user.must_reset_password);
    const sessionUser = {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      mustChangePassword,
    };

    const token = await createSessionToken(sessionUser);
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
