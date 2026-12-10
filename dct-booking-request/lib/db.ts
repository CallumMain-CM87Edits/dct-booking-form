import { getRequestContext } from "@cloudflare/next-on-pages";
import {
  BookingSubmissionResult,
  BookingStatus,
  AssignedStaffMember,
} from "@/types/booking";

export interface D1Database {
  prepare(query: string): D1PreparedStatement;
}

interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = unknown>(colName?: string): Promise<T | null>;
  run(): Promise<D1Result>;
  all<T = unknown>(): Promise<{ results: T[] }>;
}

interface D1Result {
  success: boolean;
  meta: Record<string, unknown>;
}

export function getD1(): D1Database {
  const ctx = getRequestContext();
  const env = ctx.env as { DB?: D1Database };
  if (!env.DB) {
    throw new Error(
      "D1 Database binding 'DB' not found. Bind your D1 database to 'DB' in Cloudflare Pages Settings."
    );
  }
  return env.DB;
}

export interface D1BookingRow {
  id: string;
  reference: string;
  status: string;
  classification: string;
  requester_name: string;
  requester_email: string;
  brand: string;
  booking_type: string;
  booking_details: string;
  deliverables: string | null;
  date: string;
  end_date: string | null;
  time_range: string;
  location_mode: string;
  location_address: string | null;
  photographer_required: number;
  additional_staff: string | null;
  assigned_staff: string | null;
  staff_master_url: string | null;
  meeting_transcript_url: string | null;
  meeting_notes: string | null;
  frameio_url: string | null;
  sharepoint_url: string | null;
  notes: string | null;
  admin_notes: string | null;
  created_by_email: string | null;
  submitted_at: string;
}

export function mapRowToBooking(row: D1BookingRow): BookingSubmissionResult {
  let staff: string[] = [];
  if (row.additional_staff) {
    try {
      staff = JSON.parse(row.additional_staff);
    } catch {
      staff = [];
    }
  }

  let assigned: AssignedStaffMember[] = [];
  if (row.assigned_staff) {
    try {
      assigned = JSON.parse(row.assigned_staff);
    } catch {
      assigned = [];
    }
  }

  return {
    id: row.id,
    reference: row.reference,
    status: (row.status as BookingStatus) || "Pending",
    classification: row.classification as BookingSubmissionResult["classification"],
    requesterName: row.requester_name,
    requesterEmail: row.requester_email,
    brand: row.brand as BookingSubmissionResult["brand"],
    bookingType: row.booking_type as BookingSubmissionResult["bookingType"],
    bookingDetails: row.booking_details,
    deliverables: row.deliverables || undefined,
    date: row.date,
    endDate: row.end_date || row.date,
    timeRange: row.time_range,
    locationMode: row.location_mode as BookingSubmissionResult["locationMode"],
    locationAddress: row.location_address || undefined,
    photographerRequired: Boolean(row.photographer_required),
    additionalStaff: staff,
    assignedStaff: assigned,
    staffMasterUrl: row.staff_master_url || undefined,
    meetingTranscriptUrl: row.meeting_transcript_url || undefined,
    meetingNotes: row.meeting_notes || undefined,
    frameioUrl: row.frameio_url || undefined,
    sharepointUrl: row.sharepoint_url || undefined,
    notes: row.notes || undefined,
    adminNotes: row.admin_notes || undefined,
    createdByEmail: row.created_by_email || row.requester_email,
    submittedAt: row.submitted_at,
  };
}

export async function insertBooking(
  booking: BookingSubmissionResult
): Promise<void> {
  const db = getD1();
  await db
    .prepare(
      `INSERT INTO bookings (
        id, reference, status, classification, requester_name, requester_email,
        brand, booking_type, booking_details, deliverables, date, end_date, time_range, location_mode,
        location_address, photographer_required, additional_staff, assigned_staff,
        staff_master_url, meeting_transcript_url, meeting_notes, frameio_url, sharepoint_url,
        notes, admin_notes, created_by_email, submitted_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      booking.id,
      booking.reference,
      booking.status,
      booking.classification,
      booking.requesterName,
      booking.requesterEmail,
      booking.brand,
      booking.bookingType,
      booking.bookingDetails,
      booking.deliverables || null,
      booking.date,
      booking.endDate || booking.date,
      booking.timeRange,
      booking.locationMode,
      booking.locationAddress || null,
      booking.photographerRequired ? 1 : 0,
      JSON.stringify(booking.additionalStaff || []),
      JSON.stringify(booking.assignedStaff || []),
      booking.staffMasterUrl || null,
      booking.meetingTranscriptUrl || null,
      booking.meetingNotes || null,
      booking.frameioUrl || null,
      booking.sharepointUrl || null,
      booking.notes || null,
      booking.adminNotes || null,
      booking.createdByEmail || booking.requesterEmail,
      booking.submittedAt
    )
    .run();
}

export async function listBookings(): Promise<BookingSubmissionResult[]> {
  const db = getD1();
  const { results } = await db
    .prepare("SELECT * FROM bookings ORDER BY submitted_at DESC")
    .all<D1BookingRow>();

  return results.map(mapRowToBooking);
}

export async function findBookingByRef(
  reference: string
): Promise<BookingSubmissionResult | null> {
  const db = getD1();
  const row = await db
    .prepare("SELECT * FROM bookings WHERE reference = ?")
    .bind(reference)
    .first<D1BookingRow>();

  return row ? mapRowToBooking(row) : null;
}

export async function updateBookingDecision(
  reference: string,
  status: BookingStatus,
  adminNotes?: string
): Promise<boolean> {
  const db = getD1();
  const res = await db
    .prepare(
      "UPDATE bookings SET status = ?, admin_notes = ? WHERE reference = ?"
    )
    .bind(status, adminNotes ?? null, reference)
    .run();

  return res.success;
}

export async function updateBookingDeliverableLinks(
  reference: string,
  links: {
    staffMasterUrl: string | null;
    frameioUrl: string | null;
    sharepointUrl: string | null;
  }
): Promise<boolean> {
  const db = getD1();
  const res = await db
    .prepare(
      "UPDATE bookings SET staff_master_url = ?, frameio_url = ?, sharepoint_url = ? WHERE reference = ?"
    )
    .bind(links.staffMasterUrl, links.frameioUrl, links.sharepointUrl, reference)
    .run();

  return res.success;
}

export async function updateBookingDeliverablesAndMeeting(
  reference: string,
  data: {
    deliverables: string | null;
    meetingTranscriptUrl: string | null;
    meetingNotes: string | null;
  }
): Promise<boolean> {
  const db = getD1();
  const res = await db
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

  return res.success;
}

export async function updateBookingAssignedStaff(
  reference: string,
  assignedStaff: AssignedStaffMember[]
): Promise<boolean> {
  const db = getD1();
  const res = await db
    .prepare("UPDATE bookings SET assigned_staff = ? WHERE reference = ?")
    .bind(JSON.stringify(assignedStaff), reference)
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
): Promise<boolean> {
  const db = getD1();
  const res = await db
    .prepare(
      `UPDATE bookings
       SET booking_details = ?, deliverables = ?, date = ?, end_date = ?, time_range = ?, location_mode = ?,
           location_address = ?, photographer_required = ?, notes = ?, status = 'Pending'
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

  return res.success;
}
