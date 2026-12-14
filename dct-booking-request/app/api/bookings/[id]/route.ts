import { NextRequest, NextResponse } from "next/server";
import { getSessionUserFromRequest } from "@/lib/auth";
import { readJsonBody } from "@/lib/http-json";
import {
  findBookingByRef,
  listStaffUsers,
  updateBookingDecision,
  updateBookingAssignedStaff,
  updateBookingDeliverableLinks,
  updateBookingFrameioWorkflow,
  updateBookingDeliverablesAndMeeting,
  updateBookingDetailsByUser,
} from "@/lib/db";
import { notifyBookingStatusChanged } from "@/lib/email";
import { notifyBookingAssetLinksAdded } from "@/lib/asset-notifications";
import { addSixMonthsIsoDate, getFirstMondayOfNextMonthIsoDate } from "@/lib/utils";
import {
  AssignedStaffMember,
  BOOKING_STATUSES,
  BookingStatus,
} from "@/types/booking";

export const runtime = "edge";

interface BookingPatchBody extends Record<string, unknown> {
  requesterAction?: unknown;
  reason?: unknown;
  status?: unknown;
  adminNotes?: unknown;
  assignedStaff?: unknown;
  staffMasterUrl?: unknown;
  frameioUrl?: unknown;
  frameioApproved?: unknown;
  sharepointUrl?: unknown;
  deliverables?: unknown;
  meetingTranscriptUrl?: unknown;
  meetingNotes?: unknown;
  resubmitByUser?: unknown;
  bookingDetails?: unknown;
  date?: unknown;
  endDate?: unknown;
  timeRange?: unknown;
  locationMode?: unknown;
  locationAddress?: unknown;
  photographerRequired?: unknown;
  notes?: unknown;
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getSessionUserFromRequest(request);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await context.params;
    const decodedRef = decodeURIComponent(id || "").trim();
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
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getSessionUserFromRequest(request);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await context.params;
    const decodedRef = decodeURIComponent(id || "").trim();
    const existing = await findBookingByRef(decodedRef);
    if (!existing) {
      return NextResponse.json(
        { error: `Booking "${decodedRef}" was not found.` },
        { status: 404 }
      );
    }

    const body = (await readJsonBody<BookingPatchBody>(request)) || {};
    const isStaffOrAdmin = user.role === "ADMIN" || user.role === "AV_STAFF";
    const userEmail = user.email.trim().toLowerCase();
    const isOwner =
      existing.requesterEmail?.trim().toLowerCase() === userEmail ||
      existing.createdByEmail?.trim().toLowerCase() === userEmail;

    if (!isStaffOrAdmin && !isOwner) {
      return NextResponse.json(
        { error: "You can only modify bookings you requested." },
        { status: 403 }
      );
    }

    if (body.requesterAction === "postpone" && (isOwner || isStaffOrAdmin)) {
      const nextDate = getFirstMondayOfNextMonthIsoDate(existing.date);
      const nextEndDate = getFirstMondayOfNextMonthIsoDate(existing.endDate || existing.date) || nextDate;
      const reasonNote =
        typeof body.reason === "string" && body.reason.trim()
          ? `Postponed by ${user.name} (first Monday next month: ${nextDate}): ${body.reason.trim()}`
          : `Postponed by ${user.name} (first Monday next month: ${nextDate})`;
      const mergedNotes = existing.notes
        ? `${existing.notes}
${reasonNote}`
        : reasonNote;

      await updateBookingDetailsByUser(existing.reference, {
        bookingDetails: existing.bookingDetails,
        deliverables: existing.deliverables,
        date: nextDate,
        endDate: nextEndDate,
        timeRange: existing.timeRange,
        locationMode: existing.locationMode,
        locationAddress: existing.locationAddress,
        photographerRequired: existing.photographerRequired,
        notes: mergedNotes,
      });

      await updateBookingDecision(existing.reference, "Postponed", reasonNote);

      if (existing.status !== "Postponed") {
        await notifyBookingStatusChanged({
          booking: { ...existing, date: nextDate, endDate: nextEndDate },
          previousStatus: existing.status,
          newStatus: "Postponed",
          adminNotes: reasonNote,
          origin: request.nextUrl.origin,
        });
      }

      const updated = await findBookingByRef(existing.reference);
      return NextResponse.json({ booking: updated }, { status: 200 });
    }

