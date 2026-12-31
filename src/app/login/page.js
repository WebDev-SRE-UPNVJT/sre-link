import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/ssoAuth";

const ERROR_MESSAGES = {
  access_denied: "Akun Anda tidak memiliki izin untuk mengakses Shortlink SRE.",
  invalid_state: "Sesi otorisasi tidak valid atau kedaluwarsa. Silakan coba lagi.",
  sso_not_configured: "Konfigurasi SSO belum lengkap di server ini.",
  token_exchange_failed: "Gagal menukar kode otorisasi dengan server SSO.",
  userinfo_failed: "Gagal mengambil profil akun dari server SSO.",
  server_error: "Terjadi kesalahan koneksi ke server SSO. Silakan coba lagi.",
};

async function LoginContent({ searchParams }) {
  const session = await getSession();
  if (session) {
    redirect("/");
  }

  const params = await searchParams;
  const errorKey = typeof params?.error === "string" ? params.error : "";
  const errorMessage = errorKey ? ERROR_MESSAGES[errorKey] || "Gagal masuk melalui SSO." : "";

  const nextParam = typeof params?.next === "string" ? params.next : "/";
  const safeNext = nextParam.startsWith("/") && !nextParam.startsWith("//") ? nextParam : "/";
  const ssoStartUrl =
    safeNext !== "/"
      ? `/api/auth/signin/sre-sso?next=${encodeURIComponent(safeNext)}`
      : "/api/auth/signin/sre-sso";

  if (!errorKey) {
    redirect(ssoStartUrl);
  }

  return (
    <main className="min-h-[100dvh] w-full bg-white text-[#06241a] flex items-center justify-center p-6">
      <div className="w-full max-w-[400px] space-y-6">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-[#047857]">
            SRE UPN Veteran Jawa Timur
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-[#06241a]">
            Shortlink SRE
          </h1>
          <p className="text-[15px] leading-relaxed text-[#435e53]">
            Masuk menggunakan akun terpusat SRE UPNVJT SSO untuk mengelola tautan singkat.
          </p>
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="px-4 py-3 rounded-[12px] bg-[#fef2f2] border border-[#fecaca] text-[#991b1b] text-[13.5px] font-medium"
          >
            {errorMessage}
          </div>
        )}

        <a
          href={ssoStartUrl}
          className="w-full h-12 rounded-[12px] bg-[#06241a] hover:bg-[#065f46] text-white text-[15px] font-semibold flex items-center justify-center transition-colors"
        >
          Masuk dengan SRE SSO
        </a>
      </div>
    </main>
  );
}

export default function ShortlinkLoginPage({ searchParams }) {
  return (
    <Suspense fallback={<div className="min-h-[100dvh] bg-white" />}>
      <LoginContent searchParams={searchParams} />
    </Suspense>
  );
}
