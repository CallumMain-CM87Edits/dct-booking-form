import { NextRequest, NextResponse } from "next/server";
import { getSessionUserFromRequest } from "@/lib/auth";
import { insertBooking, listBookings } from "@/lib/db";
import { sendBookingSubmittedEmail } from "@/lib/email";

export const runtime = "edge";

function generateBookingReference(): string {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, "0");
  const d = String(now.getUTCDate()).padStart(2, "0");
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `EV-${y}${m}${d}-${rand}`;
}

export async function GET(req: NextRequest) {
  try {
    const user = await getSessionUserFromRequest(req);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const bookings = await listBookings();
    return NextResponse.json({ bookings });
  } catch (err) {
    console.error("[GET /api/bookings] Error:", err);
    return NextResponse.json({ error: "Failed to load bookings" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getSessionUserFromRequest(req);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = (await req.json()) as Record<string, unknown>;
    const projectTitle = String(body.projectTitle ?? "").trim();
    const brand = String(body.brand ?? "Energy Voice").trim();
    const projectType = String(body.projectType ?? "Interview / Talking Head").trim();
    const date = String(body.date ?? "").trim();
    const endDate = body.endDate ? String(body.endDate).trim() : null;
    const timeRange = String(body.timeRange ?? "09:00 - 17:00").trim();
    const location = String(body.location ?? "").trim();
    const isOnline = Boolean(body.isOnline);
    const photographerRequired = Boolean(body.photographerRequired);
    const bookingDetails = String(body.bookingDetails ?? "").trim();

    if (!projectTitle || !date || !bookingDetails) {
      return NextResponse.json(
        { error: "Project title, date, and booking details are required." },
        { status: 400 }
      );
    }

    const reference = generateBookingReference();
    const created = await insertBooking({
      id: reference,
      reference,
      status: "Pending",
      projectTitle,
      brand,
      projectType,
      date,
      endDate,
      timeRange,
      location: location || (isOnline ? "Microsoft Teams" : "TBC"),
      isOnline,
      photographerRequired,
      bookingDetails,
      requesterName: user.name,
      requesterEmail: user.email,
    });

    await sendBookingSubmittedEmail({
      reference: created.reference,
      projectTitle: created.projectTitle,
      brand: created.brand,
      projectType: created.projectType,
      date: created.date,
      endDate: created.endDate,
      timeRange: created.timeRange,
      location: created.location,
      isOnline: created.isOnline,
      photographerRequired: created.photographerRequired,
      bookingDetails: created.bookingDetails,
      requesterName: created.requesterName,
      requesterEmail: created.requesterEmail,
    });

    return NextResponse.json({ booking: created }, { status: 201 });
  } catch (err) {
    console.error("[POST /api/bookings] Error:", err);
    return NextResponse.json({ error: "Failed to submit booking" }, { status: 500 });
  }
}
