import { NextRequest, NextResponse } from "next/server";
import { getRequestContext } from "@cloudflare/next-on-pages";
import { getSessionUserFromRequest } from "@/lib/auth";
import {
  checkEdgeRateLimit,
  getClientIp,
  rateLimitExceededResponse,
} from "@/lib/rate-limit";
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

const MONTHS: Record<string, number> = {
  jan: 1, january: 1,
  feb: 2, february: 2,
  mar: 3, march: 3,
  apr: 4, april: 4,
  may: 5,
  jun: 6, june: 6,
  jul: 7, july: 7,
  aug: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  oct: 10, october: 10,
  nov: 11, november: 11,
  dec: 12, december: 12,
};

function resolveDateFromPrompt(
  aiDateRaw: string,
  prompt: string,
  now: Date
): string {
  const todayIso = now.toISOString().split("T")[0];
  const currentYear = now.getUTCFullYear();
  const currentMonth = now.getUTCMonth() + 1;
  const currentDay = now.getUTCDate();

  const isoMatch = aiDateRaw.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (isoMatch) {
    let year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      if (year < currentYear) {
        year =
          month < currentMonth || (month === currentMonth && day < currentDay)
            ? currentYear + 1
            : currentYear;
      }
      return `${String(year).padStart(4, "0")}-${String(month).padStart(
        2,
        "0"
      )}-${String(day).padStart(2, "0")}`;
    }
  }

  const monthFirst = prompt.match(
    /\b(january|jan|february|feb|march|mar|april|apr|may|june|jun|july|jul|august|aug|september|sept|sep|october|oct|november|nov|december|dec)\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s*(\d{4}))?\b/i
  );
  const dayFirst = prompt.match(
    /\b(\d{1,2})(?:st|nd|rd|th)?\s+(?:of\s+)?(january|jan|february|feb|march|mar|april|apr|may|june|jun|july|jul|august|aug|september|sept|sep|october|oct|november|nov|december|dec)(?:,?\s*(\d{4}))?\b/i
  );

  let monthNum = 0;
  let dayNum = 0;
  let explicitYear = 0;

  if (monthFirst) {
    monthNum = MONTHS[monthFirst[1].toLowerCase()] || 0;
    dayNum = Number(monthFirst[2]);
    explicitYear = monthFirst[3] ? Number(monthFirst[3]) : 0;
  } else if (dayFirst) {
    dayNum = Number(dayFirst[1]);
    monthNum = MONTHS[dayFirst[2].toLowerCase()] || 0;
    explicitYear = dayFirst[3] ? Number(dayFirst[3]) : 0;
  }

  if (monthNum >= 1 && monthNum <= 12 && dayNum >= 1 && dayNum <= 31) {
    const year =
      explicitYear >= currentYear
        ? explicitYear
        : monthNum < currentMonth ||
          (monthNum === currentMonth && dayNum < currentDay)
        ? currentYear + 1
        : currentYear;
    return `${String(year).padStart(4, "0")}-${String(monthNum).padStart(
      2,
      "0"
    )}-${String(dayNum).padStart(2, "0")}`;
  }

  if (/\btomorrow\b/i.test(prompt)) {
    const d = new Date(now);
    d.setUTCDate(d.getUTCDate() + 1);
    return d.toISOString().split("T")[0];
  }
  if (/\btoday\b/i.test(prompt)) {
    return todayIso;
  }

  return "";
}

