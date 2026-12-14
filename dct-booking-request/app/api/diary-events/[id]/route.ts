import { NextRequest, NextResponse } from "next/server";
import { getSessionUserFromRequest } from "@/lib/auth";
import { deleteDiaryEventById, findDiaryEventById } from "@/lib/db";

export const runtime = "edge";

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getSessionUserFromRequest(request);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (user.role !== "ADMIN") {
      return NextResponse.json(
        { error: "Only Admin users can remove holiday or travel diary items." },
        { status: 403 }
      );
    }

    const { id } = await context.params;
    const cleanId = decodeURIComponent(id || "").trim();
    if (!cleanId) {
      return NextResponse.json({ error: "Diary event ID is required." }, { status: 400 });
    }

    const existing = await findDiaryEventById(cleanId);
    if (!existing) {
      return NextResponse.json({ error: "Diary event not found." }, { status: 404 });
    }

    const isOwner =
      existing.ownerId === user.id ||
      existing.ownerEmail.trim().toLowerCase() === user.email.trim().toLowerCase();

    if (!isOwner) {
      return NextResponse.json(
        { error: "Admins can only remove holiday or travel items created for themselves." },
        { status: 403 }
      );
    }

    await deleteDiaryEventById(cleanId);
    return NextResponse.json({ deleted: true, id: cleanId }, { status: 200 });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Failed to delete diary item.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
