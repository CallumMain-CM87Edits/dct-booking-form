import { getRequestContext } from "@cloudflare/next-on-pages";
import { UserRole } from "@/lib/auth";

export interface UserRecord {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  passwordHash: string;
  mustChangePassword: boolean;
  createdAt?: string;
}

export interface BookingRecord {
  id: string;
  reference: string;
  status: string;
  projectTitle: string;
  brand: string;
  projectType: string;
  date: string;
  endDate?: string | null;
  timeRange: string;
  location: string;
  isOnline?: boolean;
  photographerRequired: boolean;
  bookingDetails: string;
  requesterName: string;
  requesterEmail: string;
  decisionNotes?: string | null;
  assignedStaff?: string[];
  frameioUrl?: string | null;
  finalVideoUrl?: string | null;
  meetingLink?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results?: T[] }>;
  run(): Promise<{ success: boolean }>;
}

interface D1DatabaseLike {
  prepare(query: string): D1PreparedStatement;
}

export function getD1(): D1DatabaseLike {
  const ctx = getRequestContext();
  const env = ctx.env as Record<string, unknown>;
  const db = (env.DB || env.BOOKINGS_DB || env.DCT_BOOKINGS_DB) as D1DatabaseLike | undefined;
  if (!db) {
    throw new Error("D1 database binding (DB) not found in Cloudflare environment.");
  }
  return db;
}

function mapUserRow(row: Record<string, unknown>): UserRecord {
  return {
    id: String(row.id ?? ""),
    email: String(row.email ?? ""),
    name: String(row.name ?? ""),
    role: (String(row.role ?? "REQUESTER").toUpperCase() as UserRole),
    passwordHash: String(row.password_hash ?? row.passwordHash ?? ""),
    mustChangePassword: Boolean(Number(row.must_change_password ?? row.mustChangePassword ?? 0)),
    createdAt: row.created_at ? String(row.created_at) : undefined,
  };
}

function parseAssignedStaff(raw: unknown): string[] {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw.map(String);
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.map(String) : [];
    } catch {
      return raw
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
    }
  }
  return [];
}

function mapBookingRow(row: Record<string, unknown>): BookingRecord {
  return {
    id: String(row.id ?? row.reference ?? ""),
    reference: String(row.reference ?? row.id ?? ""),
    status: String(row.status ?? "Pending"),
    projectTitle: String(row.project_title ?? row.projectTitle ?? ""),
    brand: String(row.brand ?? "Energy Voice"),
    projectType: String(row.project_type ?? row.projectType ?? "Interview / Talking Head"),
    date: String(row.date ?? row.shoot_date ?? ""),
    endDate: row.end_date || row.endDate ? String(row.end_date ?? row.endDate) : null,
    timeRange: String(row.time_range ?? row.timeRange ?? "09:00 - 17:00"),
    location: String(row.location ?? ""),
    isOnline: Boolean(Number(row.is_online ?? row.isOnline ?? 0)),
    photographerRequired: Boolean(Number(row.photographer_required ?? row.photographerRequired ?? 0)),
    bookingDetails: String(row.booking_details ?? row.bookingDetails ?? ""),
    requesterName: String(row.requester_name ?? row.requesterName ?? ""),
    requesterEmail: String(row.requester_email ?? row.requesterEmail ?? ""),
    decisionNotes: row.decision_notes || row.decisionNotes ? String(row.decision_notes ?? row.decisionNotes) : null,
    assignedStaff: parseAssignedStaff(row.assigned_staff ?? row.assignedStaff),
    frameioUrl: row.frameio_url || row.frameioUrl ? String(row.frameio_url ?? row.frameioUrl) : null,
    finalVideoUrl: row.final_video_url || row.finalVideoUrl ? String(row.final_video_url ?? row.finalVideoUrl) : null,
    meetingLink: row.meeting_link || row.meetingLink ? String(row.meeting_link ?? row.meetingLink) : null,
    createdAt: row.created_at ? String(row.created_at) : undefined,
    updatedAt: row.updated_at ? String(row.updated_at) : undefined,
  };
}

// --- User Queries ---

