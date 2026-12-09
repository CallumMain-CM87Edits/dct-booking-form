import { NextResponse } from "next/server";
import { verifyPassword, createSessionCookie } from "@/lib/auth";
import { findUserByEmail } from "@/lib/db";

export const runtime = "edge";

export async function POST(request: Request) {
  try {
    const { email, password } = await request.json();
    if (!email || !password) {
      return NextResponse.json({ error: "Email and password required." }, { status: 400 });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const user = await findUserByEmail(normalizedEmail);

    if (!user) {
      return NextResponse.json({ error: "Invalid email or password." }, { status: 401 });
    }

    const valid = await verifyPassword(password, user.password_hash, user.salt);
    if (!valid) {
      return NextResponse.json({ error: "Invalid email or password." }, { status: 401 });
    }

    const mustReset = Boolean(user.must_reset_password);
    const cookie = await createSessionCookie({
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      mustResetPassword: mustReset,
    });

    return NextResponse.json(
      { success: true, role: user.role, mustResetPassword: mustReset },
      { status: 200, headers: { "Set-Cookie": cookie } }
    );
  } catch {
    return NextResponse.json({ error: "Authentication service error." }, { status: 500 });
  }
}
