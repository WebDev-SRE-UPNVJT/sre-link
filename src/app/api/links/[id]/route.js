import { NextResponse } from "next/server";
import { getSession } from "@/lib/ssoAuth";
import { deleteLink, updateLink } from "@/lib/linksStore";

export async function PATCH(request, context) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Format JSON tidak valid." }, { status: 400 });
  }

  const result = await updateLink(
    id,
    {
      title: body?.title,
      slug: body?.slug,
      targetUrl: body?.targetUrl,
      isActive: body?.isActive,
      expiresAt: body?.expiresAt,
      utm: body?.utm,
      password: body?.password,
      clearPassword: body?.clearPassword,
    },
    session
  );

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  return NextResponse.json({ link: result.link });
}

export async function DELETE(_request, context) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const result = await deleteLink(id, session);
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  return NextResponse.json({ deleted: true });
}
