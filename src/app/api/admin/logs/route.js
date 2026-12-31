import { NextResponse } from "next/server";
import { getSession } from "@/lib/ssoAuth";
import { listLogs } from "@/lib/linksStore";

export async function GET(request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (session.accountType !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden: Admin only" }, { status: 403 });
  }

  const url = new URL(request.url);
  const logs = await listLogs({
    userId: url.searchParams.get("userId") || "",
    action: url.searchParams.get("action") || "",
    query: url.searchParams.get("q") || "",
  });

  return NextResponse.json({ logs });
}
