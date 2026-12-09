import { NextResponse } from "next/server";
import { clearSessionCookie } from "@/lib/auth";

export const runtime = "edge";

export async function POST() {
  return NextResponse.json(
    { success: true },
    { status: 200, headers: { "Set-Cookie": clearSessionCookie() } }
  );
}
