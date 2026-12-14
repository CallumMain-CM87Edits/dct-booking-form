import { NextRequest, NextResponse } from "next/server";
import { getSessionUserFromRequest } from "@/lib/auth";
import { readJsonBody } from "@/lib/http-json";
import { insertDiaryEvent, listDiaryEvents } from "@/lib/db";

export const runtime = "edge";

interface CreateDiaryEventBody extends Record<string, unknown> {
  title?: unknown;
  eventType?: unknown;
  startDate?: unknown;
  endDate?: unknown;
  notes?: unknown;
}

function isIsoDate(val: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(val)) return false;
  const [y, m, d] = val.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export async function GET(request: NextRequest) {
  try {
    const user = await getSessionUserFromRequest(request);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const events = await listDiaryEvents();
    return NextResponse.json({ events }, { status: 200 });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Failed to load holiday & travel diary items.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await getSessionUserFromRequest(request);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (user.role !== "ADMIN") {
      return NextResponse.json(
        { error: "Only Admin users can create holiday or travel diary items." },
        { status: 403 }
      );
    }

    const body = (await readJsonBody<CreateDiaryEventBody>(request)) || {};
    const rawTitle = typeof body.title === "string" ? body.title.trim() : "";
    const rawType = typeof body.eventType === "string" ? body.eventType.trim() : "";
    const startDate = typeof body.startDate === "string" ? body.startDate.trim() : "";
    const endDateRaw = typeof body.endDate === "string" ? body.endDate.trim() : "";
    const notes = typeof body.notes === "string" ? body.notes.trim() : "";

    const eventType: "Holiday" | "Travel" | null =
      rawType === "Holiday" || rawType === "Travel" ? rawType : null;

    if (!eventType) {
      return NextResponse.json(
        { error: "Event type must be either Holiday or Travel." },
        { status: 400 }
      );
    }

    if (!isIsoDate(startDate)) {
      return NextResponse.json(
        { error: "Please provide a valid start date (YYYY-MM-DD)." },
        { status: 400 }
      );
    }

    const endDate = endDateRaw || startDate;
    if (!isIsoDate(endDate)) {
      return NextResponse.json(
        { error: "Please provide a valid end date (YYYY-MM-DD)." },
        { status: 400 }
      );
    }

    if (endDate < startDate) {
      return NextResponse.json(
        { error: "End date cannot be earlier than start date." },
        { status: 400 }
      );
    }

    const title =
      rawTitle ||
      (eventType === "Holiday"
        ? `${user.name} — Holiday`
        : `${user.name} — Travel`);

    // Always owned by the authenticated Admin creating it (self-only)
    const created = await insertDiaryEvent({
      title,
      eventType,
      startDate,
      endDate,
      notes: notes || undefined,
      ownerId: user.id,
      ownerName: user.name,
      ownerEmail: user.email,
    });

    return NextResponse.json({ event: created }, { status: 201 });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Failed to save holiday or travel diary item.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
