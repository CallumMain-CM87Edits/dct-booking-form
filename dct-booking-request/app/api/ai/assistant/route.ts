import { NextRequest, NextResponse } from "next/server";
import { getRequestContext } from "@cloudflare/next-on-pages";
import { getSessionUserFromRequest } from "@/lib/auth";
import { readJsonBody } from "@/lib/http-json";
import {
  checkEdgeRateLimit,
  getClientIp,
  rateLimitExceededResponse,
} from "@/lib/rate-limit";
import {
  findBookingByRef,
  insertDiaryEvent,
  listBookings,
  updateBookingDeliverableLinks,
  updateBookingDeliverablesAndMeeting,
} from "@/lib/db";
import { notifyBookingAssetLinksAdded } from "@/lib/asset-notifications";
import {
  BOOKING_TYPES,
  BRANDS,
  CLASSIFICATIONS,
  EFWD_FORMATS,
} from "@/types/booking";

export const runtime = "edge";

interface WorkersAiBinding {
  run: (
    model: string,
    inputs: {
      messages: Array<{ role: "system" | "user" | "assistant"; content: string }>;
      temperature?: number;
      max_tokens?: number;
      response_format?: { type: "json_object" };
    }
  ) => Promise<unknown>;
}

interface AssistantRequestBody extends Record<string, unknown> {
  text?: unknown;
  execute?: unknown;
  intent?: unknown;
  reference?: unknown;
  linkType?: unknown;
  url?: unknown;
  eventType?: unknown;
  title?: unknown;
  startDate?: unknown;
  endDate?: unknown;
  notes?: unknown;
  bookingDraft?: Record<string, unknown>;
}

