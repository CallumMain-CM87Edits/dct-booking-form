import { NextResponse } from "next/server";
import { bookingFormSchema, BookingSubmissionResult } from "@/types/booking";
import { generateBookingReference } from "@/lib/utils";
import { saveBooking, listBookings, listAssignableStaff, findBookingByRef } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

export const runtime = "edge";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const [bookings, staffMembers] = await Promise.all([
      listBookings(),
      listAssignableStaff(),
    ]);
    return NextResponse.json({ bookings, staffMembers, currentUser: user }, { status: 200 });
  } catch {
    return NextResponse.json({ error: "Failed to load booking queue." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const rawData = await request.json();
    const parsed = bookingFormSchema.safeParse(rawData);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid submission data", issues: parsed.error.format() },
        { status: 400 }
      );
    }

    const { data } = parsed;
    const year = new Date(data.date).getFullYear();

    let reference = generateBookingReference(data.brand, year);
    for (let attempt = 0; attempt < 5; attempt++) {
      const collision = await findBookingByRef(reference);
      if (!collision) break;
      reference = generateBookingReference(data.brand, year);
    }

    const combinedBookingType =
      data.brand === "E-FWD" && data.efwdFormat
        ? (`${data.efwdFormat} (${data.bookingType})` as BookingSubmissionResult["bookingType"])
        : data.bookingType;

    const record: BookingSubmissionResult = {
      reference,
      status: "Pending",
      classification: data.classification,
      brand: data.brand,
      efwdFormat: data.brand === "E-FWD" ? data.efwdFormat : undefined,
      bookingType: combinedBookingType,
      date: data.date,
      endDate: data.endDate || data.date,
      timeRange: `${data.startTime} - ${data.endTime}`,
      bookingDetails: data.bookingDetails,
      requesterName: data.requesterName,
      requesterEmail: data.requesterEmail,
      createdByEmail: user.email,
      locationMode: data.locationMode,
      locationAddress: data.locationAddress,
      photographerRequired: data.photographerRequired,
      additionalStaff: [],
      assignedStaff: [],
      notes: data.notes,
      createdAt: new Date().toISOString(),
    };

    await saveBooking(record);

    return NextResponse.json(record, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Internal scheduling service failure." }, { status: 500 });
  }
}
