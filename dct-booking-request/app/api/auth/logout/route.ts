import { NextResponse } from "next/server";
import {
  getSharedSessionCookieOptions,
  SESSION_COOKIE_NAME,
} from "@/lib/auth";

export const runtime = "edge";

export async function POST() {
  const response = NextResponse.json({ ok: true }, { status: 200 });
  response.cookies.set(SESSION_COOKIE_NAME, "", getSharedSessionCookieOptions(0));
  return response;
}
