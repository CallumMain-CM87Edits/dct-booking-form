import { NextRequest, NextResponse } from "next/server";
import { getSessionUserFromRequest, hashPassword, UserRole } from "@/lib/auth";
import { readJsonBody } from "@/lib/http-json";
import {
  listAllUsers,
  insertUser,
  deleteUserById,
  findUserByEmail,
  updateUserRole,
} from "@/lib/db";

export const runtime = "edge";

const VALID_ROLES: UserRole[] = ["ADMIN", "AV_STAFF", "BOOKING", "EDITORIAL"];

interface CreateUserBody extends Record<string, unknown> {
  email?: unknown;
  name?: unknown;
  role?: unknown;
  temporaryPassword?: unknown;
  password?: unknown;
}

interface PatchUserBody extends Record<string, unknown> {
  userId?: unknown;
  id?: unknown;
  role?: unknown;
}

export async function GET(request: NextRequest) {
  try {
    const user = await getSessionUserFromRequest(request);
    if (!user || user.role !== "ADMIN") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const users = await listAllUsers();
    return NextResponse.json({ users, currentUser: user }, { status: 200 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to load users.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await getSessionUserFromRequest(request);
    if (!user || user.role !== "ADMIN") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = (await readJsonBody<CreateUserBody>(request)) || {};
    const email =
      typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const role = body.role as UserRole;
    const temporaryPassword =
      typeof body.temporaryPassword === "string"
        ? body.temporaryPassword
        : typeof body.password === "string"
        ? body.password
        : "";

    if (
      !email ||
      !name ||
      !VALID_ROLES.includes(role) ||
      temporaryPassword.length < 8
    ) {
      return NextResponse.json(
        {
          error:
            "Name, valid email, role, and a temporary password (min 8 chars) are required.",
        },
        { status: 400 }
      );
    }

    const existing = await findUserByEmail(email);
    if (existing) {
      return NextResponse.json(
        { error: "A user with that email already exists." },
        { status: 409 }
      );
    }
    const { passwordHash, salt } = await hashPassword(temporaryPassword);
    const created = await insertUser({
      email,
      name,
      role,
      passwordHash,
      salt,
      mustChangePassword: 1,
    });

    return NextResponse.json({ user: created }, { status: 201 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to create user.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const user = await getSessionUserFromRequest(request);
    if (!user || user.role !== "ADMIN") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = (await readJsonBody<PatchUserBody>(request)) || {};
    const targetUserId =
      typeof body.userId === "string" && body.userId.trim()
        ? body.userId.trim()
        : typeof body.id === "string" && body.id.trim()
        ? body.id.trim()
        : "";
    const nextRole = body.role as UserRole;

    if (!targetUserId || !VALID_ROLES.includes(nextRole)) {
      return NextResponse.json(
        {
          error:
            "A valid userId and role ('ADMIN', 'AV_STAFF', 'BOOKING', or 'EDITORIAL') are required.",
        },
        { status: 400 }
      );
    }

    if (targetUserId === user.id) {
      return NextResponse.json(
        { error: "You cannot change your own role group from this screen." },
        { status: 400 }
      );
    }

    const updated = await updateUserRole(targetUserId, nextRole);
    if (!updated) {
      return NextResponse.json(
        { error: "Failed to update user role." },
        { status: 500 }
      );
    }

    const users = await listAllUsers();
    const updatedUser = users.find((u) => u.id === targetUserId) || null;
    return NextResponse.json({ user: updatedUser, users }, { status: 200 });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Failed to update user role.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const user = await getSessionUserFromRequest(request);
    if (!user || user.role !== "ADMIN") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const id = (
      searchParams.get("id") ||
      searchParams.get("userId") ||
      ""
    ).trim();
    if (!id) {
      return NextResponse.json({ error: "User id is required." }, { status: 400 });
    }
    if (id === user.id) {
      return NextResponse.json(
        { error: "You cannot delete your own account." },
        { status: 400 }
      );
    }

    await deleteUserById(id);
    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to delete user.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
