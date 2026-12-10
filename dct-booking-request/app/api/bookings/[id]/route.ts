import { NextRequest, NextResponse } from "next/server";
import { BOOKING_STATUSES, BookingStatus } from "@/types/booking";
import {
  findBookingByRef,
  updateBookingDecision,
  updateBookingDetailsByUser,
  updateBookingAssignedStaff,
  updateBookingDeliverableLinks,
  updateBookingDeliverablesAndMeeting,
} from "@/lib/db";
import { getSessionUserFromRequest } from "@/lib/auth";
import { listStaffUsers } from "@/lib/users";
import { notifyBookingStatusChanged } from "@/lib/email";

export const runtime = "edge";

function normalizeOptionalUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (!/^https?:\/\/.+/i.test(trimmed)) {
    throw new Error("URLs must start with http:// or https://");
  }
  return trimmed;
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
    const reference = decodeURIComponent(id);
    const [booking, staffMembers] = await Promise.all([
      findBookingByRef(reference),
      listStaffUsers(),
    ]);

    if (!booking) {
      return NextResponse.json(
        { error: "Booking reference not found." },
        { status: 404 }
      );
    }

    return NextResponse.json(
      { booking, staffMembers, currentUser: user },
      { status: 200 }
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Database error";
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
    const reference = decodeURIComponent(id);
    const body = await request.json();

    const existing = await findBookingByRef(reference);
    if (!existing) {
      return NextResponse.json(
        { error: "Booking reference not found." },
        { status: 404 }
      );
    }

    // Update SharePoint Staff Master, Frame.io, and SharePoint asset links
    if (body.action === "UPDATE_LINKS") {
      try {
        const staffMasterUrl = normalizeOptionalUrl(body.staffMasterUrl);
        const frameioUrl = normalizeOptionalUrl(body.frameioUrl);
        const sharepointUrl = normalizeOptionalUrl(body.sharepointUrl);
        await updateBookingDeliverableLinks(reference, {
          staffMasterUrl,
          frameioUrl,
          sharepointUrl,
        });
        return NextResponse.json(
          { reference, staffMasterUrl, frameioUrl, sharepointUrl },
          { status: 200 }
        );
      } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : "Invalid URL format.";
        return NextResponse.json({ error: msg }, { status: 400 });
      }
    }

    // Update Deliverables, Meeting Transcript URL, and Meeting Notes
    if (
      body.action === "UPDATE_DELIVERABLES_AND_MEETING" ||
      body.action === "APPEND_MEETING_NOTES"
    ) {
      try {
        const deliverables =
          typeof body.deliverables === "string"
            ? body.deliverables.trim() || null
            : existing.deliverables || null;

        const meetingTranscriptUrl =
          body.meetingTranscriptUrl !== undefined
            ? normalizeOptionalUrl(body.meetingTranscriptUrl)
            : existing.meetingTranscriptUrl || null;

        let meetingNotes: string | null = existing.meetingNotes || null;
        if (body.action === "APPEND_MEETING_NOTES") {
          const addition =
            typeof body.meetingNotes === "string" ? body.meetingNotes.trim() : "";
          if (addition) {
            meetingNotes = meetingNotes
              ? `${meetingNotes}\n\n---\n${addition}`
              : addition;
          }
        } else if (typeof body.meetingNotes === "string") {
          meetingNotes = body.meetingNotes.trim() || null;
        }

        await updateBookingDeliverablesAndMeeting(reference, {
          deliverables,
          meetingTranscriptUrl,
          meetingNotes,
        });

        return NextResponse.json(
          {
            reference,
            deliverables,
            meetingTranscriptUrl,
            meetingNotes,
          },
          { status: 200 }
        );
      } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : "Invalid input.";
        return NextResponse.json({ error: msg }, { status: 400 });
      }
    }

    // Staff assignment action (ADMIN or AV_STAFF only)
    if (body.action === "ASSIGN_STAFF") {
      if (user.role !== "ADMIN" && user.role !== "AV_STAFF") {
        return NextResponse.json(
          { error: "Only Admins and AV Staff can assign production crew." },
          { status: 403 }
        );
      }

      const assignedStaff = Array.isArray(body.assignedStaff)
        ? body.assignedStaff
        : [];
      await updateBookingAssignedStaff(reference, assignedStaff);
      return NextResponse.json({ reference, assignedStaff }, { status: 200 });
    }

    // Tier 3 (BOOKING) self-amendment flow
    if (body.action === "RESUBMIT_AMENDMENT") {
      const ownerEmail = (
        existing.createdByEmail || existing.requesterEmail
      ).toLowerCase();
      if (ownerEmail !== user.email.toLowerCase()) {
        return NextResponse.json(
          { error: "You can only amend bookings that you created." },
          { status: 403 }
        );
      }
      if (existing.status !== "Amended") {
        return NextResponse.json(
          {
            error:
              "This booking is not currently marked as requiring amendments.",
          },
          { status: 400 }
        );
      }

      const nextDate = body.date || existing.date;
      const nextEndDate = body.endDate || existing.endDate || nextDate;

      await updateBookingDetailsByUser(reference, {
        bookingDetails: body.bookingDetails ?? existing.bookingDetails,
        deliverables: body.deliverables ?? existing.deliverables,
        date: nextDate,
        endDate: nextEndDate,
        timeRange: body.timeRange ?? existing.timeRange,
        locationMode: body.locationMode ?? existing.locationMode,
        locationAddress: body.locationAddress ?? existing.locationAddress,
        photographerRequired:
          typeof body.photographerRequired === "boolean"
            ? body.photographerRequired
            : existing.photographerRequired,
        notes: body.notes ?? existing.notes,
      });

      return NextResponse.json(
        { reference, status: "Pending" },
        { status: 200 }
      );
    }

    // Tier 1 (ADMIN) and Tier 2 (AV_STAFF) workflow status decision
    if (user.role !== "ADMIN" && user.role !== "AV_STAFF") {
      return NextResponse.json(
        {
          error:
            "Insufficient permissions. Only Admin or AV Staff can approve, reject, or request amendments.",
        },
        { status: 403 }
      );
    }

    const status = body.status as BookingStatus;
    const adminNotes =
      typeof body.adminNotes === "string" ? body.adminNotes.trim() : undefined;

    if (!status || !BOOKING_STATUSES.includes(status)) {
      return NextResponse.json(
        { error: "Invalid booking status." },
        { status: 400 }
      );
    }

    const previousStatus = existing.status;
    await updateBookingDecision(reference, status, adminNotes);

    await notifyBookingStatusChanged({
      booking: existing,
      previousStatus,
      newStatus: status,
      adminNotes,
      origin: request.nextUrl.origin,
    });

    return NextResponse.json(
      { reference, status, adminNotes },
      { status: 200 }
    );
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Failed to update booking record.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
