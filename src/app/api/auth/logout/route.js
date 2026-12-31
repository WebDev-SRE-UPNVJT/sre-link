import { NextResponse } from "next/server";
import { SESSION_COOKIE, getAppBaseUrl } from "@/lib/ssoAuth";

export async function POST() {
  const res = NextResponse.json({ success: true });
  res.cookies.delete(SESSION_COOKIE);
  return res;
}

export async function GET(req) {
  const baseUrl = getAppBaseUrl(req);
  const res = NextResponse.redirect(`${baseUrl}/login`);
  res.cookies.delete(SESSION_COOKIE);
  return res;
}