    if (body.requesterAction === "cancel" && (isOwner || isStaffOrAdmin)) {
      const reasonNote =
        typeof body.reason === "string" && body.reason.trim()
          ? `Cancelled by ${user.name}: ${body.reason.trim()}`
          : `Cancelled by ${user.name}`;
      const mergedNotes = existing.notes
        ? `${existing.notes}
${reasonNote}`
        : reasonNote;

      await updateBookingDetailsByUser(existing.reference, {
        bookingDetails: existing.bookingDetails,
        deliverables: existing.deliverables,
        date: existing.date,
        endDate: existing.endDate || existing.date,
        timeRange: existing.timeRange,
        locationMode: existing.locationMode,
        locationAddress: existing.locationAddress,
        photographerRequired: existing.photographerRequired,
        notes: mergedNotes,
      });

      await updateBookingDecision(existing.reference, "Rejected", reasonNote);

      if (existing.status !== "Rejected") {
        await notifyBookingStatusChanged({
          booking: existing,
          previousStatus: existing.status,
          newStatus: "Rejected",
          adminNotes: reasonNote,
          origin: request.nextUrl.origin,
        });
      }

      const updated = await findBookingByRef(existing.reference);
      return NextResponse.json({ booking: updated }, { status: 200 });
    }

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

      if (nextStatus === "Postponed" && existing.status !== "Postponed") {
        const nextDate = getFirstMondayOfNextMonthIsoDate(existing.date);
        const nextEndDate = getFirstMondayOfNextMonthIsoDate(existing.endDate || existing.date) || nextDate;
        await updateBookingDetailsByUser(existing.reference, {
          bookingDetails: existing.bookingDetails,
          deliverables: existing.deliverables,
          date: nextDate,
          endDate: nextEndDate,
          timeRange: existing.timeRange,
          locationMode: existing.locationMode,
          locationAddress: existing.locationAddress,
          photographerRequired: existing.photographerRequired,
          notes: existing.notes,
        });
      }

      await updateBookingDecision(existing.reference, nextStatus, adminNotes);

