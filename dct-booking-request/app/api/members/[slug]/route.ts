import { NextRequest, NextResponse } from "next/server";
import { getSessionUserFromRequest } from "@/lib/auth";
import { readJsonBody } from "@/lib/http-json";
import {
  findMemberBySlugOrName,
  listBookings,
  updateMemberDetails,
} from "@/lib/db";

export const runtime = "edge";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const user = await getSessionUserFromRequest(request);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { slug } = await context.params;
    const decoded = decodeURIComponent(slug || "").trim();
    const member = await findMemberBySlugOrName(decoded);
    if (!member) {
      return NextResponse.json({ error: "Member not found." }, { status: 404 });
    }

    const allBookings = await listBookings();
    const target = member.companyName.trim().toLowerCase();

    const associatedBookings = allBookings.filter((b) => {
      const bComp = (b.companyName || "").trim().toLowerCase();
      if (bComp && bComp === target) return true;
      const hay = `${b.bookingDetails || ""} ${b.notes || ""} ${b.requesterName || ""}`.toLowerCase();
      return hay.includes(target);
    });

    const frameAssets = associatedBookings
      .filter((b) => Boolean((b.frameioUrl || "").trim()))
      .map((b) => ({
        reference: b.reference,
        brand: b.brand,
        bookingType: b.bookingType,
        date: b.date,
        frameioUrl: (b.frameioUrl || "").trim(),
      }));

    return NextResponse.json(
      {
        member,
        bookings: associatedBookings,
        frameAssets,
        currentUser: user,
      },
      { status: 200 }
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to load member hub.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const user = await getSessionUserFromRequest(request);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (user.role !== "ADMIN") {
      return NextResponse.json(
        { error: "Only Admin users can edit SharePoint or member details." },
        { status: 403 }
      );
    }

    const { slug } = await context.params;
    const decoded = decodeURIComponent(slug || "").trim();
    const body =
      (await readJsonBody<{
        sharepointUrl?: unknown;
        logoUrl?: unknown;
        websiteUrl?: unknown;
        aiBlurb?: unknown;
      }>(request)) || {};

    const updated = await updateMemberDetails(decoded, {
      sharepointUrl:
        body.sharepointUrl !== undefined
          ? typeof body.sharepointUrl === "string"
            ? body.sharepointUrl
            : ""
          : undefined,
      logoUrl:
        body.logoUrl !== undefined
          ? typeof body.logoUrl === "string"
            ? body.logoUrl
            : ""
          : undefined,
      websiteUrl:
        body.websiteUrl !== undefined
          ? typeof body.websiteUrl === "string"
            ? body.websiteUrl
            : ""
          : undefined,
      aiBlurb:
        body.aiBlurb !== undefined
          ? typeof body.aiBlurb === "string"
            ? body.aiBlurb
            : ""
          : undefined,
    });

    if (!updated) {
      return NextResponse.json({ error: "Member not found." }, { status: 404 });
    }

    return NextResponse.json({ member: updated }, { status: 200 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to update member.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
