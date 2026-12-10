import { getRequestContext } from "@cloudflare/next-on-pages";
import {
  BookingSubmissionResult,
  BookingStatus,
  AssignedStaffMember,
} from "@/types/booking";
import { UserRole } from "./auth";

export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  run(): Promise<{ success: boolean }>;
}

export interface D1Database {
  prepare(query: string): D1PreparedStatement;
  batch<T = unknown>(statements: D1PreparedStatement[]): Promise<T[]>;
}

export interface DbUserRecord {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  password_hash: string;
  salt?: string;
  must_change_password?: number;
  created_at: string;
}

export function getD1(): D1Database {
  const ctx = getRequestContext();
  const env = ctx.env as { DB?: D1Database };
  if (!env?.DB) {
    throw new Error("Cloudflare D1 binding 'DB' is not configured.");
  }
  return env.DB;
}

function extractSaltFromHash(passwordHash: string): string {
  if (passwordHash.startsWith("pbkdf2$")) {
    const parts = passwordHash.split("$");
    if (parts.length === 4 && parts[2]) return parts[2];
    if (parts.length === 3 && parts[1]) return parts[1];
  }
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function normalizeAdditionalStaffFromDb(val?: string | null): string | undefined {
  if (!val) return undefined;
  const trimmed = val.trim();
  if (!trimmed || trimmed === "[]") return undefined;
  if (trimmed.startsWith("[")) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        const joined = parsed
          .map((v) => String(v).trim())
          .filter(Boolean)
          .join(", ");
        return joined || undefined;
      }
    } catch {
      // Fall through to raw string
    }
  }
  return trimmed;
}

export async function findUserByEmail(
  email: string
): Promise<DbUserRecord | null> {
  const db = getD1();
  const normalized = email.trim().toLowerCase();
  const row = await db
    .prepare("SELECT * FROM users WHERE LOWER(TRIM(email)) = ? LIMIT 1")
    .bind(normalized)
    .first<DbUserRecord>();
  return row || null;
}

export async function findUserById(id: string): Promise<DbUserRecord | null> {
  const db = getD1();
  const row = await db
    .prepare("SELECT * FROM users WHERE id = ? LIMIT 1")
    .bind(id)
    .first<DbUserRecord>();
  return row || null;
}

export async function listAllUsers(): Promise<
  Omit<DbUserRecord, "password_hash" | "salt">[]
> {
  const db = getD1();
  try {
    const { results } = await db
      .prepare(
        "SELECT id, email, name, role, must_change_password, created_at FROM users ORDER BY created_at ASC"
      )
      .all<Omit<DbUserRecord, "password_hash" | "salt">>();
    return results;
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (!msg.includes("must_change_password")) throw err;

    const { results } = await db
      .prepare(
        "SELECT id, email, name, role, created_at FROM users ORDER BY created_at ASC"
      )
      .all<Omit<DbUserRecord, "password_hash" | "salt" | "must_change_password">>();
    return results.map((u) => ({ ...u, must_change_password: 0 }));
  }
}

export async function insertUser(params: {
  id?: string;
  email: string;
  name: string;
  role: UserRole;
  passwordHash: string;
  salt?: string;
  mustChangePassword?: boolean | number;
}): Promise<Omit<DbUserRecord, "password_hash" | "salt">> {
  const db = getD1();
  const id = params.id || crypto.randomUUID();
  const normalizedEmail = params.email.trim().toLowerCase();
  const saltValue = params.salt || extractSaltFromHash(params.passwordHash);
  const mustChange =
    params.mustChangePassword === undefined
      ? 1
      : params.mustChangePassword
      ? 1
      : 0;
  const createdAt = new Date().toISOString();

  try {
    await db
      .prepare(
        "INSERT INTO users (id, email, name, role, password_hash, salt, must_change_password, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
      )
      .bind(
        id,
        normalizedEmail,
        params.name.trim(),
        params.role,
        params.passwordHash,
        saltValue,
        mustChange,
        createdAt
      )
      .run();
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (!msg.includes("must_change_password")) throw err;

    await db
      .prepare(
        "INSERT INTO users (id, email, name, role, password_hash, salt, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
      )
      .bind(
        id,
        normalizedEmail,
        params.name.trim(),
        params.role,
        params.passwordHash,
        saltValue,
        createdAt
      )
      .run();
  }

  return {
    id,
    email: normalizedEmail,
    name: params.name.trim(),
    role: params.role,
    must_change_password: mustChange,
    created_at: createdAt,
  };
}

