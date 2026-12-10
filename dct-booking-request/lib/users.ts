import { getD1 } from "./db";
import { UserRole } from "./auth";
import { AssignedStaffMember } from "@/types/booking";

export interface UserRecord {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  must_change_password: number;
  created_at: string;
}

export async function listUsers(): Promise<UserRecord[]> {
  const db = getD1();
  const { results } = await db
    .prepare(
      "SELECT id, email, name, role, must_change_password, created_at FROM users ORDER BY created_at ASC"
    )
    .all<UserRecord>();
  return results;
}

export async function listStaffUsers(): Promise<AssignedStaffMember[]> {
  const db = getD1();
  const { results } = await db
    .prepare(
      "SELECT id, name, email FROM users WHERE role IN ('ADMIN', 'AV_STAFF') ORDER BY name ASC"
    )
    .all<AssignedStaffMember>();
  return results;
}

export async function listAdminEmails(): Promise<string[]> {
  const db = getD1();
  const { results } = await db
    .prepare("SELECT email FROM users WHERE role = 'ADMIN' ORDER BY name ASC")
    .all<{ email: string }>();
  return results
    .map((r) => r.email?.trim().toLowerCase())
    .filter((e): e is string => Boolean(e));
}

export async function findPhotographerEmailByName(
  fullName: string = "Eve Conroy"
): Promise<string | null> {
  const db = getD1();
  const row = await db
    .prepare(
      `SELECT email FROM users
       WHERE LOWER(TRIM(name)) = LOWER(TRIM(?))
          OR LOWER(TRIM(email)) LIKE 'econroy@%'
       LIMIT 1`
    )
    .bind(fullName)
    .first<{ email: string }>();
  return row?.email ? row.email.trim().toLowerCase() : null;
}

export async function createUserAccount(params: {
  email: string;
  name: string;
  role: UserRole;
  passwordHash: string;
}): Promise<UserRecord> {
  const db = getD1();
  const id = crypto.randomUUID();
  const normalizedEmail = params.email.trim().toLowerCase();
  const createdAt = new Date().toISOString();

  await db
    .prepare(
      "INSERT INTO users (id, email, name, role, password_hash, must_change_password, created_at) VALUES (?, ?, ?, ?, ?, 1, ?)"
    )
    .bind(id, normalizedEmail, params.name.trim(), params.role, params.passwordHash, createdAt)
    .run();

  return {
    id,
    email: normalizedEmail,
    name: params.name.trim(),
    role: params.role,
    must_change_password: 1,
    created_at: createdAt,
  };
}

export async function resetUserPassword(
  userId: string,
  newPasswordHash: string,
  requireChangeOnNextLogin: boolean
): Promise<boolean> {
  const db = getD1();
  const res = await db
    .prepare(
      "UPDATE users SET password_hash = ?, must_change_password = ? WHERE id = ?"
    )
    .bind(newPasswordHash, requireChangeOnNextLogin ? 1 : 0, userId)
    .run();
  return res.success;
}

export async function deleteUserAccount(userId: string): Promise<boolean> {
  const db = getD1();
  const res = await db.prepare("DELETE FROM users WHERE id = ?").bind(userId).run();
  return res.success;
}
