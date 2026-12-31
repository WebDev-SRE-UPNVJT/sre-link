import { NextResponse } from "next/server";

export async function GET(_request, context) {
  const { slug } = await context.params;

  // TODO: Lookup `slug` in database, record click analytics, and redirect:
  // return NextResponse.redirect(targetUrl, 307);

  return NextResponse.json(
    { error: "Shortlink tidak ditemukan.", slug },
    { status: 404 }
  );
}
