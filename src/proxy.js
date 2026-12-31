import { NextResponse } from "next/server";

const DEFAULT_SHORT_HOST = "s.sreupnjatim.com";
const DEFAULT_DASHBOARD_URL = "https://link.sreupnjatim.com";

function getRequestHost(request) {
  const raw =
    request.headers.get("x-forwarded-host") ||
    request.headers.get("host") ||
    request.nextUrl.host ||
    "";
  return raw.split(",")[0].trim().split(":")[0].toLowerCase();
}

function getShortHost() {
  const configured = process.env.NEXT_PUBLIC_SHORT_URL;
  if (!configured) return DEFAULT_SHORT_HOST;
  try {
    return new URL(configured).hostname.toLowerCase();
  } catch {
    return DEFAULT_SHORT_HOST;
  }
}

function getDashboardUrl() {
  return (process.env.NEXT_PUBLIC_APP_URL || DEFAULT_DASHBOARD_URL).replace(/\/$/, "");
}

export function proxy(request) {
  const host = getRequestHost(request);
  const shortHost = getShortHost();

  if (host === shortHost) {
    const { pathname } = request.nextUrl;

    if (pathname === "/") {
      return NextResponse.redirect(getDashboardUrl(), 307);
    }

    if (pathname.startsWith("/login") || pathname.startsWith("/api/")) {
      return new NextResponse("Not Found", { status: 404 });
    }

    const rewriteUrl = request.nextUrl.clone();
    rewriteUrl.pathname = pathname.startsWith("/r/") ? pathname : `/r${pathname}`;
    return NextResponse.rewrite(rewriteUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon\\.ico|robots\\.txt|sitemap\\.xml).*)",
  ],
};
