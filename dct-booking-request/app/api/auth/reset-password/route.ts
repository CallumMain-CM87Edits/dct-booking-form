import { NextRequest, NextResponse } from "next/server";
import {
  getSessionUserFromRequest,
  hashPassword,
  createSessionCookie,
} from "@/lib/auth";
import { updateUserPassword } from "@/lib/db";

export const runtime = "edge";

export async function POST(request: NextRequest) {
  try {
    const user = await getSessionUserFromRequest(request);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const newPassword =
      typeof body.newPassword === "string" ? body.newPassword : "";

    if (newPassword.length < 8) {
      return NextResponse.json(
        { error: "New password must be at least 8 characters long." },
        { status: 400 }
      );
    }

    const hashed = await hashPassword(newPassword);
    await updateUserPassword(user.id, hashed, 0);

    const cookie = await createSessionCookie({
      ...user,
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
