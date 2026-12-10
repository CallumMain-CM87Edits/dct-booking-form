import { NextRequest, NextResponse } from "next/server";
import { getSessionUserFromRequest } from "@/lib/auth";
import {
  findBookingByRef,
  listStaffUsers,
  updateBookingDecision,
  updateBookingAssignedStaff,
  updateBookingDeliverableLinks,
  updateBookingDeliverablesAndMeeting,
  updateBookingDetailsByUser,
} from "@/lib/db";
import { notifyBookingStatusChanged } from "@/lib/email";
import { BOOKING_STATUSES, BookingStatus } from "@/types/booking";

export const runtime = "edge";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ reference: string }> }
) {
  try {
    const user = await getSessionUserFromRequest(request);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { reference } = await context.params;
    const decodedRef = decodeURIComponent(reference || "").trim();
    if (!decodedRef) {
      return NextResponse.json(
        { error: "Booking reference is required." },
        { status: 400 }
      );
    }

    const booking = await findBookingByRef(decodedRef);
    if (!booking) {
      return NextResponse.json(
        { error: `Booking "${decodedRef}" was not found.` },
        { status: 404 }
      );
    }

    const staffUsers =
      user.role === "ADMIN" || user.role === "AV_STAFF"
        ? await listStaffUsers()
        : [];

    return NextResponse.json({ booking, staffUsers }, { status: 200 });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Failed to load booking.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ reference: string }> }
) {
  try {
    const user = await getSessionUserFromRequest(request);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { reference } = await context.params;
    const decodedRef = decodeURIComponent(reference || "").trim();
    const existing = await findBookingByRef(decodedRef);
    if (!existing) {
      return NextResponse.json(
        { error: `Booking "${decodedRef}" was not found.` },
        { status: 404 }
      );
    }

    const body = await request.json();
    const isStaffOrAdmin = user.role === "ADMIN" || user.role === "AV_STAFF";

    // 1. Admin / AV Staff status decision (Approved / Amended / Rejected / Pending)
    if (typeof body.status === "string" && isStaffOrAdmin) {
      const nextStatus = body.status as BookingStatus;
      if (!BOOKING_STATUSES.includes(nextStatus)) {
        return NextResponse.json(
          { error: "Invalid booking status." },
          { status: 400 }
        );
      }

      const adminNotes =
        typeof body.adminNotes === "string" ? body.adminNotes.trim() : undefined;

      await updateBookingDecision(existing.reference, nextStatus, adminNotes);

      if (nextStatus !== existing.status) {
        await notifyBookingStatusChanged({
          booking: existing,
          previousStatus: existing.status,
          newStatus: nextStatus,
          adminNotes,
          origin: request.nextUrl.origin,
        });
      }
    }

    // 2. Assigned crew update (Admin / AV Staff)
    if (Array.isArray(body.assignedStaff) && isStaffOrAdmin) {
      await updateBookingAssignedStaff(existing.reference, body.assignedStaff);
    }

    // 3. Deliverable & production links (Admin / AV Staff)
    if (
      isStaffOrAdmin &&
      (body.staffMasterUrl !== undefined ||
        body.frameioUrl !== undefined ||
        body.sharepointUrl !== undefined)
    ) {
      await updateBookingDeliverableLinks(existing.reference, {
        staffMasterUrl:
          typeof body.staffMasterUrl === "string"
            ? body.staffMasterUrl.trim() || null
            : existing.staffMasterUrl || null,
        frameioUrl:
          typeof body.frameioUrl === "string"
            ? body.frameioUrl.trim() || null
            : existing.frameioUrl || null,
        sharepointUrl:
          typeof body.sharepointUrl === "string"
            ? body.sharepointUrl.trim() || null
            : existing.sharepointUrl || null,
      });
    }

    // 4. Deliverables & meeting notes update
    if (
      body.deliverables !== undefined ||
      body.meetingTranscriptUrl !== undefined ||
      body.meetingNotes !== undefined
    ) {
      await updateBookingDeliverablesAndMeeting(existing.reference, {
        deliverables:
          typeof body.deliverables === "string"
            ? body.deliverables.trim() || null
            : existing.deliverables || null,
        meetingTranscriptUrl:
          typeof body.meetingTranscriptUrl === "string"
            ? body.meetingTranscriptUrl.trim() || null
            : existing.meetingTranscriptUrl || null,
        meetingNotes:
          typeof body.meetingNotes === "string"
            ? body.meetingNotes.trim() || null
            : existing.meetingNotes || null,
      });
    }

    // 5. Requester amendment resubmission
    if (body.resubmitByUser === true) {
      await updateBookingDetailsByUser(existing.reference, {
        bookingDetails:
          typeof body.bookingDetails === "string"
            ? body.bookingDetails.trim()
            : existing.bookingDetails,
        deliverables:
          typeof body.deliverables === "string"
            ? body.deliverables.trim()
            : existing.deliverables,
        date: typeof body.date === "string" ? body.date : existing.date,
        endDate:
          typeof body.endDate === "string" ? body.endDate : existing.endDate,
        timeRange:
          typeof body.timeRange === "string"
            ? body.timeRange
            : existing.timeRange,
        locationMode:
          typeof body.locationMode === "string"
            ? body.locationMode
            : existing.locationMode,
        locationAddress:
          typeof body.locationAddress === "string"
            ? body.locationAddress.trim()
            : existing.locationAddress,
        photographerRequired:
          typeof body.photographerRequired === "boolean"
            ? body.photographerRequired
            : existing.photographerRequired,
        notes:
          typeof body.notes === "string" ? body.notes.trim() : existing.notes,
      });
    }

    const updated = await findBookingByRef(existing.reference);
    return NextResponse.json({ booking: updated }, { status: 200 });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Failed to update booking.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
