import { NextResponse } from "next/server";
import { getCurrentUser, hashPassword, createSessionCookie } from "@/lib/auth";
import { updateUserPassword } from "@/lib/db";

export const runtime = "edge";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { newPassword } = await request.json();
  if (!newPassword || newPassword.length < 8) {
    return NextResponse.json(
      { error: "New password must be at least 8 characters long." },
      { status: 400 }
    );
  }

  const { hash, salt } = await hashPassword(newPassword);
  await updateUserPassword(user.id, hash, salt, 0);

  const updatedSession = { ...user, mustResetPassword: false };
  const cookie = await createSessionCookie(updatedSession);

  return NextResponse.json(
    { success: true },
    { status: 200, headers: { "Set-Cookie": cookie } }
  );
}
