import { NextRequest, NextResponse } from "next/server";
import { getSessionUserFromRequest, hashPassword, UserRole } from "@/lib/auth";
import { readJsonBody } from "@/lib/http-json";
import {
  listAllUsers,
  insertUser,
  deleteUserById,
  updateUserPassword,
  updateUserRole,
  findUserByEmail,
  findUserById,
} from "@/lib/db";

export const runtime = "edge";

const VALID_ROLES: UserRole[] = ["ADMIN", "AV_STAFF", "BOOKING"];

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

    const body = (await readJsonBody<{ email?: unknown; name?: unknown; role?: unknown; temporaryPassword?: unknown; password?: unknown }>(request)) || {};
    const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
    const name = typeof body?.name === "string" ? body.name.trim() : "";
    const role = body?.role as UserRole;
    const temporaryPassword =
      typeof body?.temporaryPassword === "string"
        ? body.temporaryPassword
        : typeof body?.password === "string"
        ? body.password
        : "";

    if (!email || !name || !VALID_ROLES.includes(role) || temporaryPassword.length < 8) {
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

    const passwordHash = await hashPassword(temporaryPassword);
    const created = await insertUser({
      email,
      name,
      role,
      passwordHash,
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

    const body =
      (await readJsonBody<{
        userId?: unknown;
        role?: unknown;
        newPassword?: unknown;
      }>(request)) || {};
    const userId = typeof body?.userId === "string" ? body.userId.trim() : "";
    const nextRole =
      typeof body?.role === "string"
        ? (body.role.trim().toUpperCase() as UserRole)
        : undefined;
    const newPassword =
      typeof body?.newPassword === "string" ? body.newPassword : "";

    if (!userId) {
      return NextResponse.json(
        { error: "User ID is required." },
        { status: 400 }
      );
    }

    const target = await findUserById(userId);
    if (!target) {
      return NextResponse.json({ error: "User not found." }, { status: 404 });
    }

    if (nextRole !== undefined) {
      if (!VALID_ROLES.includes(nextRole)) {
        return NextResponse.json(
          { error: "Role must be one of ADMIN, AV_STAFF, or BOOKING." },
          { status: 400 }
        );
      }
      if (userId === user.id && nextRole !== "ADMIN") {
        return NextResponse.json(
          { error: "You cannot demote your own active ADMIN account." },
          { status: 400 }
        );
      }
      await updateUserRole(userId, nextRole);
    }

    if (newPassword) {
      if (newPassword.length < 8) {
        return NextResponse.json(
          { error: "New password must be at least 8 characters." },
          { status: 400 }
        );
      }
      const passwordHash = await hashPassword(newPassword);
      await updateUserPassword(userId, passwordHash, 1);
    }

    if (nextRole === undefined && !newPassword) {
      return NextResponse.json(
        { error: "No valid update fields provided." },
        { status: 400 }
      );
    }

    const users = await listAllUsers();
    const updatedUser = users.find((u) => u.id === userId) || null;
    return NextResponse.json({ success: true, user: updatedUser, users }, { status: 200 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to update user.";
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
    const userId = searchParams.get("id") || "";

    if (!userId) {
      return NextResponse.json({ error: "User ID is required." }, { status: 400 });
    }
    if (userId === user.id) {
      return NextResponse.json(
        { error: "You cannot delete your own active admin account." },
        { status: 400 }
      );
    }

    await deleteUserById(userId);
    return NextResponse.json({ success: true }, { status: 200 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to delete user.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
