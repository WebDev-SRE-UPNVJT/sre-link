import { NextResponse } from "next/server";
import {
  buildDestinationUrl,
  getRawLinkBySlug,
  isLinkExpired,
  recordClick,
  verifyLinkPassword,
} from "@/lib/linksStore";

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function renderStatusHtml({ title, heading, message, status = 200 }) {
  const html = `<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(title)}</title>
  <style>
    body{margin:0;min-height:100dvh;display:grid;place-items:center;background:#f6f7f6;color:#0f1f19;font-family:system-ui,-apple-system,sans-serif;padding:24px}
    main{width:100%;max-width:400px;background:#fff;border:1px solid #e3e7e4;border-radius:12px;padding:28px}
    h1{margin:0 0 8px;font-size:20px;font-weight:600}
    p{margin:0;font-size:14px;line-height:1.5;color:#4c5e56}
  </style>
</head>
<body>
  <main>
    <h1>${escapeHtml(heading)}</h1>
    <p>${escapeHtml(message)}</p>
  </main>
</body>
</html>`;
  return new NextResponse(html, {
    status,
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}

function renderPasswordHtml({ slug, title, error }) {
  const html = `<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Tautan Terproteksi | SRE Link</title>
  <style>
    body{margin:0;min-height:100dvh;display:grid;place-items:center;background:#f6f7f6;color:#0f1f19;font-family:system-ui,-apple-system,sans-serif;padding:24px}
    main{width:100%;max-width:400px;background:#fff;border:1px solid #e3e7e4;border-radius:12px;padding:28px}
    h1{margin:0 0 6px;font-size:20px;font-weight:600}
    p{margin:0 0 18px;font-size:14px;line-height:1.5;color:#4c5e56}
    label{display:block;font-size:12px;font-weight:600;color:#35473f;margin-bottom:6px}
    input{width:100%;box-sizing:border-box;height:42px;padding:0 12px;border:1px solid #cfd8d3;border-radius:8px;font-size:14px;margin-bottom:12px}
    input:focus{outline:2px solid #059669;outline-offset:1px;border-color:#065f46}
    button{width:100%;height:44px;border:0;border-radius:8px;background:#065f46;color:#fff;font-size:14px;font-weight:600;cursor:pointer}
    button:hover{background:#047857}
    .err{margin-bottom:12px;padding:10px 12px;border-radius:8px;background:#fef2f2;border:1px solid #fecaca;color:#991b1b;font-size:13px}
  </style>
</head>
<body>
  <main>
    <h1>Tautan Terproteksi</h1>
    <p>Masukkan kata sandi untuk membuka <strong>/${escapeHtml(slug)}</strong>${title ? ` (${escapeHtml(title)})` : ""}.</p>
    ${error ? `<div class="err" role="alert">${escapeHtml(error)}</div>` : ""}
    <form method="POST">
      <label for="pw">Kata Sandi</label>
      <input id="pw" name="password" type="password" required autofocus placeholder="Masukkan kata sandi" />
      <button type="submit">Buka Tautan</button>
    </form>
  </main>
</body>
</html>`;
  return new NextResponse(html, {
    status: error ? 401 : 200,
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}

export async function GET(request, context) {
  const { slug } = await context.params;
  const link = await getRawLinkBySlug(slug);

  if (!link || !link.isActive) {
    return renderStatusHtml({
      title: "Tautan Tidak Ditemukan | SRE Link",
      heading: "Tautan tidak tersedia",
      message: "Shortlink ini tidak ditemukan atau sedang dinonaktifkan oleh pengelola.",
      status: 404,
    });
  }

  if (isLinkExpired(link)) {
    return renderStatusHtml({
      title: "Tautan Kedaluwarsa | SRE Link",
      heading: "Tautan sudah kedaluwarsa",
      message: "Batas waktu akses untuk tautan ini telah berakhir.",
      status: 410,
    });
  }

  if (link.passwordHash) {
    return renderPasswordHtml({ slug: link.slug, title: link.title });
  }

  await recordClick(slug, request);
  return NextResponse.redirect(buildDestinationUrl(link), 307);
}

export async function POST(request, context) {
  const { slug } = await context.params;
  const link = await getRawLinkBySlug(slug);

  if (!link || !link.isActive) {
    return renderStatusHtml({
      title: "Tautan Tidak Ditemukan | SRE Link",
      heading: "Tautan tidak tersedia",
      message: "Shortlink ini tidak ditemukan atau sedang dinonaktifkan oleh pengelola.",
      status: 404,
    });
  }

  if (isLinkExpired(link)) {
    return renderStatusHtml({
      title: "Tautan Kedaluwarsa | SRE Link",
      heading: "Tautan sudah kedaluwarsa",
      message: "Batas waktu akses untuk tautan ini telah berakhir.",
      status: 410,
    });
  }

  let password = "";
  try {
    const formData = await request.formData();
    password = String(formData.get("password") || "");
  } catch {
    password = "";
  }

  if (!verifyLinkPassword(link, password)) {
    return renderPasswordHtml({
      slug: link.slug,
      title: link.title,
      error: "Kata sandi salah. Silakan coba lagi.",
    });
  }

  await recordClick(slug, request);
  return NextResponse.redirect(buildDestinationUrl(link), 303);
}