export async function updateUserPassword(
  userIdOrEmail: string,
  newPasswordHash: string,
  mustChangePassword: boolean | number = 0
): Promise<boolean> {
  const db = getD1();
  const flag = mustChangePassword ? 1 : 0;
  const saltValue = extractSaltFromHash(newPasswordHash);

  try {
    const res = await db
      .prepare(
        "UPDATE users SET password_hash = ?, salt = ?, must_change_password = ? WHERE id = ? OR LOWER(TRIM(email)) = LOWER(TRIM(?))"
      )
      .bind(newPasswordHash, saltValue, flag, userIdOrEmail, userIdOrEmail)
      .run();
    return res.success;
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (!msg.includes("must_change_password")) throw err;

    const res = await db
      .prepare(
        "UPDATE users SET password_hash = ?, salt = ? WHERE id = ? OR LOWER(TRIM(email)) = LOWER(TRIM(?))"
      )
      .bind(newPasswordHash, saltValue, userIdOrEmail, userIdOrEmail)
      .run();
    return res.success;
  }
}

export async function deleteUserById(userId: string): Promise<boolean> {
  const db = getD1();
  const res = await db
    .prepare("DELETE FROM users WHERE id = ?")
    .bind(userId)
    .run();
  return res.success;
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

interface RawBookingRow {
  id: string;
  reference: string;
  status: BookingStatus;
  classification: string;
  requester_name: string;
  requester_email: string;
  brand: string;
  efwd_format?: string | null;
  booking_type: string;
  booking_details: string;
  deliverables?: string | null;
  date: string;
  end_date?: string | null;
  time_range: string;
  location_mode: string;
  location_address?: string | null;
  photographer_required: number;
  additional_staff?: string | null;
  assigned_staff?: string | null;
  staff_master_url?: string | null;
  frameio_url?: string | null;
  sharepoint_url?: string | null;
  meeting_transcript_url?: string | null;
  meeting_notes?: string | null;
  notes?: string | null;
  admin_notes?: string | null;
  created_by_email?: string | null;
  submitted_at: string;
}

function mapRowToBooking(row: RawBookingRow): BookingSubmissionResult {
  let assignedStaff: AssignedStaffMember[] = [];
  if (row.assigned_staff) {
    try {
      const parsed = JSON.parse(row.assigned_staff);
      if (Array.isArray(parsed)) assignedStaff = parsed;
    } catch {
      assignedStaff = [];
    }
  }

  return {
    id: row.id,
    reference: row.reference,
    status: row.status,
    classification: row.classification as BookingSubmissionResult["classification"],
    requesterName: row.requester_name,
    requesterEmail: row.requester_email,
    brand: row.brand as BookingSubmissionResult["brand"],
    efwdFormat: (row.efwd_format as BookingSubmissionResult["efwdFormat"]) || undefined,
    bookingType: row.booking_type,
    bookingDetails: row.booking_details,
    deliverables: row.deliverables || undefined,
    date: row.date,
    endDate: row.end_date || row.date,
    timeRange: row.time_range,
    locationMode: row.location_mode as BookingSubmissionResult["locationMode"],
    locationAddress: row.location_address || undefined,
    photographerRequired: Boolean(row.photographer_required),
    additionalStaff: normalizeAdditionalStaffFromDb(row.additional_staff),
    assignedStaff,
    staffMasterUrl: row.staff_master_url || undefined,
    frameioUrl: row.frameio_url || undefined,
    sharepointUrl: row.sharepoint_url || undefined,
    meetingTranscriptUrl: row.meeting_transcript_url || undefined,
    meetingNotes: row.meeting_notes || undefined,
    notes: row.notes || undefined,
    adminNotes: row.admin_notes || undefined,
    createdByEmail: row.created_by_email || undefined,
    submittedAt: row.submitted_at,
  };
}

export async function listBookings(): Promise<BookingSubmissionResult[]> {
  const db = getD1();
  const { results } = await db
    .prepare("SELECT * FROM bookings ORDER BY date ASC, submitted_at DESC")
    .all<RawBookingRow>();
  return results.map(mapRowToBooking);
}

export async function findBookingByRef(
  reference: string
): Promise<BookingSubmissionResult | null> {
  const db = getD1();
  const row = await db
    .prepare("SELECT * FROM bookings WHERE reference = ? LIMIT 1")
    .bind(reference)
    .first<RawBookingRow>();
  return row ? mapRowToBooking(row) : null;
}

export function buildInsertBookingStatement(
  db: D1Database,
  record: BookingSubmissionResult
): D1PreparedStatement {
  const additionalStaffText = Array.isArray(record.additionalStaff)
    ? record.additionalStaff.filter(Boolean).join(", ") || null
    : record.additionalStaff || null;

  return db
    .prepare(
      `INSERT INTO bookings (
        id, reference, status, classification, requester_name, requester_email,
        brand, efwd_format, booking_type, booking_details, deliverables,
        date, end_date, time_range, location_mode, location_address,
        photographer_required, additional_staff, assigned_staff,
        staff_master_url, frameio_url, sharepoint_url,
        meeting_transcript_url, meeting_notes, notes, admin_notes,
        created_by_email, submitted_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      record.id,
      record.reference,
      record.status,
      record.classification,
      record.requesterName,
      record.requesterEmail,
      record.brand,
      record.efwdFormat || null,
      record.bookingType,
      record.bookingDetails,
      record.deliverables || null,
      record.date,
      record.endDate || record.date,
      record.timeRange,
      record.locationMode,
      record.locationAddress || null,
      record.photographerRequired ? 1 : 0,
      additionalStaffText,
      JSON.stringify(record.assignedStaff || []),
      record.staffMasterUrl || null,
      record.frameioUrl || null,
      record.sharepointUrl || null,
      record.meetingTranscriptUrl || null,
      record.meetingNotes || null,
      record.notes || null,
      record.adminNotes || null,
      record.createdByEmail || null,
      record.submittedAt
    );
}

export async function insertBooking(
  record: BookingSubmissionResult
): Promise<void> {
  const db = getD1();
  await buildInsertBookingStatement(db, record).run();
}

export async function insertBookingsBatch(
  records: BookingSubmissionResult[]
): Promise<void> {
  if (records.length === 0) return;
  const db = getD1();
  const statements = records.map((r) => buildInsertBookingStatement(db, r));
  for (let i = 0; i < statements.length; i += 50) {
    await db.batch(statements.slice(i, i + 50));
  }
}

export async function updateBookingDecision(
  reference: string,
  status: BookingStatus,
  adminNotes?: string
): Promise<void> {
  const db = getD1();
  await db
    .prepare(
      "UPDATE bookings SET status = ?, admin_notes = COALESCE(?, admin_notes) WHERE reference = ?"
    )
    .bind(status, adminNotes ?? null, reference)
    .run();
}

export async function updateBookingAssignedStaff(
  reference: string,
  assignedStaff: AssignedStaffMember[]
): Promise<void> {
  const db = getD1();
  await db
    .prepare("UPDATE bookings SET assigned_staff = ? WHERE reference = ?")
    .bind(JSON.stringify(assignedStaff), reference)
    .run();
}

export async function updateBookingDeliverableLinks(
  reference: string,
  links: {
    staffMasterUrl: string | null;
    frameioUrl: string | null;
    sharepointUrl: string | null;
  }
): Promise<void> {
  const db = getD1();
  await db
    .prepare(
      "UPDATE bookings SET staff_master_url = ?, frameio_url = ?, sharepoint_url = ? WHERE reference = ?"
    )
    .bind(
      links.staffMasterUrl,
      links.frameioUrl,
      links.sharepointUrl,
      reference
    )
    .run();
}

export async function updateBookingDeliverablesAndMeeting(
  reference: string,
  data: {
    deliverables: string | null;
    meetingTranscriptUrl: string | null;
    meetingNotes: string | null;
  }
): Promise<void> {
  const db = getD1();
  await db
    .prepare(
      "UPDATE bookings SET deliverables = ?, meeting_transcript_url = ?, meeting_notes = ? WHERE reference = ?"
    )
    .bind(
      data.deliverables,
      data.meetingTranscriptUrl,
      data.meetingNotes,
      reference
    )
    .run();
}

export async function updateBookingDetailsByUser(
  reference: string,
  updates: {
    bookingDetails: string;
    deliverables?: string;
    date: string;
    endDate: string;
    timeRange: string;
    locationMode: string;
    locationAddress?: string;
    photographerRequired: boolean;
    notes?: string;
  }
): Promise<void> {
  const db = getD1();
  await db
    .prepare(
      `UPDATE bookings SET
        status = 'Pending',
        booking_details = ?,
        deliverables = ?,
        date = ?,
        end_date = ?,
        time_range = ?,
        location_mode = ?,
        location_address = ?,
        photographer_required = ?,
        notes = ?
      WHERE reference = ?`
    )
    .bind(
      updates.bookingDetails,
      updates.deliverables || null,
      updates.date,
      updates.endDate,
      updates.timeRange,
      updates.locationMode,
      updates.locationAddress || null,
      updates.photographerRequired ? 1 : 0,
      updates.notes || null,
      reference
    )
    .run();
}