export async function findUserByEmail(email: string): Promise<UserRecord | null> {
  const db = getD1();
  const row = await db
    .prepare("SELECT * FROM users WHERE LOWER(email) = LOWER(?) LIMIT 1")
    .bind(email.trim())
    .first();
  return row ? mapUserRow(row) : null;
}

export async function findUserById(id: string): Promise<UserRecord | null> {
  const db = getD1();
  const row = await db.prepare("SELECT * FROM users WHERE id = ? LIMIT 1").bind(id).first();
  return row ? mapUserRow(row) : null;
}

export async function listAllUsers(): Promise<UserRecord[]> {
  const db = getD1();
  const res = await db.prepare("SELECT * FROM users ORDER BY name ASC").all();
  return (res.results ?? []).map(mapUserRow);
}

export async function insertUser(user: {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  passwordHash: string;
  mustChangePassword?: boolean;
}): Promise<void> {
  const db = getD1();
  await db
    .prepare(
      `INSERT INTO users (id, email, name, role, password_hash, must_change_password, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      user.id,
      user.email.trim().toLowerCase(),
      user.name.trim(),
      user.role,
      user.passwordHash,
      user.mustChangePassword ? 1 : 0,
      new Date().toISOString()
    )
    .run();
}

export async function updateUserPassword(
  userId: string,
  passwordHash: string,
  mustChangePassword = false
): Promise<void> {
  const db = getD1();
  await db
    .prepare("UPDATE users SET password_hash = ?, must_change_password = ? WHERE id = ?")
    .bind(passwordHash, mustChangePassword ? 1 : 0, userId)
    .run();
}

export async function deleteUserById(userId: string): Promise<void> {
  const db = getD1();
  await db.prepare("DELETE FROM users WHERE id = ?").bind(userId).run();
}

export async function listStaffUsers(): Promise<UserRecord[]> {
  const db = getD1();
  const res = await db
    .prepare("SELECT * FROM users WHERE role IN ('ADMIN', 'AV_STAFF') ORDER BY name ASC")
    .all();
  return (res.results ?? []).map(mapUserRow);
}

export async function listAdminEmails(): Promise<string[]> {
  const db = getD1();
  const res = await db
    .prepare("SELECT email FROM users WHERE role = 'ADMIN' AND email IS NOT NULL AND email != ''")
    .all<{ email: string }>();
  return Array.from(
    new Set((res.results ?? []).map((r) => String(r.email).trim().toLowerCase()).filter(Boolean))
  );
}

export async function findPhotographerEmailByName(name: string): Promise<string | null> {
  const db = getD1();
  const row = await db
    .prepare(
      `SELECT email FROM users
       WHERE (LOWER(name) = LOWER(?) OR LOWER(email) LIKE 'econroy@%')
         AND email IS NOT NULL AND email != ''
       LIMIT 1`
    )
    .bind(name.trim())
    .first<{ email: string }>();
  return row?.email ? String(row.email).trim().toLowerCase() : null;
}

// --- Booking Queries ---

export async function listBookings(): Promise<BookingRecord[]> {
  const db = getD1();
  const res = await db.prepare("SELECT * FROM bookings ORDER BY date ASC, created_at DESC").all();
  return (res.results ?? []).map(mapBookingRow);
}

export async function findBookingByRef(refOrId: string): Promise<BookingRecord | null> {
  const db = getD1();
  const row = await db
    .prepare("SELECT * FROM bookings WHERE reference = ? OR id = ? LIMIT 1")
    .bind(refOrId, refOrId)
    .first();
  return row ? mapBookingRow(row) : null;
}

export async function insertBooking(booking: {
  id: string;
  reference: string;
  status: string;
  projectTitle: string;
  brand: string;
  projectType: string;
  date: string;
  endDate?: string | null;
  timeRange: string;
  location: string;
  isOnline?: boolean;
  photographerRequired: boolean;
  bookingDetails: string;
  requesterName: string;
  requesterEmail: string;
}): Promise<BookingRecord> {
  const db = getD1();
  const now = new Date().toISOString();
  await db
    .prepare(
      `INSERT INTO bookings (
        id, reference, status, project_title, brand, project_type,
        date, end_date, time_range, location, is_online, photographer_required,
        booking_details, requester_name, requester_email, assigned_staff, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      booking.id,
      booking.reference,
      booking.status,
      booking.projectTitle,
      booking.brand,
      booking.projectType,
      booking.date,
      booking.endDate ?? null,
      booking.timeRange,
      booking.location,
      booking.isOnline ? 1 : 0,
      booking.photographerRequired ? 1 : 0,
      booking.bookingDetails,
      booking.requesterName,
      booking.requesterEmail,
      JSON.stringify([]),
      now,
      now
    )
    .run();

  const saved = await findBookingByRef(booking.reference);
  if (!saved) {
    throw new Error("Booking was inserted but could not be retrieved.");
  }
  return saved;
}

export async function updateBookingDecision(
  refOrId: string,
  status: string,
  decisionNotes: string | null
): Promise<BookingRecord | null> {
  const db = getD1();
  await db
    .prepare("UPDATE bookings SET status = ?, decision_notes = ?, updated_at = ? WHERE reference = ? OR id = ?")
    .bind(status, decisionNotes, new Date().toISOString(), refOrId, refOrId)
    .run();
  return findBookingByRef(refOrId);
}

export async function updateBookingAssignedStaff(
  refOrId: string,
  assignedStaff: string[]
): Promise<BookingRecord | null> {
  const db = getD1();
  await db
    .prepare("UPDATE bookings SET assigned_staff = ?, updated_at = ? WHERE reference = ? OR id = ?")
    .bind(JSON.stringify(assignedStaff), new Date().toISOString(), refOrId, refOrId)
    .run();
  return findBookingByRef(refOrId);
}

export async function updateBookingDeliverableLinks(
  refOrId: string,
  links: { frameioUrl?: string | null; finalVideoUrl?: string | null; meetingLink?: string | null }
): Promise<BookingRecord | null> {
  const db = getD1();
  await db
    .prepare(
      `UPDATE bookings
       SET frameio_url = COALESCE(?, frameio_url),
           final_video_url = COALESCE(?, final_video_url),
           meeting_link = COALESCE(?, meeting_link),
           updated_at = ?
       WHERE reference = ? OR id = ?`
    )
    .bind(
      links.frameioUrl ?? null,
      links.finalVideoUrl ?? null,
      links.meetingLink ?? null,
      new Date().toISOString(),
      refOrId,
      refOrId
    )
    .run();
  return findBookingByRef(refOrId);
}

export const updateBookingDeliverablesAndMeeting = updateBookingDeliverableLinks;

export async function updateBookingDetailsByUser(
  refOrId: string,
  updates: {
    projectTitle?: string;
    brand?: string;
    projectType?: string;
    date?: string;
    endDate?: string | null;
    timeRange?: string;
    location?: string;
    isOnline?: boolean;
    photographerRequired?: boolean;
    bookingDetails?: string;
  }
): Promise<BookingRecord | null> {
  const existing = await findBookingByRef(refOrId);
  if (!existing) return null;

  const db = getD1();
  await db
    .prepare(
      `UPDATE bookings
       SET project_title = ?,
           brand = ?,
           project_type = ?,
           date = ?,
           end_date = ?,
           time_range = ?,
           location = ?,
           is_online = ?,
           photographer_required = ?,
           booking_details = ?,
           status = 'Pending',
           updated_at = ?
       WHERE reference = ? OR id = ?`
    )
    .bind(
      updates.projectTitle ?? existing.projectTitle,
      updates.brand ?? existing.brand,
      updates.projectType ?? existing.projectType,
      updates.date ?? existing.date,
      updates.endDate !== undefined ? updates.endDate : existing.endDate ?? null,
      updates.timeRange ?? existing.timeRange,
      updates.location ?? existing.location,
      updates.isOnline !== undefined ? (updates.isOnline ? 1 : 0) : existing.isOnline ? 1 : 0,
      updates.photographerRequired !== undefined
        ? updates.photographerRequired
          ? 1
          : 0
        : existing.photographerRequired
        ? 1
        : 0,
      updates.bookingDetails ?? existing.bookingDetails,
      new Date().toISOString(),
      refOrId,
      refOrId
    )
    .run();

  return findBookingByRef(refOrId);
}
