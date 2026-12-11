import { NextRequest, NextResponse } from "next/server";
import { getRequestContext } from "@cloudflare/next-on-pages";
import { getSessionUserFromRequest } from "@/lib/auth";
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
  ) => Promise<{ response?: string } | Record<string, unknown>>;
}

function extractJsonObject(raw: string): Record<string, unknown> | null {
  const cleaned = raw
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();

  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start !== -1 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await getSessionUserFromRequest(request);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const rawText = typeof body.text === "string" ? body.text.trim() : "";

    if (!rawText || rawText.length < 8) {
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
            'Cloudflare Workers AI binding "AI" is not configured under Pages → Settings → Functions.',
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
      `Today's date is ${dayOfWeek}, ${todayIso}. Use this to resolve relative dates like 'tomorrow', 'next Tuesday', or 'this Friday'.`,
      "Extract a complete booking request from the user's natural-language description.",
      "Respond ONLY with a valid JSON object matching this exact schema:",
      JSON.stringify({
        classification: "Editorial | Commercial",
        brand: "Energy Voice | E-FWD",
        efwdFormat: `One of [${EFWD_FORMATS.join(", ")}] if brand is E-FWD, otherwise empty string`,
        bookingType: `Exact match from: ${BOOKING_TYPES.join(", ")}`,
        bookingDetails: "Clear, well-written 2-4 sentence production brief based on the prompt",
        deliverables: "Bullet or comma-separated expected video/social deliverables",
        date: "YYYY-MM-DD start date if mentioned or implied, otherwise empty string",
        endDate: "YYYY-MM-DD end date (same as date for single-day shoots), otherwise empty string",
        startTime: "HH:MM (24-hour, e.g. 09:00) if mentioned, otherwise empty string",
        endTime: "HH:MM (24-hour, e.g. 17:00) if mentioned, otherwise empty string",
        locationMode: "Physical Location | Online Only",
        locationAddress: "Venue, building, or city if physical location, otherwise empty string",
        photographerRequired: false,
        notes: "Any extra speaker names, guest links, or logistical constraints",
        missingInfo: [
          "Short reminders for any key fields not specified in the prompt (e.g. 'Confirm exact venue address', 'Confirm shoot date')",
        ],
      }),
      `Allowed classifications: ${CLASSIFICATIONS.join(", ")}. Default to Editorial unless sponsored/commercial/client-funded is mentioned.`,
      `Allowed brands: ${BRANDS.join(", ")}. Default to Energy Voice unless E-FWD or an E-FWD series format is mentioned.`,
      "If a physical venue or city is mentioned (e.g. Aberdeen, London, P&J Live, studio), set locationMode to 'Physical Location'. If Teams/Zoom/remote/online is mentioned or no location is stated, set locationMode to 'Online Only'.",
      "Set photographerRequired to true if stills, photos, photography, or Eve Conroy are mentioned.",
    ].join("\n");

    const aiResponse = await ai.run(model, {
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: rawText.slice(0, 6000) },
      ],
      temperature: 0.15,
      max_tokens: 900,
      response_format: { type: "json_object" },
    });

    const rawOutput =
      typeof aiResponse?.response === "string"
        ? aiResponse.response
        : JSON.stringify(aiResponse);

    const parsed = extractJsonObject(rawOutput);
    if (!parsed) {
      return NextResponse.json(
        { error: "AI returned an unreadable response. Please retry." },
        { status: 502 }
      );
    }

    return NextResponse.json({ result: parsed }, { status: 200 });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Workers AI request failed.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