function unwrapJsonObject(aiResponse: unknown): Record<string, unknown> | null {
  if (!aiResponse || typeof aiResponse !== "object") return null;
  const obj = aiResponse as Record<string, unknown>;
  const candidate =
    obj.response !== undefined
      ? obj.response
      : obj.result !== undefined
      ? obj.result
      : obj;

  if (candidate && typeof candidate === "object" && !Array.isArray(candidate)) {
    return candidate as Record<string, unknown>;
  }

  if (typeof candidate === "string") {
    const cleaned = candidate
      .replace(/^```json\s*/i, "")
      .replace(/^```\s*/i, "")
      .replace(/```\s*$/i, "")
      .trim();
    try {
      const parsed = JSON.parse(cleaned);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      const start = cleaned.indexOf("{");
      const end = cleaned.lastIndexOf("}");
      if (start !== -1 && end > start) {
        try {
          const sliced = JSON.parse(cleaned.slice(start, end + 1));
          if (sliced && typeof sliced === "object" && !Array.isArray(sliced)) {
            return sliced as Record<string, unknown>;
          }
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

function extractUrlFromText(text: string): string {
  const match = text.match(/https?:\/\/[^\s<>"')]+/i);
  return match ? match[0].trim() : "";
}

function extractReferenceFromText(text: string, knownRefs: string[]): string {
  const upper = text.toUpperCase();
  for (const ref of knownRefs) {
    if (ref && upper.includes(ref.toUpperCase())) {
      return ref;
    }
  }
  const fullRefMatch = upper.match(/\b(?:EV|EFWD)-\d{8}-[A-Z0-9]{4}\b/);
  if (fullRefMatch) return fullRefMatch[0];

  const shortMatch = text.match(/(?:booking|ref(?:erence)?|#)\s*([A-Za-z0-9-]{2,20})/i);
  if (shortMatch && shortMatch[1]) {
    const token = shortMatch[1].trim();
    const matched = knownRefs.find(
      (r) =>
        r.toUpperCase() === token.toUpperCase() ||
        r.toUpperCase().endsWith(`-${token.toUpperCase()}`)
    );
    return matched || token;
  }
  return "";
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

const MONTH_MAP: Record<string, number> = {
  jan: 0,
  january: 0,
  feb: 1,
  february: 1,
  mar: 2,
  march: 2,
  apr: 3,
  april: 3,
  may: 4,
  jun: 5,
  june: 5,
  jul: 6,
  july: 6,
  aug: 7,
  august: 7,
  sep: 8,
  sept: 8,
  september: 8,
  oct: 9,
  october: 9,
  nov: 10,
  november: 10,
  dec: 11,
  december: 11,
};

function formatUtcIso(year: number, monthZeroIdx: number, day: number): string | null {
  const dt = new Date(Date.UTC(year, monthZeroIdx, day));
  if (
    dt.getUTCFullYear() !== year ||
    dt.getUTCMonth() !== monthZeroIdx ||
    dt.getUTCDate() !== day
  ) {
    return null;
  }
  return `${String(dt.getUTCFullYear()).padStart(4, "0")}-${String(
    dt.getUTCMonth() + 1
  ).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;
}

function inferDiaryDateRangeFromText(
  text: string,
  refYear: number,
  refMonthZeroIdx: number
): { startDate: string; endDate: string } | null {
  const rangeRegex =
    /\b([a-z]+)\s+(\d{1,2})(?:st|nd|rd|th)?(?:\s*(?:to|-|–|—|through|until)\s*)([a-z]+)?\s*(\d{1,2})(?:st|nd|rd|th)?\b/i;
  const m = text.match(rangeRegex);
  if (!m) return null;

  const startMonthRaw = m[1].toLowerCase();
  const startDay = Number(m[2]);
  const endMonthRaw = (m[3] || m[1]).toLowerCase();
  const endDay = Number(m[4]);

  const startMonthIdx = MONTH_MAP[startMonthRaw];
  const endMonthIdx = MONTH_MAP[endMonthRaw];
  if (startMonthIdx === undefined || endMonthIdx === undefined) return null;

  // Choose start year: if startMonthIdx is earlier than refMonthZeroIdx (e.g. Jan when in Dec), next year; else refYear
  let startYear = refYear;
  if (startMonthIdx < refMonthZeroIdx - 1) {
    startYear = refYear + 1;
  }

  let endYear = startYear;
  if (endMonthIdx < startMonthIdx) {
    endYear = startYear + 1;
  }

  const startIso = formatUtcIso(startYear, startMonthIdx, startDay);
  const endIso = formatUtcIso(endYear, endMonthIdx, endDay);
  if (!startIso || !endIso) return null;

  return {
    startDate: startIso,
    endDate: endIso >= startIso ? endIso : startIso,
  };
}

function isHolidayOrTravelIntentText(text: string): {
  matched: boolean;
  eventType: "Holiday" | "Travel";
} {
  const isTravel =
    /\b(travel|travelling|traveling|flight|flights|fly|flying|train|trains|drive|driving|road\s*trip|commute|trip)\b/i.test(
      text
    ) && !/\b(holiday|holidays|annual\s*leave|vacation|time\s*off|pto|day\s*off|days\s*off)\b/i.test(text);

  const isHolidayOrLeave =
    /\b(holidays?|annual\s*leave|vacation|vacations|time\s*off|pto|day\s*off|days\s*off|off\s*work|out\s*of\s*office|ooo)\b/i.test(
      text
    );

  if (isHolidayOrLeave) {
    return { matched: true, eventType: "Holiday" };
  }
  if (isTravel) {
    return { matched: true, eventType: "Travel" };
  }
  return { matched: false, eventType: "Holiday" };
}


export async function POST(request: NextRequest) {
  try {
    const user = await getSessionUserFromRequest(request);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const ip = getClientIp(request);
    const rl = checkEdgeRateLimit({
      key: `ai-assistant:${user.id}:${ip}`,
      limit: 20,
      windowMs: 60_000,
    });
    if (!rl.allowed) {
      return rateLimitExceededResponse(
        rl.retryAfterSec,
        "AI assistant rate limit reached. Please wait a minute and try again."
      );
    }

    const body = (await readJsonBody<AssistantRequestBody>(request)) || {};
    const executeNow = Boolean(body.execute);
    const rawText = typeof body.text === "string" ? body.text.trim() : "";

    // Direct execution branch when user confirms an action (such as adding a link or diary item)
    if (executeNow) {
      const intent = typeof body.intent === "string" ? body.intent : "";

      if (intent === "add_diary_event") {
        if (user.role !== "ADMIN") {
          return NextResponse.json(
            { error: "Only Admin users can add holiday or travel items to the diary." },
            { status: 403 }
          );
        }

        const eventType: "Holiday" | "Travel" =
          body.eventType === "Travel" ? "Travel" : "Holiday";
        const startDate = typeof body.startDate === "string" ? body.startDate.trim() : "";
        const endDate =
          typeof body.endDate === "string" && body.endDate.trim()
            ? body.endDate.trim()
            : startDate;
        const title =
          typeof body.title === "string" && body.title.trim()
            ? body.title.trim()
            : `${user.name} — ${eventType}`;
        const notes = typeof body.notes === "string" ? body.notes.trim() : "";

        if (!isIsoDate(startDate) || !isIsoDate(endDate) || endDate < startDate) {
          return NextResponse.json(
            { error: "Please provide valid start and end dates (YYYY-MM-DD) for the diary item." },
            { status: 400 }
          );
        }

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

        return NextResponse.json(
          {
            executed: true,
            intent: "add_diary_event",
            message: `Added ${eventType} "${created.title}" (${created.startDate}${
              created.endDate !== created.startDate ? ` to ${created.endDate}` : ""
            }) to the calendar for ${user.name}.`,
            diaryEvent: created,
          },
          { status: 201 }
        );
      }

      if (intent === "add_booking_link") {
        const refInput = typeof body.reference === "string" ? body.reference.trim() : "";
        const urlInput = typeof body.url === "string" ? body.url.trim() : "";
        const linkType =
          typeof body.linkType === "string" ? body.linkType : "frameio";

        if (!refInput) {
          return NextResponse.json(
            { error: "Booking reference is required to attach a link." },
            { status: 400 }
          );
        }
        if (!urlInput || !/^https?:\/\/.+/i.test(urlInput)) {
          return NextResponse.json(
            { error: "Please provide a valid http(s) URL to attach." },
            { status: 400 }
          );
        }

        const existing = await findBookingByRef(refInput);
        if (!existing) {
          return NextResponse.json(
            { error: `Booking "${refInput}" was not found.` },
            { status: 404 }
          );
        }

        const isStaffOrAdmin = user.role === "ADMIN" || user.role === "AV_STAFF";
        const userEmail = user.email.trim().toLowerCase();
        const isOwner =
          existing.requesterEmail?.trim().toLowerCase() === userEmail ||
          existing.createdByEmail?.trim().toLowerCase() === userEmail;

        if (!isStaffOrAdmin && !isOwner) {
          return NextResponse.json(
            { error: "You do not have permission to update links on this booking." },
            { status: 403 }
          );
        }

        if (linkType === "sharepoint") {
          const prevSharepoint = (existing.sharepointUrl || "").trim();
          await updateBookingDeliverableLinks(existing.reference, {
            staffMasterUrl: existing.staffMasterUrl || null,
            frameioUrl: existing.frameioUrl || null,
            sharepointUrl: urlInput,
          });
          if (urlInput !== prevSharepoint) {
            await notifyBookingAssetLinksAdded({
              booking: existing,
              sharepointAddedUrl: urlInput,
              updatedByName: user.name,
              origin: request.nextUrl.origin,
            });
          }
        } else if (linkType === "transcript") {
          await updateBookingDeliverablesAndMeeting(existing.reference, {
            deliverables: existing.deliverables || null,
            meetingTranscriptUrl: urlInput,
            meetingNotes: existing.meetingNotes || null,
          });
        } else if (linkType === "staff_master") {
          await updateBookingDeliverableLinks(existing.reference, {
            staffMasterUrl: urlInput,
            frameioUrl: existing.frameioUrl || null,
            sharepointUrl: existing.sharepointUrl || null,
          });
        } else {
          const prevFrameio = (existing.frameioUrl || "").trim();
          await updateBookingDeliverableLinks(existing.reference, {
            staffMasterUrl: existing.staffMasterUrl || null,
            frameioUrl: urlInput,
            sharepointUrl: existing.sharepointUrl || null,
          });
          if (urlInput !== prevFrameio) {
            await notifyBookingAssetLinksAdded({
              booking: existing,
              frameioAddedUrl: urlInput,
              updatedByName: user.name,
              origin: request.nextUrl.origin,
            });
          }
        }

        return NextResponse.json(
          {
            executed: true,
            intent: "add_booking_link",
            message: `Attached link to booking ${existing.reference}.`,
            reference: existing.reference,
          },
          { status: 200 }
        );
      }
    }

    if (!rawText || rawText.length < 4) {
      return NextResponse.json(
        { error: "Please enter a request for the AI assistant." },
        { status: 400 }
      );
    }

    const allBookings = await listBookings().catch(() => []);
    const knownRefs = allBookings.map((b) => b.reference);
    const detectedUrl = extractUrlFromText(rawText);
    const detectedRef = extractReferenceFromText(rawText, knownRefs);

    const { env } = getRequestContext();
    const ai = (env as unknown as { AI?: WorkersAiBinding }).AI;

    const now = new Date();
    const todayIso = now.toISOString().split("T")[0];
    const inferredDiary = isHolidayOrTravelIntentText(rawText);
    const inferredRange = inferDiaryDateRangeFromText(
      rawText,
      now.getUTCFullYear(),
      now.getUTCMonth()
    );

    if (inferredDiary.matched) {
      const startDate = inferredRange?.startDate || todayIso;
      const endDate = inferredRange?.endDate || startDate;
      return NextResponse.json(
        {
          intent: "add_diary_event",
          diaryDraft: {
            eventType: inferredDiary.eventType,
            title: `${user.name} — ${inferredDiary.eventType}`,
            startDate,
            endDate,
            notes: rawText,
          },
        },
        { status: 200 }
      );
    }

    if (!ai || typeof ai.run !== "function") {
      // Fallback heuristic if Workers AI binding isn't present in local/dev
      if (/\b(holiday|annual leave|vacation|off sick|time off|travel|flight|train|travelling|traveling)\b/i.test(rawText)) {
        const inferredType: "Holiday" | "Travel" = /\b(travel|flight|train|travelling|traveling)\b/i.test(rawText)
          ? "Travel"
          : "Holiday";
        return NextResponse.json(
          {
            intent: "add_diary_event",
            diaryDraft: {
              eventType: inferredType,
              title: `${user.name} — ${inferredType}`,
              startDate: todayIso,
              endDate: todayIso,
              notes: rawText,
            },
          },
          { status: 200 }
        );
      }

      if (detectedUrl || /\b(link|frame\.?io|sharepoint|transcript|attach|add)\b/i.test(rawText)) {
        const linkType = /sharepoint|image|photo/i.test(rawText)
          ? "sharepoint"
          : /transcript|teams|recap/i.test(rawText)
          ? "transcript"
          : "frameio";
        return NextResponse.json(
          {
            intent: "add_booking_link",
            linkDraft: {
              reference: detectedRef,
              linkType,
              url: detectedUrl,
              summary: rawText,
            },
          },
          { status: 200 }
        );
      }

      return NextResponse.json(
        {
          intent: "create_booking",
          bookingPrompt: rawText,
        },
        { status: 200 }
      );
    }

    const model =
      (env as unknown as { WORKERS_AI_MODEL?: string }).WORKERS_AI_MODEL ||
      "@cf/meta/llama-3.3-70b-instruct-fp8-fast";

    const systemPrompt = [
      "You are an assistant for the Energy Video Production Desk.",
      `Today's date is ${todayIso}.`,
      "Classify the user's message into one of three intents:",
      "1. 'create_booking': user wants to create or book a new video/event/podcast/shoot booking.",
      "2. 'add_booking_link': user wants to add or attach a URL/link (Frame.io, SharePoint, transcript, master link) to an existing booking.",
      "3. 'add_diary_event': user wants to log a personal Holiday or Travel day on the calendar/diary.",
      "Return ONLY a JSON object with this shape:",
      JSON.stringify({
        intent: "create_booking | add_booking_link | add_diary_event",
        reference: "Existing booking reference if add_booking_link, else ''",
        linkType: "frameio | sharepoint | transcript | staff_master",
        url: "URL if add_booking_link, else ''",
        eventType: "Holiday | Travel",
        title: "Short title for diary event (e.g. 'Annual Leave' or 'Aberdeen to London Travel')",
        startDate: `YYYY-MM-DD (relative to ${todayIso})`,
        endDate: `YYYY-MM-DD (same as startDate if single day)`,
        notes: "Extra notes",
      }),
      `Known booking references: ${knownRefs.slice(0, 40).join(", ")}.`,
      `Booking brands: ${BRANDS.join(", ")}. Classifications: ${CLASSIFICATIONS.join(", ")}. Types: ${BOOKING_TYPES.join(", ")}. E-FWD formats: ${EFWD_FORMATS.join(", ")}.`,
    ].join("\n");

    const aiResponse = await ai.run(model, {
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: rawText.slice(0, 6000) },
      ],
      temperature: 0.1,
      max_tokens: 500,
      response_format: { type: "json_object" },
    });

    const parsed = unwrapJsonObject(aiResponse) || {};
    const rawIntent = String(parsed.intent || "").trim();

    if (rawIntent === "add_diary_event") {
      const eventType: "Holiday" | "Travel" =
        parsed.eventType === "Travel" || /\b(travel|flight|train|travelling|traveling)\b/i.test(rawText)
          ? "Travel"
          : "Holiday";
      const startDate =
        inferredRange?.startDate ||
        (typeof parsed.startDate === "string" && isIsoDate(parsed.startDate.trim())
          ? parsed.startDate.trim()
          : todayIso);
      const endDate =
        inferredRange?.endDate ||
        (typeof parsed.endDate === "string" &&
        isIsoDate(parsed.endDate.trim()) &&
        parsed.endDate.trim() >= startDate
          ? parsed.endDate.trim()
          : startDate);
      const title =
        typeof parsed.title === "string" && parsed.title.trim()
          ? parsed.title.trim()
          : `${user.name} — ${eventType}`;

      return NextResponse.json(
        {
          intent: "add_diary_event",
          diaryDraft: {
            eventType,
            title,
            startDate,
            endDate,
            notes:
              typeof parsed.notes === "string" && parsed.notes.trim()
                ? parsed.notes.trim()
                : "",
          },
        },
        { status: 200 }
      );
    }

    if (rawIntent === "add_booking_link") {
      const refResolved =
        (typeof parsed.reference === "string" && parsed.reference.trim()) ||
        detectedRef;
      const urlResolved =
        (typeof parsed.url === "string" && parsed.url.trim()) || detectedUrl;
      const linkType =
        typeof parsed.linkType === "string" &&
        ["frameio", "sharepoint", "transcript", "staff_master"].includes(
          parsed.linkType.trim()
        )
          ? parsed.linkType.trim()
          : /sharepoint|image|photo/i.test(rawText)
          ? "sharepoint"
          : /transcript|teams|recap/i.test(rawText)
          ? "transcript"
          : "frameio";

      return NextResponse.json(
        {
          intent: "add_booking_link",
          linkDraft: {
            reference: refResolved,
            linkType,
            url: urlResolved,
            summary: rawText,
          },
        },
        { status: 200 }
      );
    }

    return NextResponse.json(
      {
        intent: "create_booking",
        bookingPrompt: rawText,
      },
      { status: 200 }
    );
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "AI assistant request failed.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