function resolveLocationFromPrompt(
  aiAddressRaw: string,
  prompt: string
): string {
  if (aiAddressRaw.trim()) return aiAddressRaw.trim();

  const atMatch = prompt.match(
    /\b(?:at|in)\s+([A-Za-z0-9][A-Za-z0-9\s&',.-]{2,60}?)(?=\s+(?:on|from|for|with|no|without|starting|at\s+\d|$)|[.,;]|$)/i
  );
  if (atMatch && atMatch[1]) {
    return atMatch[1].trim();
  }
  return "";
}

function unwrapAiPayload(aiResponse: unknown): Record<string, unknown> | null {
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

function normalizeExtractedFields(
  raw: Record<string, unknown>,
  originalPrompt: string,
  now: Date
) {
  const promptLower = originalPrompt.toLowerCase();

  const rawFormat = String(raw.efwdFormat || "").trim().toUpperCase();
  let matchedFormat =
    EFWD_FORMATS.find((f) => f === rawFormat) ||
    EFWD_FORMATS.find((f) => promptLower.includes(f.toLowerCase())) ||
    "";

  const rawBrand = String(raw.brand || "").trim();
  const brand: "Energy Voice" | "E-FWD" | "Bunkered" | "Scots Mag" =
    rawBrand === "Bunkered" || promptLower.includes("bunkered")
      ? "Bunkered"
      : rawBrand === "Scots Mag" || promptLower.includes("scots mag") || promptLower.includes("scots magazine")
      ? "Scots Mag"
      : rawBrand === "E-FWD" ||
        matchedFormat !== "" ||
        promptLower.includes("e-fwd") ||
        promptLower.includes("efwd")
      ? "E-FWD"
      : "Energy Voice";

  if (brand !== "E-FWD") {
    matchedFormat = "";
  }

  const rawClass = String(raw.classification || "").trim();
  const classification: "Editorial" | "Commercial" =
    rawClass === "Commercial" ||
    /\b(commercial|sponsored|sponsor|advertorial|paid)\b/i.test(originalPrompt)
      ? "Commercial"
      : "Editorial";

  const rawType = String(raw.bookingType || "").trim();
  const bookingType =
    BOOKING_TYPES.find((t) => t.toLowerCase() === rawType.toLowerCase()) ||
    "Record and Edit";

  const resolvedStartDate = resolveDateFromPrompt(
    String(raw.date || ""),
    originalPrompt,
    now
  );
  const resolvedEndDate =
    resolveDateFromPrompt(String(raw.endDate || ""), originalPrompt, now) ||
    resolvedStartDate;

  const resolvedAddress = resolveLocationFromPrompt(
    String(raw.locationAddress || ""),
    originalPrompt
  );
  const isExplicitlyRemote = /\b(riverside|zencastr|online only|teams|zoom|remote|virtual)\b/i.test(
    originalPrompt
  );
  const locationMode:
    | "Physical Location"
    | "Aberdeen Studio"
    | "Dundee Studio"
    | "Fleet Street"
    | "Riverside/Zencastr" =
    /\baberdeen studio\b/i.test(originalPrompt)
      ? "Aberdeen Studio"
      : /\bdundee studio\b/i.test(originalPrompt)
      ? "Dundee Studio"
      : /\bfleet street\b/i.test(originalPrompt)
      ? "Fleet Street"
      : !isExplicitlyRemote &&
        (String(raw.locationMode || "").trim() === "Physical Location" ||
          resolvedAddress.length > 0)
      ? "Physical Location"
      : "Riverside/Zencastr";

  const explicitNoPhoto =
    /\b(no|without|don't need|do not need|not needing)\s+(a\s+)?(photographer|photography|stills)\b/i.test(
      originalPrompt
    );
  const photographerRequired = explicitNoPhoto
    ? false
    : typeof raw.photographerRequired === "boolean"
    ? raw.photographerRequired
    : /\b(photographer|photography|stills|eve conroy)\b/i.test(originalPrompt);

  const bookingDetails =
    String(raw.bookingDetails || "").trim() || originalPrompt.trim();

  return {
    classification,
    brand,
    efwdFormat: matchedFormat,
    bookingType,
    bookingDetails,
    deliverables: String(raw.deliverables || "").trim(),
    date: resolvedStartDate,
    endDate: resolvedEndDate,
    startTime: String(raw.startTime || "").trim(),
    endTime: String(raw.endTime || "").trim(),
    locationMode,
    locationAddress:
      locationMode === "Aberdeen Studio"
        ? "Aberdeen Journals Office, Broad Street, Aberdeen"
        : locationMode === "Dundee Studio"
        ? "Meadowside Office, DC Thomson, Dundee"
        : locationMode === "Fleet Street"
        ? "DC Thomson Fleet Street Office, London"
        : locationMode === "Physical Location"
        ? resolvedAddress
        : "",
    photographerRequired,
    notes: String(raw.notes || "").trim(),
    missingInfo: Array.isArray(raw.missingInfo)
      ? raw.missingInfo.map((item) => String(item).trim()).filter(Boolean)
      : [],
  };
}

export async function POST(request: NextRequest) {
  try {
    const user = await getSessionUserFromRequest(request);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const ip = getClientIp(request);
    const rl = checkEdgeRateLimit({
      key: `ai-assist:${user.id}:${ip}`,
      limit: 15,
      windowMs: 60_000,
    });
    if (!rl.allowed) {
      return rateLimitExceededResponse(
        rl.retryAfterSec,
        "AI intake rate limit reached. Please wait a minute before generating another draft."
      );
    }

    const body = (await request.json().catch(() => null)) as {
      text?: unknown;
    } | null;
    const rawText = typeof body?.text === "string" ? body.text.trim() : "";

    if (!rawText || rawText.length < 6) {
      return NextResponse.json(
        { error: "Please describe the booking you want to create." },
        { status: 400 }
      );
    }

    const { env } = getRequestContext();
    const ai = (env as unknown as { AI?: WorkersAiBinding }).AI;

    if (!ai || typeof ai.run !== "function") {
      return NextResponse.json(
        {
          error:
            'Cloudflare Workers AI binding "AI" is not configured under Pages -> Settings -> Functions.',
        },
        { status: 500 }
      );
    }

    const model =
      (env as unknown as { WORKERS_AI_MODEL?: string }).WORKERS_AI_MODEL ||
      "@cf/meta/llama-3.3-70b-instruct-fp8-fast";

    const now = new Date();
    const todayIso = now.toISOString().split("T")[0];
    const dayOfWeek = now.toLocaleDateString("en-GB", {
      weekday: "long",
      timeZone: "UTC",
    });

    const systemPrompt = [
      "You are a video production booking assistant for Energy Voice and E-FWD.",
      `Today's exact date is ${dayOfWeek}, ${todayIso}.`,
      "Convert the user's request into a flat JSON object with these exact keys:",
      JSON.stringify({
        classification: "Editorial | Commercial",
        brand: "Energy Voice | E-FWD | Bunkered | Scots Mag",
        efwdFormat: `One of [${EFWD_FORMATS.join(", ")}] if E-FWD, otherwise ""`,
        bookingType: `One of [${BOOKING_TYPES.join(", ")}]`,
        bookingDetails:
          "Clear 2-3 sentence production brief describing the client/subject, series, and shoot",
        deliverables:
          "Expected video/social deliverables if mentioned, otherwise ''",
        date: `YYYY-MM-DD start date (relative to ${todayIso})`,
        endDate: `YYYY-MM-DD end date (same as date for single-day shoots)`,
        startTime: "HH:MM (24-hour) if mentioned, otherwise ''",
        endTime: "HH:MM (24-hour) if mentioned, otherwise ''",
        locationMode: "Physical Location | Aberdeen Studio | Dundee Studio | Fleet Street | Riverside/Zencastr",
        locationAddress:
          "Full venue/building and city (e.g. '3T Base, Aberdeen'), or '' if online",
        photographerRequired: false,
        notes: "Any extra logistical notes",
        missingInfo: ["Short reminders for any key fields still missing"],
      }),
      `Allowed classifications: ${CLASSIFICATIONS.join(", ")}.`,
      `Allowed brands: ${BRANDS.join(", ")}. If any E-FWD format (such as BIG STEP FWD, FWD THINKING, LINKEDIN CINEMATIC SHOWCASE, FWD BUSINESS FILM) is mentioned, set brand to 'E-FWD' and efwdFormat to that exact uppercase format.`,
    ].join("\n");

    const aiResponse = await ai.run(model, {
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: rawText.slice(0, 6000) },
      ],
      temperature: 0.1,
      max_tokens: 900,
      response_format: { type: "json_object" },
    });

    const unwrapped = unwrapAiPayload(aiResponse);
    if (!unwrapped) {
      return NextResponse.json(
        { error: "AI returned an unreadable response. Please retry." },
        { status: 502 }
      );
    }

    const normalized = normalizeExtractedFields(unwrapped, rawText, now);
    return NextResponse.json({ result: normalized }, { status: 200 });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Workers AI request failed.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
