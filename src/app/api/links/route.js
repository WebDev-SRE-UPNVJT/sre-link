import { NextResponse } from "next/server";
import { getSession } from "@/lib/ssoAuth";
import { createLink, listLinks } from "@/lib/linksStore";

export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const links = await listLinks();
  return NextResponse.json({ links });
}

export async function POST(request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Format JSON tidak valid." }, { status: 400 });
  }

  const result = await createLink({
    targetUrl: body?.targetUrl,
    customSlug: body?.customSlug,
    title: body?.title,
    expiresAt: body?.expiresAt,
    utm: body?.utm,
    password: body?.password,
    createdBy: {
      sub: session.sub,
      name: session.name,
      email: session.email,
      accountType: session.accountType,
    },
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  return NextResponse.json({ link: result.link }, { status: 201 });
}