      if (nextStatus !== existing.status) {
        const refreshed = await findBookingByRef(existing.reference);
        await notifyBookingStatusChanged({
          booking: refreshed || existing,
          previousStatus: existing.status,
          newStatus: nextStatus,
          adminNotes,
          origin: request.nextUrl.origin,
        });
      }
    }

    if (typeof body.frameioApproved === "boolean" && isStaffOrAdmin) {
      const nextApproved = body.frameioApproved;
      const candidateFrameioUrl =
        typeof body.frameioUrl === "string"
          ? body.frameioUrl.trim() || null
          : existing.frameioUrl || null;

      await updateBookingFrameioWorkflow(existing.reference, {
        frameioUrl: candidateFrameioUrl,
        frameioApproved: nextApproved,
      });

      const nextStatus: BookingStatus = nextApproved
        ? "Event Complete"
        : candidateFrameioUrl
        ? "Assets in Review"
        : "Awaiting Assets";

      if (nextStatus !== existing.status) {
        const refreshed = await findBookingByRef(existing.reference);
        await notifyBookingStatusChanged({
          booking: refreshed || { ...existing, status: nextStatus, frameioApproved: nextApproved },
          previousStatus: existing.status,
          newStatus: nextStatus,
          origin: request.nextUrl.origin,
        });
      }

      const updated = await findBookingByRef(existing.reference);
      return NextResponse.json({ booking: updated }, { status: 200 });
    }

    if (Array.isArray(body.assignedStaff) && isStaffOrAdmin) {
      await updateBookingAssignedStaff(
        existing.reference,
        body.assignedStaff as AssignedStaffMember[]
      );
    }

    if (
      isStaffOrAdmin &&
      (body.staffMasterUrl !== undefined ||
        body.frameioUrl !== undefined ||
        body.sharepointUrl !== undefined)
    ) {
      const nextStaffMasterUrl =
        typeof body.staffMasterUrl === "string"
          ? body.staffMasterUrl.trim() || null
          : existing.staffMasterUrl || null;
      const nextFrameioUrl =
        typeof body.frameioUrl === "string"
          ? body.frameioUrl.trim() || null
          : existing.frameioUrl || null;
      const nextSharepointUrl =
        typeof body.sharepointUrl === "string"
          ? body.sharepointUrl.trim() || null
          : existing.sharepointUrl || null;

      const prevFrameio = (existing.frameioUrl || "").trim();
      const prevSharepoint = (existing.sharepointUrl || "").trim();

      const frameioAddedUrl =
        nextFrameioUrl && nextFrameioUrl !== prevFrameio
          ? nextFrameioUrl
          : null;
      const sharepointAddedUrl =
        nextSharepointUrl && nextSharepointUrl !== prevSharepoint
          ? nextSharepointUrl
          : null;

      await updateBookingDeliverableLinks(existing.reference, {
        staffMasterUrl: nextStaffMasterUrl,
        frameioUrl: nextFrameioUrl,
        sharepointUrl: nextSharepointUrl,
      });

      if (body.frameioUrl !== undefined) {
        await updateBookingFrameioWorkflow(existing.reference, {
          frameioUrl: nextFrameioUrl,
        });
      }

      if (frameioAddedUrl || sharepointAddedUrl) {
        await notifyBookingAssetLinksAdded({
          booking: existing,
          frameioAddedUrl,
          sharepointAddedUrl,
          updatedByName: user.name,
          origin: request.nextUrl.origin,
        });
      }
    }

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

    if (body.resubmitByUser === true && (isOwner || isStaffOrAdmin)) {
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

      if (!isStaffOrAdmin) {
        await updateBookingDecision(existing.reference, "Amended");
      }
    }

    if (body.adminScheduleUpdate === true && user.role === "ADMIN") {
      await updateBookingDetailsByUser(existing.reference, {
        bookingDetails:
          typeof body.bookingDetails === "string"
            ? body.bookingDetails.trim()
            : existing.bookingDetails,
        deliverables:
          typeof body.deliverables === "string"
            ? body.deliverables.trim()
            : existing.deliverables,
        date: typeof body.date === "string" && body.date.trim() ? body.date.trim() : existing.date,
        endDate:
          typeof body.endDate === "string" && body.endDate.trim()
            ? body.endDate.trim()
            : typeof body.date === "string" && body.date.trim()
            ? body.date.trim()
            : existing.endDate,
        timeRange:
          typeof body.timeRange === "string" && body.timeRange.trim()
            ? body.timeRange.trim()
            : existing.timeRange,
        locationMode:
          typeof body.locationMode === "string" && body.locationMode.trim()
            ? body.locationMode.trim()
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

      // Preserve existing status on direct admin schedule/location update unless explicitly changed
      const desiredStatus =
        typeof body.status === "string" && BOOKING_STATUSES.includes(body.status as BookingStatus)
          ? (body.status as BookingStatus)
          : existing.status;
      await updateBookingDecision(
        existing.reference,
        desiredStatus,
        typeof body.adminNotes === "string" ? body.adminNotes.trim() : existing.adminNotes
      );
    }

    if (body.requestChangeToPending === true && user.role !== "ADMIN") {
      const nextDate =
        typeof body.date === "string" && body.date.trim()
          ? body.date.trim()
          : existing.date;
      const nextEndDate =
        typeof body.endDate === "string" && body.endDate.trim()
          ? body.endDate.trim()
          : nextDate;
      const nextTimeRange =
        typeof body.timeRange === "string" && body.timeRange.trim()
          ? body.timeRange.trim()
          : existing.timeRange;
      const nextLocationMode =
        typeof body.locationMode === "string" && body.locationMode.trim()
          ? body.locationMode.trim()
          : existing.locationMode;
      const nextLocationAddress =
        typeof body.locationAddress === "string"
          ? body.locationAddress.trim()
          : existing.locationAddress;
      const reasonText =
        typeof body.reason === "string" && body.reason.trim()
          ? body.reason.trim()
          : "";

      const auditEntry = `Change requested by ${user.name} (${user.email}) on ${new Date()
        .toISOString()
        .slice(0, 10)}: Date ${nextDate}${
        nextEndDate !== nextDate ? ` to ${nextEndDate}` : ""
      }, Time ${nextTimeRange}, Location ${
        nextLocationAddress || nextLocationMode
      }${reasonText ? ` — Reason: ${reasonText}` : ""}`;

      const mergedNotes = existing.notes
        ? `${existing.notes}
${auditEntry}`
        : auditEntry;

      await updateBookingDetailsByUser(existing.reference, {
        bookingDetails:
          typeof body.bookingDetails === "string" && body.bookingDetails.trim()
            ? body.bookingDetails.trim()
            : existing.bookingDetails,
        deliverables:
          typeof body.deliverables === "string"
            ? body.deliverables.trim()
            : existing.deliverables,
        date: nextDate,
        endDate: nextEndDate,
        timeRange: nextTimeRange,
        locationMode: nextLocationMode,
        locationAddress: nextLocationAddress,
        photographerRequired:
          typeof body.photographerRequired === "boolean"
            ? body.photographerRequired
            : existing.photographerRequired,
        notes: mergedNotes,
      });

      await updateBookingDecision(
        existing.reference,
        "Pending",
        `Change submitted by ${user.name}; awaiting Admin approval.`
      );

      if (existing.status !== "Pending") {
        const refreshed = await findBookingByRef(existing.reference);
        await notifyBookingStatusChanged({
          booking: refreshed || existing,
          previousStatus: existing.status,
          newStatus: "Pending",
          adminNotes: auditEntry,
          origin: request.nextUrl.origin,
        });
      }
    }

    const updated = await findBookingByRef(existing.reference);
    return NextResponse.json({ booking: updated }, { status: 200 });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Failed to update booking.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
