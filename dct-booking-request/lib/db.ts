import { getRequestContext } from "@cloudflare/next-on-pages";
import {
  BookingSubmissionResult,
  BookingStatus,
  AssignedStaffMember,
  DiaryEventItem,
} from "@/types/booking";
import { UserRole } from "./auth";
import type { MemberRecord } from "@/types/booking";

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

interface BookingColumnMeta {
  name: string;
  type: string;
  notnull: number;
  dflt_value: string | null;
}

export function getD1(): D1Database {
  const ctx = getRequestContext();
  const env = ctx.env as { DB?: D1Database };
  if (!env?.DB) {
    throw new Error("Cloudflare D1 binding 'DB' is not configured.");
  }
  return env.DB;
}

let cachedBookingSchema: Map<string, BookingColumnMeta> | null = null;

async function getBookingSchema(db: D1Database): Promise<Map<string, BookingColumnMeta>> {
  if (cachedBookingSchema) return cachedBookingSchema;
  try {
    const { results } = await db
      .prepare("PRAGMA table_info(bookings)")
      .all<BookingColumnMeta>();
    if (results && results.length > 0) {
      const map = new Map<string, BookingColumnMeta>();
      for (const col of results) {
        map.set(col.name.toLowerCase(), col);
      }
      cachedBookingSchema = map;
      return map;
    }
  } catch {
    // Fall back to safe defaults if PRAGMA is unavailable
  }

  const fallbackCols = [
    "reference",
    "status",
    "classification",
    "requester_name",
    "requester_email",
    "brand",
    "booking_type",
    "booking_details",
    "date",
    "end_date",
    "time_range",
    "location_mode",
    "location_address",
    "photographer_required",
    "additional_staff",
    "assigned_staff",
    "staff_master_url",
    "notes",
    "admin_notes",
    "created_by_email",
    "created_at",
  ];
  const map = new Map<string, BookingColumnMeta>();
  for (const name of fallbackCols) {
    map.set(name, {
      name,
      type: name === "photographer_required" ? "INTEGER" : "TEXT",
      notnull: name === "location_address" ? 0 : 1,
      dflt_value: null,
    });
  }
  return map;
}

