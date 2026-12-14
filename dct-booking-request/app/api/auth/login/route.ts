import { NextRequest, NextResponse } from "next/server";
import { verifyPassword, createSessionCookie } from "@/lib/auth";
import { findUserByEmail } from "@/lib/db";
import { readJsonBody } from "@/lib/http-json";

export const runtime = "edge";

export async function POST(request: NextRequest) {
  try {
    const body = await readJsonBody<{ email?: unknown; password?: unknown }>(request);
    const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body?.password === "string" ? body.password : "";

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

    const valid = await verifyPassword(password, user.password_hash, user.salt);
    if (!valid) {
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
    }

    const mustChangePassword = Boolean(user.must_change_password);
    const cookie = await createSessionCookie({
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      mustChangePassword,
    });

    const response = NextResponse.json(
      {
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
        },
        mustChangePassword,
      },
      { status: 200 }
    );

    response.cookies.set(cookie);
    return response;
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Authentication error.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
