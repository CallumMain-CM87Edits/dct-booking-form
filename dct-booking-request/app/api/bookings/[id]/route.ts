import { NextRequest, NextResponse } from "next/server";
import { getSessionUserFromRequest } from "@/lib/auth";
import {
  findBookingByRef,
  updateBookingAssignedStaff,
  updateBookingDecision,
  updateBookingDeliverableLinks,
  updateBookingDetailsByUser,
} from "@/lib/db";
import {
  sendBookingAmendmentsRequestedEmail,
  sendBookingApprovedEmail,
  sendBookingCancelledEmail,
} from "@/lib/email";

export const runtime = "edge";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getSessionUserFromRequest(req);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await context.params;
    const booking = await findBookingByRef(decodeURIComponent(id));
    if (!booking) {
      return NextResponse.json({ error: "Booking not found" }, { status: 404 });
    }

    return NextResponse.json({ booking });
  } catch (err) {
    console.error("[GET /api/bookings/[id]] Error:", err);
    return NextResponse.json({ error: "Failed to fetch booking" }, { status: 500 });
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getSessionUserFromRequest(req);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await context.params;
    const ref = decodeURIComponent(id);
    const existing = await findBookingByRef(ref);
    if (!existing) {
      return NextResponse.json({ error: "Booking not found" }, { status: 404 });
    }

    const body = (await req.json()) as Record<string, unknown>;
    const action = String(body.action ?? "").toUpperCase();

    // 1. Admin / AV Staff Decision Actions
    if (action === "DECISION" || body.status) {
      if (user.role !== "ADMIN" && user.role !== "AV_STAFF") {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }

      const nextStatus = String(body.status ?? "").trim();
      const decisionNotes =
        body.decisionNotes !== undefined ? String(body.decisionNotes).trim() : existing.decisionNotes ?? null;

      if (!nextStatus) {
        return NextResponse.json({ error: "Status is required" }, { status: 400 });
      }

      const wasPreviouslyApproved = existing.status.toLowerCase() === "approved";
      const updated = await updateBookingDecision(ref, nextStatus, decisionNotes);
      if (!updated) {
        return NextResponse.json({ error: "Failed to update booking status" }, { status: 500 });
      }

      const emailPayload = {
        reference: updated.reference,
        projectTitle: updated.projectTitle,
        brand: updated.brand,
        projectType: updated.projectType,
        date: updated.date,
        endDate: updated.endDate,
        timeRange: updated.timeRange,
        location: updated.location,
        isOnline: updated.isOnline,
        photographerRequired: updated.photographerRequired,
        bookingDetails: updated.bookingDetails,
        requesterName: updated.requesterName,
        requesterEmail: updated.requesterEmail,
        decisionNotes: updated.decisionNotes,
      };

      const normalized = nextStatus.toLowerCase();
      if (normalized === "approved") {
        await sendBookingApprovedEmail(emailPayload);
      } else if (normalized.includes("amend")) {
        await sendBookingAmendmentsRequestedEmail(emailPayload);
      } else if (normalized === "rejected" || normalized === "cancelled") {
        await sendBookingCancelledEmail(emailPayload, wasPreviouslyApproved);
      }

      return NextResponse.json({ booking: updated });
    }

    // 2. Crew Assignment
    if (action === "ASSIGN_STAFF" || Array.isArray(body.assignedStaff)) {
      if (user.role !== "ADMIN" && user.role !== "AV_STAFF") {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }

      const assignedStaff = Array.isArray(body.assignedStaff)
        ? body.assignedStaff.map((s) => String(s).trim()).filter(Boolean)
        : [];
      const updated = await updateBookingAssignedStaff(ref, assignedStaff);
      return NextResponse.json({ booking: updated });
    }

    // 3. Deliverable & Meeting Links
    if (
      action === "UPDATE_LINKS" ||
      body.frameioUrl !== undefined ||
      body.finalVideoUrl !== undefined ||
      body.meetingLink !== undefined
    ) {
      if (user.role !== "ADMIN" && user.role !== "AV_STAFF") {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }

      const updated = await updateBookingDeliverableLinks(ref, {
        frameioUrl: body.frameioUrl !== undefined ? String(body.frameioUrl).trim() : undefined,
        finalVideoUrl:
          body.finalVideoUrl !== undefined ? String(body.finalVideoUrl).trim() : undefined,
        meetingLink: body.meetingLink !== undefined ? String(body.meetingLink).trim() : undefined,
      });
      return NextResponse.json({ booking: updated });
    }

    // 4. Requester Editing & Resubmitting Booking Details
    const isOwner = existing.requesterEmail.toLowerCase() === user.email.toLowerCase();
    const isPrivileged = user.role === "ADMIN" || user.role === "AV_STAFF";
    if (!isOwner && !isPrivileged) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const updated = await updateBookingDetailsByUser(ref, {
      projectTitle: body.projectTitle !== undefined ? String(body.projectTitle).trim() : undefined,
      brand: body.brand !== undefined ? String(body.brand).trim() : undefined,
      projectType: body.projectType !== undefined ? String(body.projectType).trim() : undefined,
      date: body.date !== undefined ? String(body.date).trim() : undefined,
      endDate: body.endDate !== undefined ? (body.endDate ? String(body.endDate).trim() : null) : undefined,
      timeRange: body.timeRange !== undefined ? String(body.timeRange).trim() : undefined,
      location: body.location !== undefined ? String(body.location).trim() : undefined,
      isOnline: body.isOnline !== undefined ? Boolean(body.isOnline) : undefined,
      photographerRequired:
        body.photographerRequired !== undefined ? Boolean(body.photographerRequired) : undefined,
      bookingDetails:
        body.bookingDetails !== undefined ? String(body.bookingDetails).trim() : undefined,
    });

    return NextResponse.json({ booking: updated });
  } catch (err) {
    console.error("[PATCH /api/bookings/[id]] Error:", err);
    return NextResponse.json({ error: "Failed to update booking" }, { status: 500 });
  }
}
