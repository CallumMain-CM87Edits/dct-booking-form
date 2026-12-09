import { NextResponse } from "next/server";
import { getCurrentUser, hashPassword, UserRole } from "@/lib/auth";
import { listAllUsers, insertUser, updateUserPassword, deleteUserById } from "@/lib/db";

export const runtime = "edge";

export async function GET() {
  const currentUser = await getCurrentUser();
  if (!currentUser || currentUser.role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden: Tier 1 Admin required" }, { status: 403 });
  }

  const users = await listAllUsers();
  return NextResponse.json({ users });
}

export async function POST(request: Request) {
  const currentUser = await getCurrentUser();
  if (!currentUser || currentUser.role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden: Tier 1 Admin required" }, { status: 403 });
  }

  const { email, name, role, temporaryPassword } = await request.json();
  if (!email || !name || !role || !temporaryPassword) {
    return NextResponse.json({ error: "All fields are required." }, { status: 400 });
  }

  if (temporaryPassword.length < 6) {
    return NextResponse.json({ error: "Temporary password must be at least 6 characters." }, { status: 400 });
  }

  const { hash, salt } = await hashPassword(temporaryPassword);

  try {
    await insertUser({
      id: crypto.randomUUID(),
      email: email.trim().toLowerCase(),
      name: name.trim(),
      role: role as UserRole,
      password_hash: hash,
      salt,
      must_reset_password: 1,
      created_at: new Date().toISOString(),
    });

    return NextResponse.json({ success: true }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "A user with that email already exists." }, { status: 409 });
  }
}

export async function PATCH(request: Request) {
  const currentUser = await getCurrentUser();
  if (!currentUser || currentUser.role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { userId, action, temporaryPassword } = await request.json();

  if (action === "DELETE") {
    if (userId === currentUser.id) {
      return NextResponse.json({ error: "You cannot delete your own account." }, { status: 400 });
    }
    await deleteUserById(userId);
    return NextResponse.json({ success: true });
  }

  if (action === "FORCE_RESET") {
    if (!temporaryPassword || temporaryPassword.length < 6) {
      return NextResponse.json({ error: "Enter a temporary password (min 6 chars)." }, { status: 400 });
    }
    const { hash, salt } = await hashPassword(temporaryPassword);
    await updateUserPassword(userId, hash, salt, 1);
    return NextResponse.json({ success: true });
  }

  return NextResponse.json({ error: "Invalid action." }, { status: 400 });
}
