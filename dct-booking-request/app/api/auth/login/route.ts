import { NextRequest, NextResponse } from "next/server";
import {
  createSessionToken,
  getSharedSessionCookieOptions,
  normalizeRole,
  verifyPassword,
} from "@/lib/auth";
import { checkEdgeRateLimit } from "@/lib/rate-limit";
import { readJsonBody } from "@/lib/http-json";
import { findUserByEmail } from "@/lib/db";

export const runtime = "edge";

interface LoginRequestBody extends Record<string, unknown> {
  email?: unknown;
  password?: unknown;
}

export async function POST(request: NextRequest) {
  try {
    const ip =
      request.headers.get("cf-connecting-ip") ||
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      "unknown";

    const rateLimit = await checkEdgeRateLimit({
      key: `login:${ip}`,
      limit: 12,
      windowMs: 60_000,
    });

    if (!rateLimit.allowed) {
      return NextResponse.json(
        { error: "Too many login attempts. Please wait a minute and try again." },
        { status: 429 }
      );
    }

    const body = (await readJsonBody<LoginRequestBody>(request)) || {};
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

    const isValid = await verifyPassword(
      password,
      user.password_hash ?? "",
      user.salt ?? ""
    );

    if (!isValid) {
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
    }

    const rawRecord = user as unknown as {
      must_reset_password?: number | null;
      must_change_password?: number | null;
    };
    const rawMustReset =
      rawRecord.must_reset_password ?? rawRecord.must_change_password ?? 0;

    const sessionUser = {
      id: user.id,
      email: user.email,
      name: user.name,
      role: normalizeRole(user.role),
      mustChangePassword: Boolean(rawMustReset),
    };

    const token = await createSessionToken(sessionUser);
    const cookieOpts = getSharedSessionCookieOptions();

    const response = NextResponse.json({ user: sessionUser }, { status: 200 });
    response.cookies.set(cookieOpts.name, token, {
      httpOnly: cookieOpts.httpOnly,
      sameSite: cookieOpts.sameSite,
      secure: cookieOpts.secure,
      path: cookieOpts.path,
      domain: cookieOpts.domain,
      maxAge: cookieOpts.maxAge,
    });

    return response;
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Failed to sign in.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
