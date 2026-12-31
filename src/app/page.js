import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/ssoAuth";

async function DashboardContent() {
  const session = await getSession();
  if (!session) {
    redirect("/login");
  }

  return (
    <main className="min-h-[100dvh] bg-[#f8fbf9] text-[#06241a]">
      <header className="border-b border-[#dce7e1] bg-white">
        <div className="max-w-5xl mx-auto px-5 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="font-bold text-lg tracking-tight text-[#06241a]">
              Shortlink SRE
            </span>
            <span className="px-2.5 py-0.5 rounded-[6px] bg-[#ecfdf5] border border-[#a7f3d0] text-[#065f46] text-[11px] font-bold uppercase">
              {session.accountType}
            </span>
          </div>

          <div className="flex items-center gap-4 text-sm">
            <span className="hidden sm:inline text-[#435e53]">{session.name}</span>
            <a
              href="/api/auth/logout"
              className="px-3.5 py-1.5 rounded-[8px] border border-[#fecaca] bg-[#fef2f2] hover:bg-[#fee2e2] text-[#991b1b] text-xs font-semibold transition-colors"
            >
              Keluar
            </a>
          </div>
        </div>
      </header>

      <section className="max-w-5xl mx-auto px-5 py-10 space-y-6">
        <div className="p-6 rounded-[16px] bg-white border border-[#dce7e1] space-y-2">
          <h1 className="text-2xl font-bold tracking-tight">
            Halo, {session.name}
          </h1>
          <p className="text-sm text-[#435e53]">
            Berhasil masuk melalui SRE SSO ({session.email}
            {session.npm ? ` · NPM ${session.npm}` : ""}).
          </p>
        </div>

        <div className="p-8 rounded-[16px] bg-white border border-dashed border-[#cbd9d2] text-center text-sm text-[#435e53]">
          Area manajemen shortlink siap dikembangkan di sini.
        </div>
      </section>
    </main>
  );
}

export default function HomePage() {
  return (
    <Suspense fallback={<div className="min-h-[100dvh] bg-[#f8fbf9]" />}>
      <DashboardContent />
    </Suspense>
  );
}