function buildRefWhere(schema: Map<string, BookingColumnMeta>, reference: string): { sql: string; binds: unknown[] } {
  const hasRef = schema.has("reference");
  const hasId = schema.has("id");

  if (hasRef && hasId) {
    return {
      sql: "WHERE reference = ? OR id = ?",
      binds: [reference, reference],
    };
  }
  if (hasRef) {
    return {
      sql: "WHERE reference = ?",
      binds: [reference],
    };
  }
  if (hasId) {
    return {
      sql: "WHERE id = ?",
      binds: [reference],
    };
  }
  return {
    sql: "WHERE rowid = ?",
    binds: [reference],
  };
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

export async function findUserByEmail(email: string): Promise<DbUserRecord | null> {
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

export async function listAllUsers(): Promise<Omit<DbUserRecord, "password_hash" | "salt">[]> {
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

export async function updateUserRole(
  userId: string,
  role: UserRole
): Promise<boolean> {
  const db = getD1();
  const res = await db
    .prepare("UPDATE users SET role = ? WHERE id = ?")
    .bind(role, userId)
    .run();
  return res.success;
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

export async function findPhotographerEmailByName(fullName: string = "Eve Conroy"): Promise<string | null> {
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
  id?: string | null;
  reference?: string | null;
  status: BookingStatus;
  company_name?: string | null;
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
  frameio_approved?: number | boolean | null;
  sharepoint_url?: string | null;
  meeting_transcript_url?: string | null;
  meeting_notes?: string | null;
  notes?: string | null;
  admin_notes?: string | null;
  created_by_email?: string | null;
  submitted_at?: string | null;
  created_at?: string | null;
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

  const ref = (row.reference || row.id || "").trim();

  return {
    id: (row.id || ref).trim(),
    reference: ref,
    status: row.status,
    companyName: row.company_name || undefined,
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
    frameioApproved: Boolean(row.frameio_approved) || row.status === "Event Complete",
    sharepointUrl: row.sharepoint_url || undefined,
    meetingTranscriptUrl: row.meeting_transcript_url || undefined,
    meetingNotes: row.meeting_notes || undefined,
    notes: row.notes || undefined,
    adminNotes: row.admin_notes || undefined,
    createdByEmail: row.created_by_email || undefined,
    submittedAt: row.submitted_at || row.created_at || new Date().toISOString(),
  };
}

export async function listBookings(): Promise<BookingSubmissionResult[]> {
  const db = getD1();
  const schema = await getBookingSchema(db);
  const orderCol = schema.has("submitted_at")
    ? "submitted_at"
    : schema.has("created_at")
    ? "created_at"
    : "rowid";

  const { results } = await db
    .prepare(`SELECT * FROM bookings ORDER BY date ASC, ${orderCol} DESC`)
    .all<RawBookingRow>();
  return results.map(mapRowToBooking);
}

export async function findBookingByRef(reference: string): Promise<BookingSubmissionResult | null> {
  const db = getD1();
  const schema = await getBookingSchema(db);
  const where = buildRefWhere(schema, reference);
  const row = await db
    .prepare(`SELECT * FROM bookings ${where.sql} LIMIT 1`)
    .bind(...where.binds)
    .first<RawBookingRow>();
  return row ? mapRowToBooking(row) : null;
}

function coerceValueForColumn(meta: BookingColumnMeta, rawVal: unknown): unknown {
  if (rawVal !== null && rawVal !== undefined) {
    return rawVal;
  }
  if (meta.notnull === 1) {
    const upperType = (meta.type || "").toUpperCase();
    if (
      upperType.includes("INT") ||
      upperType.includes("REAL") ||
      upperType.includes("NUM")
    ) {
      return 0;
    }
    if (meta.name.toLowerCase() === "assigned_staff") {
      return "[]";
    }
    return "";
  }
  return null;
}

function buildInsertBookingStatementWithSchema(
  db: D1Database,
  schema: Map<string, BookingColumnMeta>,
  record: BookingSubmissionResult
): D1PreparedStatement {
  const additionalStaffText = Array.isArray(record.additionalStaff)
    ? record.additionalStaff.filter(Boolean).join(", ")
    : (record.additionalStaff || "").trim();

  const candidateValues: Record<string, unknown> = {
    id: record.id,
    reference: record.reference,
    status: record.status,
    company_name: record.companyName || null,
    classification: record.classification,
    requester_name: record.requesterName,
    requester_email: record.requesterEmail,
    brand: record.brand,
    efwd_format: record.efwdFormat || "",
    booking_type: record.bookingType,
    booking_details: record.bookingDetails,
    deliverables: record.deliverables || "",
    date: record.date,
    end_date: record.endDate || record.date,
    time_range: record.timeRange,
    location_mode: record.locationMode,
    location_address: record.locationAddress || null,
    photographer_required: record.photographerRequired ? 1 : 0,
    additional_staff: additionalStaffText,
    assigned_staff: JSON.stringify(record.assignedStaff || []),
    staff_master_url: record.staffMasterUrl || "",
    frameio_url: record.frameioUrl || "",
    frameio_approved: record.frameioApproved ? 1 : 0,
    sharepoint_url: record.sharepointUrl || "",
    meeting_transcript_url: record.meetingTranscriptUrl || "",
    meeting_notes: record.meetingNotes || "",
    notes: record.notes || "",
    admin_notes: record.adminNotes || "",
    created_by_email: record.createdByEmail || "",
    submitted_at: record.submittedAt,
    created_at: record.submittedAt,
  };

  const activeEntries: [string, unknown][] = [];
  for (const [colName, meta] of schema.entries()) {
    if (Object.prototype.hasOwnProperty.call(candidateValues, colName)) {
      activeEntries.push([
        colName,
        coerceValueForColumn(meta, candidateValues[colName]),
      ]);
    } else if (meta.notnull === 1 && meta.dflt_value === null) {
      activeEntries.push([colName, coerceValueForColumn(meta, null)]);
    }
  }

  const colNames = activeEntries.map(([col]) => col).join(", ");
  const placeholders = activeEntries.map(() => "?").join(", ");
  const values = activeEntries.map(([, val]) => val);

  return db
    .prepare(`INSERT INTO bookings (${colNames}) VALUES (${placeholders})`)
    .bind(...values);
}

export async function insertBooking(record: BookingSubmissionResult): Promise<void> {
  const db = getD1();
  const schema = await getBookingSchema(db);
  await buildInsertBookingStatementWithSchema(db, schema, record).run();
}

export async function insertBookingsBatch(records: BookingSubmissionResult[]): Promise<void> {
  if (records.length === 0) return;
  const db = getD1();
  const schema = await getBookingSchema(db);
  const statements = records.map((r) =>
    buildInsertBookingStatementWithSchema(db, schema, r)
  );
  for (let i = 0; i < statements.length; i += 50) {
    await db.batch(statements.slice(i, i + 50));
  }
}

export async function updateBookingCompanyName(
  reference: string,
  companyName: string | null
): Promise<void> {
  const db = getD1();
  const schema = await getBookingSchema(db);
  if (!schema.has("company_name")) return;
  const where = buildRefWhere(schema, reference);
  await db
    .prepare(`UPDATE bookings SET company_name = ? ${where.sql}`)
    .bind(companyName && companyName.trim() ? companyName.trim() : null, ...where.binds)
    .run();
}

export async function updateBookingDecision(
  reference: string,
  status: BookingStatus,
  adminNotes?: string
): Promise<void> {
  const db = getD1();
  const schema = await getBookingSchema(db);
  const where = buildRefWhere(schema, reference);

  if (schema.has("admin_notes")) {
    await db
      .prepare(
        `UPDATE bookings SET status = ?, admin_notes = COALESCE(?, admin_notes) ${where.sql}`
      )
      .bind(status, adminNotes ?? null, ...where.binds)
      .run();
  } else {
    await db
      .prepare(`UPDATE bookings SET status = ? ${where.sql}`)
      .bind(status, ...where.binds)
      .run();
  }
}

export async function updateBookingAssignedStaff(
  reference: string,
  assignedStaff: AssignedStaffMember[]
): Promise<void> {
  const db = getD1();
  const schema = await getBookingSchema(db);
  const where = buildRefWhere(schema, reference);

  await db
    .prepare(`UPDATE bookings SET assigned_staff = ? ${where.sql}`)
    .bind(JSON.stringify(assignedStaff), ...where.binds)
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
  const schema = await getBookingSchema(db);
  const updates: string[] = [];
  const values: unknown[] = [];

  if (schema.has("staff_master_url")) {
    updates.push("staff_master_url = ?");
    values.push(links.staffMasterUrl ?? "");
  }
  if (schema.has("frameio_url")) {
    updates.push("frameio_url = ?");
    values.push(links.frameioUrl ?? "");
  }
  if (schema.has("sharepoint_url")) {
    updates.push("sharepoint_url = ?");
    values.push(links.sharepointUrl ?? "");
  }

  if (updates.length === 0) return;

  const where = buildRefWhere(schema, reference);
  await db
    .prepare(`UPDATE bookings SET ${updates.join(", ")} ${where.sql}`)
    .bind(...values, ...where.binds)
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
  const schema = await getBookingSchema(db);
  const updates: string[] = [];
  const values: unknown[] = [];

  if (schema.has("deliverables")) {
    updates.push("deliverables = ?");
    values.push(data.deliverables ?? "");
  }
  if (schema.has("meeting_transcript_url")) {
    updates.push("meeting_transcript_url = ?");
    values.push(data.meetingTranscriptUrl ?? "");
  }
  if (schema.has("meeting_notes")) {
    updates.push("meeting_notes = ?");
    values.push(data.meetingNotes ?? "");
  }

  if (updates.length === 0) return;

  const where = buildRefWhere(schema, reference);
  await db
    .prepare(`UPDATE bookings SET ${updates.join(", ")} ${where.sql}`)
    .bind(...values, ...where.binds)
    .run();
}

export async function updateBookingScheduleAndLocationByAdmin(
  reference: string,
  updates: {
    date: string;
    endDate: string;
    timeRange: string;
    locationMode: string;
    locationAddress?: string | null;
  }
): Promise<void> {
  const db = getD1();
  const schema = await getBookingSchema(db);

  const candidateFields: Record<string, unknown> = {
    date: updates.date,
    end_date: updates.endDate,
    time_range: updates.timeRange,
    location_mode: updates.locationMode,
    location_address: updates.locationAddress || null,
  };

  const activeEntries: [string, unknown][] = [];
  for (const [col, val] of Object.entries(candidateFields)) {
    const meta = schema.get(col);
    if (meta) {
      activeEntries.push([col, coerceValueForColumn(meta, val)]);
    }
  }

  if (activeEntries.length === 0) return;

  const setSql = activeEntries.map(([col]) => `${col} = ?`).join(", ");
  const values = activeEntries.map(([, val]) => val);
  const where = buildRefWhere(schema, reference);

  await db
    .prepare(`UPDATE bookings SET ${setSql} ${where.sql}`)
    .bind(...values, ...where.binds)
    .run();
}

export async function deleteBookingByRef(reference: string): Promise<boolean> {
  const db = getD1();
  const schema = await getBookingSchema(db);
  const where = buildRefWhere(schema, reference);
  const res = await db
    .prepare(`DELETE FROM bookings ${where.sql}`)
    .bind(...where.binds)
    .run();
  return res.success;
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
  const schema = await getBookingSchema(db);

  const candidateFields: Record<string, unknown> = {
    status: "Pending",
    booking_details: updates.bookingDetails,
    deliverables: updates.deliverables || "",
    date: updates.date,
    end_date: updates.endDate,
    time_range: updates.timeRange,
    location_mode: updates.locationMode,
    location_address: updates.locationAddress || null,
    photographer_required: updates.photographerRequired ? 1 : 0,
    notes: updates.notes || "",
  };

  const activeEntries: [string, unknown][] = [];
  for (const [col, val] of Object.entries(candidateFields)) {
    const meta = schema.get(col);
    if (meta) {
      activeEntries.push([col, coerceValueForColumn(meta, val)]);
    }
  }

  const setSql = activeEntries.map(([col]) => `${col} = ?`).join(", ");
  const values = activeEntries.map(([, val]) => val);
  const where = buildRefWhere(schema, reference);

  await db
    .prepare(`UPDATE bookings SET ${setSql} ${where.sql}`)
    .bind(...values, ...where.binds)
    .run();
}

export interface RawDiaryEventRow {
  id: string;
  title: string;
  event_type: string;
  start_date: string;
  end_date: string;
  notes?: string | null;
  owner_id: string;
  owner_name: string;
  owner_email: string;
  created_at: string;
}

function mapRowToDiaryEvent(row: RawDiaryEventRow): DiaryEventItem {
  const eventType: DiaryEventItem["eventType"] =
    row.event_type === "Travel" ? "Travel" : "Holiday";
  return {
    id: row.id,
    title: row.title,
    eventType,
    startDate: row.start_date,
    endDate: row.end_date || row.start_date,
    notes: row.notes || undefined,
    ownerId: row.owner_id,
    ownerName: row.owner_name,
    ownerEmail: row.owner_email,
    createdAt: row.created_at,
  };
}

async function ensureDiaryEventsTable(db: D1Database): Promise<void> {
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS diary_events (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        event_type TEXT NOT NULL CHECK (event_type IN ('Holiday', 'Travel')),
        start_date TEXT NOT NULL,
        end_date TEXT NOT NULL,
        notes TEXT,
        owner_id TEXT NOT NULL,
        owner_name TEXT NOT NULL,
        owner_email TEXT NOT NULL,
        created_at TEXT NOT NULL
      )`
    )
    .run();
}

export async function listDiaryEvents(): Promise<DiaryEventItem[]> {
  const db = getD1();
  await ensureDiaryEventsTable(db);
  const { results } = await db
    .prepare("SELECT * FROM diary_events ORDER BY start_date ASC, created_at DESC")
    .all<RawDiaryEventRow>();
  return results.map(mapRowToDiaryEvent);
}

export async function findDiaryEventById(id: string): Promise<DiaryEventItem | null> {
  const db = getD1();
  await ensureDiaryEventsTable(db);
  const row = await db
    .prepare("SELECT * FROM diary_events WHERE id = ? LIMIT 1")
    .bind(id)
    .first<RawDiaryEventRow>();
  return row ? mapRowToDiaryEvent(row) : null;
}

export async function insertDiaryEvent(params: {
  title: string;
  eventType: "Holiday" | "Travel";
  startDate: string;
  endDate: string;
  notes?: string;
  ownerId: string;
  ownerName: string;
  ownerEmail: string;
}): Promise<DiaryEventItem> {
  const db = getD1();
  await ensureDiaryEventsTable(db);
  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  const normalizedEnd = params.endDate >= params.startDate ? params.endDate : params.startDate;
  const cleanNotes = params.notes?.trim() || null;

  await db
    .prepare(
      `INSERT INTO diary_events
        (id, title, event_type, start_date, end_date, notes, owner_id, owner_name, owner_email, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      id,
      params.title.trim(),
      params.eventType,
      params.startDate,
      normalizedEnd,
      cleanNotes,
      params.ownerId,
      params.ownerName,
      params.ownerEmail.trim().toLowerCase(),
      createdAt
    )
    .run();

  return {
    id,
    title: params.title.trim(),
    eventType: params.eventType,
    startDate: params.startDate,
    endDate: normalizedEnd,
    notes: cleanNotes || undefined,
    ownerId: params.ownerId,
    ownerName: params.ownerName,
    ownerEmail: params.ownerEmail.trim().toLowerCase(),
    createdAt,
  };
}

export async function deleteDiaryEventById(id: string): Promise<boolean> {
  const db = getD1();
  await ensureDiaryEventsTable(db);
  const res = await db
    .prepare("DELETE FROM diary_events WHERE id = ?")
    .bind(id)
    .run();
  return res.success;
}

export async function updateBookingFrameioWorkflow(
  reference: string,
  params: {
    frameioUrl?: string | null;
    frameioApproved?: boolean;
  }
): Promise<void> {
  const db = getD1();
  const schema = await getBookingSchema(db);
  const where = buildRefWhere(schema, reference);

  const updates: string[] = [];
  const values: unknown[] = [];

  if (params.frameioUrl !== undefined && schema.has("frameio_url")) {
    updates.push("frameio_url = ?");
    values.push((params.frameioUrl || "").trim());
  }

  if (params.frameioApproved !== undefined) {
    if (schema.has("frameio_approved")) {
      updates.push("frameio_approved = ?");
      values.push(params.frameioApproved ? 1 : 0);
    }
    if (schema.has("status")) {
      const nextStatus: BookingStatus = params.frameioApproved
        ? "Event Complete"
        : (params.frameioUrl || "").trim()
        ? "Assets in Review"
        : "Awaiting Assets";
      updates.push("status = ?");
      values.push(nextStatus);
    }
  } else if (params.frameioUrl !== undefined && schema.has("status")) {
    const cleanUrl = (params.frameioUrl || "").trim();
    updates.push("status = ?");
    values.push(cleanUrl ? "Assets in Review" : "Awaiting Assets");
  }

  if (updates.length === 0) return;

  await db
    .prepare(`UPDATE bookings SET ${updates.join(", ")} ${where.sql}`)
    .bind(...values, ...where.binds)
    .run();
}

export interface RawMemberRow {
  id: string;
  slug: string;
  company_name: string;
  logo_url?: string | null;
  website_url?: string | null;
  sharepoint_url?: string | null;
  ai_blurb?: string | null;
  created_at: string;
  updated_at: string;
}

function mapRowToMember(row: RawMemberRow): MemberRecord {
  return {
    id: row.id,
    slug: row.slug,
    companyName: row.company_name,
    logoUrl: row.logo_url || "",
    websiteUrl: row.website_url || "",
    sharepointUrl: row.sharepoint_url || "",
    aiBlurb: row.ai_blurb || "",
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function ensureMembersTable(db: D1Database): Promise<void> {
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS members (
        id TEXT PRIMARY KEY,
        slug TEXT UNIQUE NOT NULL,
        company_name TEXT UNIQUE NOT NULL,
        logo_url TEXT,
        website_url TEXT,
        sharepoint_url TEXT,
        ai_blurb TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )`
    )
    .run();
}

export async function listMembers(): Promise<MemberRecord[]> {
  const db = getD1();
  await ensureMembersTable(db);
  const { results } = await db
    .prepare("SELECT * FROM members ORDER BY LOWER(company_name) ASC")
    .all<RawMemberRow>();
  return results.map(mapRowToMember);
}

export async function findMemberBySlugOrName(identifier: string): Promise<MemberRecord | null> {
  const db = getD1();
  await ensureMembersTable(db);
  const clean = identifier.trim();
  if (!clean) return null;
  const row = await db
    .prepare(
      `SELECT * FROM members
       WHERE LOWER(TRIM(slug)) = LOWER(TRIM(?))
          OR LOWER(TRIM(company_name)) = LOWER(TRIM(?))
          OR id = ?
       LIMIT 1`
    )
    .bind(clean, clean, clean)
    .first<RawMemberRow>();
  return row ? mapRowToMember(row) : null;
}

export async function insertMember(params: {
  companyName: string;
  logoUrl?: string;
  websiteUrl?: string;
  sharepointUrl?: string;
  aiBlurb?: string;
}): Promise<MemberRecord | null> {
  const db = getD1();
  await ensureMembersTable(db);
  const cleanName = params.companyName.trim();
  const baseSlug =
    cleanName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "member";
  const suffix = Math.random().toString(36).slice(2, 6);
  const id = `mem-${crypto.randomUUID().slice(0, 8)}`;
  const slug = `${baseSlug}-${suffix}`;
  const now = new Date().toISOString();
  const blurb =
    (params.aiBlurb || "").trim() ||
    `${cleanName} is listed on the energy sector member directory.`;

  await db
    .prepare(
      `INSERT INTO members
        (id, slug, company_name, logo_url, website_url, sharepoint_url, ai_blurb, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      id,
      slug,
      cleanName,
      (params.logoUrl || "").trim() || null,
      (params.websiteUrl || "").trim() || null,
      (params.sharepointUrl || "").trim() || null,
      blurb,
      now,
      now
    )
    .run();

  return findMemberBySlugOrName(slug);
}

export async function updateMemberDetails(
  idOrSlug: string,
  updates: {
    sharepointUrl?: string | null;
    logoUrl?: string | null;
    websiteUrl?: string | null;
    aiBlurb?: string | null;
  }
): Promise<MemberRecord | null> {
  const db = getD1();
  await ensureMembersTable(db);
  const existing = await findMemberBySlugOrName(idOrSlug);
  if (!existing) return null;

  const nextSharepoint =
    updates.sharepointUrl !== undefined
      ? (updates.sharepointUrl || "").trim() || null
      : existing.sharepointUrl || null;
  const nextLogo =
    updates.logoUrl !== undefined
      ? (updates.logoUrl || "").trim() || null
      : existing.logoUrl || null;
  const nextWebsite =
    updates.websiteUrl !== undefined
      ? (updates.websiteUrl || "").trim() || null
      : existing.websiteUrl || null;
  const nextBlurb =
    updates.aiBlurb !== undefined
      ? (updates.aiBlurb || "").trim() || existing.aiBlurb || null
      : existing.aiBlurb || null;
  const now = new Date().toISOString();

  await db
    .prepare(
      `UPDATE members
       SET sharepoint_url = ?, logo_url = ?, website_url = ?, ai_blurb = ?, updated_at = ?
       WHERE id = ?`
    )
    .bind(nextSharepoint, nextLogo, nextWebsite, nextBlurb, now, existing.id)
    .run();

  return findMemberBySlugOrName(existing.id);
}
