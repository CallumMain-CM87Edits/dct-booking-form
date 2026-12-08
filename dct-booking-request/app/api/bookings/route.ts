import { NextResponse } from "next/server";
import { bookingFormSchema, BookingSubmissionResult } from "@/types/booking";
import { generateBookingReference } from "@/lib/utils";
import { MockSharePointAdapter, MockTrelloAdapter } from "@/lib/integrations/types";

// Removed: export const runtime = "edge"; (Not supported/needed by OpenNext / Cloudflare Next runtime)

export async function POST(request: Request) {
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
    const reference = generateBookingReference(data.brand, year);

    const record: BookingSubmissionResult = {
      reference,
      classification: data.classification,
      brand: data.brand,
      bookingType: data.bookingType,
      date: data.date,
      timeRange: `${data.startTime} - ${data.endTime}`,
      bookingDetails: data.bookingDetails,
      requesterName: data.requesterName,
      requesterEmail: data.requesterEmail,
      locationMode: data.locationMode,
      locationAddress: data.locationAddress,
      photographerRequired: data.photographerRequired,
      additionalStaff: data.additionalStaff,
      notes: data.notes,
      createdAt: new Date().toISOString(),
    };

    const integrations = [new MockSharePointAdapter(), new MockTrelloAdapter()];
    await Promise.allSettled(integrations.map((i) => i.syncBooking(record)));

    return NextResponse.json(record, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "Internal scheduling service failure." },
      { status: 500 }
    );
  }
}
