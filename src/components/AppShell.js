"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

export default function AppShell({
  session,
  activePath,
  pageTitle,
  shortHost,
  linksCount = 0,
  totalClicks = 0,
  headerAction = null,
  sidebarAction = null,
  children,
}) {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  useEffect(() => {
    function onKeyDown(e) {
      if (e.key === "Escape" && mobileNavOpen) {
        setMobileNavOpen(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileNavOpen]);

  const isAdmin = String(session?.accountType || "").toUpperCase() === "ADMIN";

  const navItems = [
    {
      href: "/",
      label: "Tautan",
      count: linksCount,
      icon: (
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={1.75}
            d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1"
          />
        </svg>
      ),
    },
    {
      href: "/analitik",
      label: "Analitik",
      count: totalClicks,
      icon: (
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={1.75}
            d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"
          />
        </svg>
      ),
    },
  ];

  return (
    <div className="min-h-[100dvh] bg-[#f6f7f6] text-[#0f1f19] flex">
      {mobileNavOpen && (
        <button
          type="button"
          aria-label="Tutup menu"
          onClick={() => setMobileNavOpen(false)}
          className="fixed inset-0 z-30 bg-[#0f1f19]/40 lg:hidden"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 bg-[#fafbfa] border-r border-[#e3e7e4] flex flex-col justify-between transition-transform duration-150 lg:static lg:translate-x-0 ${
          mobileNavOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="p-5 space-y-6">
          <div className="flex items-center gap-3 px-1">
            <div className="w-9 h-9 rounded-[8px] bg-[#065f46] text-white flex items-center justify-center font-bold text-sm tracking-tight">
              s.
            </div>
            <div>
              <div className="font-semibold text-[15px] leading-tight text-[#0f1f19]">
                SRE Link
              </div>
              <div className="text-xs text-[#4c5e56]">UPN Veteran Jatim</div>
            </div>
          </div>

          {sidebarAction}

          <nav aria-label="Menu utama" className="space-y-1">
            {navItems.map((item) => {
              const active = activePath === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileNavOpen(false)}
                  className={`w-full min-h-[44px] flex items-center justify-between px-3 py-2 rounded-[8px] text-sm transition-colors ${
                    active
                      ? "bg-white text-[#065f46] font-semibold border border-[#d6dfd9]"
                      : "text-[#4c5e56] font-medium hover:bg-[#eff2f0] hover:text-[#0f1f19]"
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    {item.icon}
                    {item.label}
                  </span>
                  <span
                    className={`tabular-nums text-xs font-medium ${
                      active ? "text-[#065f46]" : "text-[#63756d]"
                    }`}
                  >
                    {item.count}
                  </span>
                </Link>
              );
            })}

            {isAdmin && (
              <Link
                href="/admin"
                onClick={() => setMobileNavOpen(false)}
                className={`w-full min-h-[44px] flex items-center justify-between px-3 py-2 rounded-[8px] text-sm transition-colors ${
                  activePath === "/admin"
                    ? "bg-white text-[#065f46] font-semibold border border-[#d6dfd9]"
                    : "text-[#4c5e56] font-medium hover:bg-[#eff2f0] hover:text-[#0f1f19]"
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={1.75}
                      d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                    />
                  </svg>
                  Admin Log
                </span>
                <span className="text-[11px] font-semibold text-[#065f46]">ADMIN</span>
              </Link>
            )}
          </nav>
        </div>

        <div className="p-4 border-t border-[#e3e7e4] space-y-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-[#e3ece7] text-[#065f46] flex items-center justify-center text-xs font-bold shrink-0">
              {(session.name || "U").slice(0, 2).toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className="text-sm font-semibold text-[#0f1f19] truncate">
                {session.name}
              </div>
              <div className="text-xs text-[#4c5e56] truncate">{session.email}</div>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="px-2 py-0.5 rounded-[5px] bg-[#edf2ef] text-[#35473f] text-[11px] font-semibold uppercase tracking-wide">
              {session.accountType}
            </span>
            <a
              href="/api/auth/logout"
              className="min-h-[36px] inline-flex items-center px-3 py-1.5 rounded-[7px] border border-[#e3e7e4] bg-white hover:bg-[#fef2f2] hover:border-[#fecaca] hover:text-[#991b1b] text-[#4c5e56] text-xs font-semibold transition-colors"
            >
              Keluar
            </a>
          </div>
        </div>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 bg-white border-b border-[#e3e7e4] px-4 sm:px-8 flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Buka menu"
              className="lg:hidden min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-[8px] border border-[#e3e7e4] text-[#0f1f19] hover:bg-[#f6f7f6]"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>
            <h1 className="text-lg font-semibold tracking-tight text-[#0f1f19]">
              {pageTitle}
            </h1>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden md:inline font-mono text-xs font-medium text-[#065f46] px-2.5 py-1 rounded-[6px] bg-[#ecfdf5] border border-[#bbf7d0]">
              {shortHost}
            </span>
            {headerAction}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-5xl w-full mx-auto space-y-6">
          {children}
        </main>
      </div>
    </div>
  );
}
