import { BookingSubmissionResult, BookingStatus } from "@/types/booking";
import { UserRole } from "@/lib/auth";

export interface DbUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  password_hash: string;
  salt: string;
  must_reset_password: number;
  created_at: string;
}

interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  run(): Promise<unknown>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  first<T = Record<string, unknown>>(): Promise<T | null>;
}

interface D1Database {
  prepare(query: string): D1PreparedStatement;
}

const memoryBookings: BookingSubmissionResult[] = [];
const memoryUsers: DbUser[] = [];

export function getD1(): D1Database | null {
  try {
    const envDb = (process.env as unknown as { DB?: D1Database }).DB;
    if (envDb && typeof envDb.prepare === "function") {
      return envDb;
    }
    const globalDb = (globalThis as unknown as { DB?: D1Database }).DB;
    if (globalDb && typeof globalDb.prepare === "function") {
      return globalDb;
    }
    return null;
  } catch {
    return null;
  }
}

// --- User Operations ---
export async function getUserCount(): Promise<number> {
  const db = getD1();
  if (db) {
    const res = await db.prepare("SELECT COUNT(*) as total FROM users").first<{ total: number }>();
    return Number(res?.total ?? 0);
  }
  return memoryUsers.length;
}

export async function findUserByEmail(email: string): Promise<DbUser | null> {
  const normalized = email.trim().toLowerCase();
  const db = getD1();
  if (db) {
    return await db.prepare("SELECT * FROM users WHERE email = ?").bind(normalized).first<DbUser>();
  }
  return memoryUsers.find((u) => u.email === normalized) ?? null;
}

export async function insertUser(user: DbUser): Promise<void> {
  const db = getD1();
  if (db) {
    await db
      .prepare(
        "INSERT INTO users (id, email, name, role, password_hash, salt, must_reset_password, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
      )
      .bind(
        user.id,
        user.email,
        user.name,
        user.role,
        user.password_hash,
        user.salt,
        user.must_reset_password,
        user.created_at
      )
      .run();
    return;
  }
  memoryUsers.unshift(user);
}

export async function listAllUsers(): Promise<Omit<DbUser, "password_hash" | "salt">[]> {
  const db = getD1();
  if (db) {
    const { results } = await db
      .prepare("SELECT id, email, name, role, must_reset_password, created_at FROM users ORDER BY created_at DESC")
      .all<Omit<DbUser, "password_hash" | "salt">>();
    return results;
  }
  return memoryUsers.map(({ password_hash, salt, ...rest }) => rest);
}

export async function updateUserPassword(
  userId: string,
  hash: string,
  salt: string,
  mustReset: number
): Promise<void> {
  const db = getD1();
  if (db) {
    await db
      .prepare("UPDATE users SET password_hash = ?, salt = ?, must_reset_password = ? WHERE id = ?")
      .bind(hash, salt, mustReset, userId)
      .run();
    return;
  }
  const target = memoryUsers.find((u) => u.id === userId);
  if (target) {
    target.password_hash = hash;
    target.salt = salt;
    target.must_reset_password = mustReset;
  }
}

export async function deleteUserById(userId: string): Promise<void> {
  const db = getD1();
  if (db) {
    await db.prepare("DELETE FROM users WHERE id = ?").bind(userId).run();
    return;
  }
  const idx = memoryUsers.findIndex((u) => u.id === userId);
  if (idx !== -1) memoryUsers.splice(idx, 1);
}

// --- Booking Operations ---
export async function saveBooking(record: BookingSubmissionResult): Promise<void> {
  const db = getD1();
  if (db) {
    await db
      .prepare(
        `INSERT INTO bookings (
          reference, status, classification, brand, booking_type, date, time_range,
          booking_details, requester_name, requester_email, created_by_email, location_mode,
          location_address, photographer_required, additional_staff, notes, admin_notes, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        record.reference,
        record.status,
        record.classification,
        record.brand,
        record.bookingType,
        record.date,
        record.timeRange,
        record.bookingDetails,
        record.requesterName,
        record.requesterEmail,
        record.createdByEmail ?? record.requesterEmail,
        record.locationMode,
        record.locationAddress ?? null,
        record.photographerRequired ? 1 : 0,
        JSON.stringify(record.additionalStaff),
        record.notes ?? null,
        record.adminNotes ?? null,
        record.createdAt
      )
      .run();
    return;
  }

  memoryBookings.unshift(record);
}

export async function listBookings(): Promise<BookingSubmissionResult[]> {
  const db = getD1();
  if (db) {
    const { results } = await db
      .prepare(`SELECT * FROM bookings ORDER BY created_at DESC`)
      .all<Record<string, unknown>>();

    return results.map((row) => ({
      reference: String(row.reference),
      status: (row.status as BookingStatus) || "Pending",
      classification: row.classification as BookingSubmissionResult["classification"],
      brand: row.brand as BookingSubmissionResult["brand"],
      bookingType: row.booking_type as BookingSubmissionResult["bookingType"],
      date: String(row.date),
      timeRange: String(row.time_range),
      bookingDetails: String(row.booking_details),
      requesterName: String(row.requester_name),
      requesterEmail: String(row.requester_email),
      createdByEmail: row.created_by_email ? String(row.created_by_email) : String(row.requester_email),
      locationMode: row.location_mode as BookingSubmissionResult["locationMode"],
      locationAddress: row.location_address ? String(row.location_address) : undefined,
      photographerRequired: Boolean(row.photographer_required),
      additionalStaff: JSON.parse(String(row.additional_staff || "[]")),
      notes: row.notes ? String(row.notes) : undefined,
      adminNotes: row.admin_notes ? String(row.admin_notes) : undefined,
      createdAt: String(row.created_at),
    }));
  }

  return [...memoryBookings];
}

export async function findBookingByRef(reference: string): Promise<BookingSubmissionResult | null> {
  const all = await listBookings();
  return all.find((b) => b.reference === reference) ?? null;
}

export async function updateBookingDecision(
  reference: string,
  status: BookingStatus,
  adminNotes?: string
): Promise<boolean> {
  const db = getD1();
  if (db) {
    await db
      .prepare(`UPDATE bookings SET status = ?, admin_notes = ? WHERE reference = ?`)
      .bind(status, adminNotes ?? null, reference)
      .run();
    return true;
  }

  const item = memoryBookings.find((b) => b.reference === reference);
  if (!item) return false;
  item.status = status;
  item.adminNotes = adminNotes;
  return true;
}

export async function resubmitAmendedBooking(
  reference: string,
  updates: {
    bookingDetails: string;
    date: string;
    timeRange: string;
    notes?: string;
  }
): Promise<boolean> {
  const db = getD1();
  if (db) {
    await db
      .prepare(
        `UPDATE bookings SET booking_details = ?, date = ?, time_range = ?, notes = ?, status = 'Pending' WHERE reference = ?`
      )
      .bind(updates.bookingDetails, updates.date, updates.timeRange, updates.notes ?? null, reference)
      .run();
    return true;
  }

  const item = memoryBookings.find((b) => b.reference === reference);
  if (!item) return false;
  item.bookingDetails = updates.bookingDetails;
  item.date = updates.date;
  item.timeRange = updates.timeRange;
  item.notes = updates.notes;
  item.status = "Pending";
  return true;
}
