import { NextRequest, NextResponse } from "next/server";
import { getSessionUserFromRequest } from "@/lib/auth";
import { listBookings } from "@/lib/db";
import { detectBookingConflicts } from "@/lib/conflicts";

export const runtime = "edge";

export async function GET(request: NextRequest) {
  try {
    const user = await getSessionUserFromRequest(request);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = request.nextUrl;
    const date = (searchParams.get("date") || "").trim();
    const endDate = (searchParams.get("endDate") || date).trim();
    const startTime = (searchParams.get("startTime") || "").trim();
    const endTime = (searchParams.get("endTime") || "").trim();
    const timeRange = (searchParams.get("timeRange") || "").trim();
    const excludeRef = (searchParams.get("excludeRef") || "").trim();
    const photographerRequired =
      searchParams.get("photographerRequired") === "true";
    const staffIdsRaw = (searchParams.get("staffIds") || "").trim();
    const assignedStaffIds = staffIdsRaw
      ? staffIdsRaw.split(",").map((id) => id.trim()).filter(Boolean)
      : [];

    if (!date) {
      return NextResponse.json(
        {
          hasConflicts: false,
          scheduleOverlaps: [],
          photographerConflicts: [],
          crewConflictsByUserId: {},
        },
        { status: 200 }
      );
    }

    const allBookings = await listBookings();
    const report = detectBookingConflicts({
      allBookings,
      date,
      endDate,
      startTime,
      endTime,
      timeRange,
      photographerRequired,
      assignedStaffIds,
      excludeReference: excludeRef,
    });

    return NextResponse.json(report, { status: 200 });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Failed to check schedule conflicts.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
