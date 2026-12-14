import { NextRequest, NextResponse } from "next/server";
import { bookingFormSchema, BookingSubmissionResult } from "@/types/booking";
import { generateBookingReference } from "@/lib/utils";
import { getDefaultAddressForLocationMode, isRemoteLocationMode } from "@/types/booking";
import {
  insertBooking,
  listBookings,
  findBookingByRef,
  listStaffUsers,
} from "@/lib/db";
import { getSessionUserFromRequest } from "@/lib/auth";
import { notifyBookingSubmitted } from "@/lib/email";
import { readJsonBody } from "@/lib/http-json";

export const runtime = "edge";

export async function GET(request: NextRequest) {
  try {
    const user = await getSessionUserFromRequest(request);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const [bookings, staffMembers] = await Promise.all([
      listBookings(),
      listStaffUsers(),
    ]);

    return NextResponse.json(
      {
        bookings,
        staffMembers,
        currentUser: user,
      },
      { status: 200 }
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Database error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await getSessionUserFromRequest(request);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const rawBody = await readJsonBody(request);
    const validation = bookingFormSchema.safeParse(rawBody);

    if (!validation.success) {
      return NextResponse.json(
        {
          error: "Validation failed",
          details: validation.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const data = validation.data;
    const submittedAt = new Date().toISOString();

    let reference = generateBookingReference(data.brand, data.date);
    for (let attempt = 0; attempt < 5; attempt++) {
      const existing = await findBookingByRef(reference);
      if (!existing) break;
      reference = generateBookingReference(data.brand, data.date);
    }

    const formattedBookingType =
      data.brand === "E-FWD" && data.efwdFormat
        ? `${data.efwdFormat} — ${data.bookingType}`
        : data.bookingType;

    const normalizedAdditionalStaff = Array.isArray(data.additionalStaff)
      ? data.additionalStaff.filter(Boolean).join(", ") || undefined
      : data.additionalStaff?.trim() || undefined;

    const record: BookingSubmissionResult = {
      id: crypto.randomUUID(),
      reference,
      status: "Pending",
      companyName: (typeof (rawBody as { companyName?: unknown } | null)?.companyName === "string" ? ((rawBody as { companyName?: string }).companyName || "").trim() : undefined) || undefined,
      classification: data.classification,
      requesterName: data.requesterName,
      requesterEmail: data.requesterEmail,
      brand: data.brand,
      efwdFormat: data.brand === "E-FWD" ? data.efwdFormat : undefined,
      bookingType: formattedBookingType,
      bookingDetails: data.bookingDetails,
      deliverables: data.deliverables?.trim() || undefined,
      date: data.date,
      endDate: data.endDate || data.date,
      timeRange: `${data.startTime} - ${data.endTime}`,
      locationMode: data.locationMode,
      locationAddress: isRemoteLocationMode(data.locationMode)
        ? undefined
        : data.locationAddress?.trim() ||
          getDefaultAddressForLocationMode(data.locationMode) ||
          undefined,
      photographerRequired: data.photographerRequired,
      additionalStaff: normalizedAdditionalStaff,
      assignedStaff: [],
      staffMasterUrl: data.staffMasterUrl?.trim() || undefined,
      meetingTranscriptUrl: data.meetingTranscriptUrl?.trim() || undefined,
      meetingNotes: data.meetingNotes?.trim() || undefined,
      notes: data.notes,
      createdByEmail: user.email,
      submittedAt,
    };

    await insertBooking(record);
    await notifyBookingSubmitted(record, request.nextUrl.origin);

    return NextResponse.json(record, { status: 201 });
  } catch (err: unknown) {
    const message =
      err instanceof Error
        ? err.message
        : "Failed to persist booking record to D1 database.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
