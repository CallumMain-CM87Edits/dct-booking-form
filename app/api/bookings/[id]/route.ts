import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import {
  findBookingByRef,
  updateBookingDecision,
  updateAssignedStaff,
  resubmitAmendedBooking,
} from "@/lib/db";

export const runtime = "edge";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const reference = decodeURIComponent(id);
  const body = await request.json();

  const existing = await findBookingByRef(reference);
  if (!existing) {
    return NextResponse.json({ error: "Booking reference not found." }, { status: 404 });
  }

  // Tier 1 (ADMIN) and Tier 2 (AV_STAFF): Approve, Reject, Amend, or Assign Staff
  if (user.role === "ADMIN" || user.role === "AV_STAFF") {
    if (body.action === "ASSIGN_STAFF") {
      const staffList = Array.isArray(body.assignedStaff) ? body.assignedStaff : [];
      await updateAssignedStaff(reference, staffList);
      return NextResponse.json({ success: true, assignedStaff: staffList });
    }

    if (body.action === "RESUBMIT_AMENDMENT") {
      await resubmitAmendedBooking(reference, {
        bookingDetails: body.bookingDetails ?? existing.bookingDetails,
        date: body.date ?? existing.date,
        endDate: body.endDate ?? existing.endDate ?? existing.date,
        timeRange: body.timeRange ?? existing.timeRange,
        notes: body.notes ?? existing.notes,
      });
      return NextResponse.json({ success: true, status: "Pending" });
    }

    await updateBookingDecision(reference, body.status, body.adminNotes ?? existing.adminNotes);
    return NextResponse.json({ success: true, status: body.status });
  }

  // Tier 3 (BOOKING): Can ONLY amend their own booking when status === 'Amended'
  if (user.role === "BOOKING") {
    const ownerEmail = (existing.createdByEmail || existing.requesterEmail).toLowerCase();
    const isOwner = ownerEmail === user.email.toLowerCase();
    const isMarkedAmended = existing.status === "Amended";

    if (!isOwner || !isMarkedAmended) {
      return NextResponse.json(
        { error: "You can only amend bookings you created that are marked as Amended." },
        { status: 403 }
      );
    }

    await resubmitAmendedBooking(reference, {
      bookingDetails: body.bookingDetails ?? existing.bookingDetails,
      date: body.date ?? existing.date,
      endDate: body.endDate ?? existing.endDate ?? existing.date,
      timeRange: body.timeRange ?? existing.timeRange,
      notes: body.notes ?? existing.notes,
    });

    return NextResponse.json({ success: true, status: "Pending" });
  }

  return NextResponse.json({ error: "Forbidden" }, { status: 403 });
}
