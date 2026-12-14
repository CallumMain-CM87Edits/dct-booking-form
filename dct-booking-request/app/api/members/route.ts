import { NextRequest, NextResponse } from "next/server";
import { getSessionUserFromRequest } from "@/lib/auth";
import { readJsonBody } from "@/lib/http-json";
import {
  findMemberBySlugOrName,
  insertMember,
  listBookings,
  listMembers,
} from "@/lib/db";
import type { BookingSubmissionResult, MemberRecord } from "@/types/booking";

export const runtime = "edge";

export async function GET(request: NextRequest) {
  try {
    const user = await getSessionUserFromRequest(request);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const members: MemberRecord[] = await listMembers();
    const bookings: BookingSubmissionResult[] = await listBookings();

    const membersWithCounts = members.map((m: MemberRecord) => {
      const target = m.companyName.trim().toLowerCase();
      const matched = bookings.filter((b: BookingSubmissionResult) => {
        const bComp = (b.companyName || "").trim().toLowerCase();
        if (bComp && bComp === target) return true;
        const hay = `${b.bookingDetails || ""} ${b.notes || ""} ${b.requesterName || ""}`.toLowerCase();
        return hay.includes(target);
      });
      const frameCount = matched.filter((b: BookingSubmissionResult) =>
        Boolean((b.frameioUrl || "").trim())
      ).length;
      return {
        ...m,
        bookingCount: matched.length,
        frameCount,
      };
    });

    return NextResponse.json({ members: membersWithCounts }, { status: 200 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to load members.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await getSessionUserFromRequest(request);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body =
      (await readJsonBody<{
        companyName?: unknown;
        sharepointUrl?: unknown;
        logoUrl?: unknown;
        websiteUrl?: unknown;
        aiBlurb?: unknown;
      }>(request)) || {};

    const companyName =
      typeof body.companyName === "string" ? body.companyName.trim() : "";
    if (!companyName) {
      return NextResponse.json(
        { error: "Company name is required." },
        { status: 400 }
      );
    }

    const conflict = await findMemberBySlugOrName(companyName);
    if (conflict) {
      return NextResponse.json(
        {
          error: `A member matching "${companyName}" already exists (${conflict.companyName}).`,
          conflict,
        },
        { status: 409 }
      );
    }

    const created = await insertMember({
      companyName,
      sharepointUrl:
        typeof body.sharepointUrl === "string" ? body.sharepointUrl.trim() : "",
      logoUrl: typeof body.logoUrl === "string" ? body.logoUrl.trim() : "",
      websiteUrl:
        typeof body.websiteUrl === "string" ? body.websiteUrl.trim() : "",
      aiBlurb: typeof body.aiBlurb === "string" ? body.aiBlurb.trim() : "",
    });

    return NextResponse.json({ member: created }, { status: 201 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to create member.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
