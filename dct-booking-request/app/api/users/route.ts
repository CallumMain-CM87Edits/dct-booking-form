import { NextRequest, NextResponse } from "next/server";
import {
  generateSaltHex,
  getSessionUserFromRequest,
  hashPassword,
  UserRole,
} from "@/lib/auth";
import {
  createUser,
  deleteUserById,
  findUserByEmail,
  listUsers,
  updateUserRole,
} from "@/lib/db";
import { readJsonBody } from "@/lib/http-json";

export const runtime = "edge";

const VALID_ROLES: UserRole[] = ["ADMIN", "AV_STAFF", "BOOKING", "EDITORIAL"];

interface CreateUserBody {
  email?: unknown;
  name?: unknown;
  role?: unknown;
  password?: unknown;
}

interface PatchUserBody {
  userId?: unknown;
  role?: unknown;
}

export async function GET(request: NextRequest) {
  const actor = await getSessionUserFromRequest(request);
  if (!actor || actor.role !== "ADMIN") {
    return NextResponse.json({ error: "Admin access required." }, { status: 403 });
  }

  try {
    const users = await listUsers();
    return NextResponse.json({ users }, { status: 200 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to load users.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const actor = await getSessionUserFromRequest(request);
  if (!actor || actor.role !== "ADMIN") {
    return NextResponse.json({ error: "Admin access required." }, { status: 403 });
  }

  try {
    const body = (await readJsonBody<CreateUserBody>(request)) || {};
    const email =
      typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const role =
      typeof body.role === "string" ? (body.role.trim() as UserRole) : "BOOKING";
    const password = typeof body.password === "string" ? body.password : "";

    if (!email || !name || !password) {
      return NextResponse.json(
        { error: "Name, email, and initial password are required." },
        { status: 400 }
      );
    }

    if (!VALID_ROLES.includes(role)) {
      return NextResponse.json({ error: "Invalid user role." }, { status: 400 });
    }

    if (password.length < 8) {
      return NextResponse.json(
        { error: "Initial password must be at least 8 characters." },
        { status: 400 }
      );
    }

    const existing = await findUserByEmail(email);
    if (existing) {
      return NextResponse.json(
        { error: "A user with this email already exists." },
        { status: 409 }
      );
    }

    const salt = generateSaltHex(16);
    const passwordHash = await hashPassword(password, salt);

    const created = await createUser({
      email,
      name,
      role,
      passwordHash,
      salt,
      mustResetPassword: true,
    });

    return NextResponse.json({ user: created }, { status: 201 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to create user.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  const actor = await getSessionUserFromRequest(request);
  if (!actor || actor.role !== "ADMIN") {
    return NextResponse.json({ error: "Admin access required." }, { status: 403 });
  }

  try {
    const body = (await readJsonBody<PatchUserBody>(request)) || {};
    const userId = typeof body.userId === "string" ? body.userId.trim() : "";
    const role =
      typeof body.role === "string" ? (body.role.trim() as UserRole) : null;

    if (!userId || !role || !VALID_ROLES.includes(role)) {
      return NextResponse.json(
        { error: "Valid userId and role are required." },
        { status: 400 }
      );
    }

    if (userId === actor.id && role !== "ADMIN") {
      return NextResponse.json(
        { error: "You cannot remove your own ADMIN role." },
        { status: 400 }
      );
    }

    await updateUserRole(userId, role);
    const users = await listUsers();
    return NextResponse.json({ users }, { status: 200 });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Failed to update user role.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  const actor = await getSessionUserFromRequest(request);
  if (!actor || actor.role !== "ADMIN") {
    return NextResponse.json({ error: "Admin access required." }, { status: 403 });
  }

  try {
    const { searchParams } = new URL(request.url);
    const userId = (searchParams.get("userId") || "").trim();
    if (!userId) {
      return NextResponse.json({ error: "userId is required." }, { status: 400 });
    }
    if (userId === actor.id) {
      return NextResponse.json(
        { error: "You cannot delete your own account." },
        { status: 400 }
      );
    }

    await deleteUserById(userId);
    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to delete user.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
