import { NextRequest, NextResponse } from "next/server";
import { getRequestContext } from "@cloudflare/next-on-pages";
import { getSessionUserFromRequest } from "@/lib/auth";
import {
  findBookingByRef,
  listBookings,
  updateBookingDeliverablesAndMeeting,
} from "@/lib/db";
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
    const mode: "draft_booking" | "attach_transcript" =
      body.mode === "attach_transcript" ? "attach_transcript" : "draft_booking";
    const rawText = typeof body.text === "string" ? body.text.trim() : "";

    if (!rawText || rawText.length < 10) {
      return NextResponse.json(
        { error: "Please paste a transcript or notes first." },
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
      "@cf/zai-org/glm-4.7-flash";

    const systemPrompt =
      mode === "draft_booking"
        ? [
            "You are a senior video production coordinator for Energy Voice and E-FWD.",
            "Convert rough booking notes or emails into structured production fields.",
            "Respond ONLY with a valid JSON object matching this exact schema:",
            JSON.stringify({
              classification: "Editorial | Commercial",
              brand: "Energy Voice | E-FWD",
              efwdFormat: `One of [${EFWD_FORMATS.join(", ")}] if brand is E-FWD, otherwise empty string`,
              bookingType: `Exact match from: ${BOOKING_TYPES.join(", ")}`,
              bookingDetails: "Clear 2-4 sentence production brief",
              deliverables: "Bullet or comma-separated video/social deliverables",
              date: "YYYY-MM-DD if explicitly stated, otherwise empty string",
              startTime: "HH:MM (24-hour) if explicitly stated, otherwise empty string",
              endTime: "HH:MM (24-hour) if explicitly stated, otherwise empty string",
              locationMode: "Physical Location | Online Only",
              locationAddress: "Venue or city if explicitly stated, otherwise empty string",
              photographerRequired: false,
              warnings: ["Short feasibility or missing-info flags"],
            }),
            `Allowed classifications: ${CLASSIFICATIONS.join(", ")}.`,
            `Allowed brands: ${BRANDS.join(", ")}.`,
            "Never invent dates, times, or addresses that are not present in the input.",
          ].join("\n")
        : [
            "You are a video production coordinator processing a meeting transcript and user instruction.",
            "Extract the target booking reference or number mentioned by the user (e.g. '270' or 'EV-20261211-XXXX') and summarize the transcript.",
            "Respond ONLY with a valid JSON object matching this exact schema:",
            JSON.stringify({
              bookingQuery: "The booking number or reference mentioned (e.g. 270)",
              summary:
                "Concise structured summary with Key Decisions, Edit/Shoot Notes, and Action Items",
              extractedDeliverables:
                "Any new deliverables agreed in the meeting, or empty string",
            }),
          ].join("\n");

    const aiResponse = await ai.run(model, {
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: rawText.slice(0, 14000) },
      ],
      temperature: 0.2,
      max_tokens: 1000,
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

    if (mode === "attach_transcript") {
      const bookingQuery = String(parsed.bookingQuery || "").trim();
      const summary = String(parsed.summary || "").trim();
      const extractedDeliverables = String(
        parsed.extractedDeliverables || ""
      ).trim();

      if (!bookingQuery) {
        return NextResponse.json(
          {
            error:
              "Could not identify which booking number or reference to attach this transcript to.",
          },
          { status: 400 }
        );
      }

      let target = await findBookingByRef(bookingQuery);
      if (!target) {
        const allBookings = await listBookings();
        const qLower = bookingQuery.toLowerCase();
        const matches = allBookings.filter(
          (b) =>
            b.reference.toLowerCase().includes(qLower) ||
            String(b.id).toLowerCase() === qLower
        );

        if (matches.length === 0) {
          return NextResponse.json(
            { error: `No booking found matching "${bookingQuery}".` },
            { status: 404 }
          );
        }
        if (matches.length > 1) {
          return NextResponse.json(
            {
              error: `Multiple bookings match "${bookingQuery}" (${matches
                .map((m) => m.reference)
                .join(", ")}). Please specify the full reference.`,
            },
            { status: 409 }
          );
        }
        target = matches[0];
      }

      const isStaffOrAdmin = user.role === "ADMIN" || user.role === "AV_STAFF";
      const userEmail = user.email.trim().toLowerCase();
      const isOwner =
        target.requesterEmail?.trim().toLowerCase() === userEmail ||
        target.createdByEmail?.trim().toLowerCase() === userEmail;

      if (!isStaffOrAdmin && !isOwner) {
        return NextResponse.json(
          { error: `You do not have permission to update ${target.reference}.` },
          { status: 403 }
        );
      }

      const stamp = new Date().toISOString().split("T")[0];
      const appendedNotes = [
        target.meetingNotes?.trim(),
        `[AI Transcript Summary — ${stamp} by ${user.name}]\n${summary}`,
      ]
        .filter(Boolean)
        .join("\n\n");

      const mergedDeliverables = extractedDeliverables
        ? [target.deliverables?.trim(), extractedDeliverables]
            .filter(Boolean)
            .join("\n")
        : target.deliverables || null;

      await updateBookingDeliverablesAndMeeting(target.reference, {
        deliverables: mergedDeliverables,
        meetingTranscriptUrl: target.meetingTranscriptUrl || null,
        meetingNotes: appendedNotes,
      });

      return NextResponse.json(
        {
          mode,
          reference: target.reference,
          summary,
          extractedDeliverables,
        },
        { status: 200 }
      );
    }

    return NextResponse.json({ mode, result: parsed }, { status: 200 });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Workers AI request failed.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
