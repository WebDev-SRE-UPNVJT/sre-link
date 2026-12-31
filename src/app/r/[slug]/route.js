import { NextResponse } from "next/server";
import { getLinkBySlug, recordClick } from "@/lib/linksStore";

export async function GET(_request, context) {
  const { slug } = await context.params;
  const link = await getLinkBySlug(slug);

  if (!link || !link.isActive) {
    return NextResponse.json(
      { error: "Shortlink tidak ditemukan atau sedang nonaktif.", slug },
      { status: 404 }
    );
  }

  await recordClick(slug);
  return NextResponse.redirect(link.targetUrl, 307);
}
