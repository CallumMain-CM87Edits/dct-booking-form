import { NextResponse } from "next/server";
import {
  hashPassword,
  verifyPassword,
  createSessionCookie,
  INITIAL_ADMIN_EMAIL,
} from "@/lib/auth";
import { getUserCount, findUserByEmail, insertUser } from "@/lib/db";

export const runtime = "edge";

export async function POST(request: Request) {
  try {
    const { email, password } = await request.json();
    if (!email || !password) {
      return NextResponse.json({ error: "Email and password required." }, { status: 400 });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const totalUsers = await getUserCount();

    // Bootstrap callun.main@gmail.com as Tier 1 Admin with forced password reset on first login
    if (totalUsers === 0) {
      if (normalizedEmail !== INITIAL_ADMIN_EMAIL) {
        return NextResponse.json(
          { error: `Initial setup requires logging in as ${INITIAL_ADMIN_EMAIL}.` },
          { status: 403 }
        );
      }

      const { hash, salt } = await hashPassword(password);
      const id = crypto.randomUUID();
      const name = "Callum Main";

      await insertUser({
        id,
        email: normalizedEmail,
        name,
        role: "ADMIN",
        password_hash: hash,
        salt,
        must_reset_password: 1,
        created_at: new Date().toISOString(),
      });

      const cookie = await createSessionCookie({
        id,
        email: normalizedEmail,
        name,
        role: "ADMIN",
        mustResetPassword: true,
      });

      return NextResponse.json(
        { success: true, role: "ADMIN", mustResetPassword: true },
        { status: 200, headers: { "Set-Cookie": cookie } }
      );
    }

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
