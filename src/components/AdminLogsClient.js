"use client";

import { useMemo, useState } from "react";
import Link from "next/link";

const ACTION_LABELS = {
  CREATE_LINK: { label: "Buat Link", tone: "bg-[#ecfdf5] text-[#065f46]" },
  UPDATE_LINK: { label: "Edit Link", tone: "bg-[#eff6ff] text-[#1e40af]" },
  TOGGLE_LINK: { label: "Ubah Status", tone: "bg-[#fefce8] text-[#854d0e]" },
  DELETE_LINK: { label: "Hapus Link", tone: "bg-[#fef2f2] text-[#991b1b]" },
};

function formatDateTime(iso) {
  if (!iso) return "-";
  try {
    return new Intl.DateTimeFormat("id-ID", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return "-";
  }
}

export default function AdminLogsClient({ session, initialLogs, initialLinks, shortHost }) {
  const [query, setQuery] = useState("");
  const [actionFilter, setActionFilter] = useState("ALL");
  const [userFilter, setUserFilter] = useState("ALL");
  const [viewMode, setViewMode] = useState("logs"); // "logs" | "users"

  const uniqueUsers = useMemo(() => {
    const map = new Map();
    for (const log of initialLogs) {
      if (!map.has(log.userId)) {
        map.set(log.userId, {
          userId: log.userId,
          userName: log.userName,
          userEmail: log.userEmail,
          userRole: log.userRole,
        });
      }
    }
    return Array.from(map.values());
  }, [initialLogs]);

  const userSummary = useMemo(() => {
    const map = new Map();
    for (const link of initialLinks) {
      const uid = link.createdBy?.sub || "unknown";
      const prev = map.get(uid) || {
        userId: uid,
        name: link.createdBy?.name || "Tidak diketahui",
        email: link.createdBy?.email || "-",
        role: link.createdBy?.accountType || "MEMBER",
        linkCount: 0,
        totalClicks: 0,
      };
      prev.linkCount += 1;
      prev.totalClicks += link.clicks || 0;
      map.set(uid, prev);
    }
    return Array.from(map.values()).sort((a, b) => b.linkCount - a.linkCount);
  }, [initialLinks]);

  const filteredLogs = useMemo(() => {
    const q = query.trim().toLowerCase();
    return initialLogs.filter((log) => {
      if (actionFilter !== "ALL" && log.action !== actionFilter) return false;
      if (userFilter !== "ALL" && log.userId !== userFilter) return false;
      if (!q) return true;
      return (
        (log.slug || "").toLowerCase().includes(q) ||
        (log.userName || "").toLowerCase().includes(q) ||
        (log.userEmail || "").toLowerCase().includes(q) ||
        (log.userId || "").toLowerCase().includes(q) ||
        (log.targetUrl || "").toLowerCase().includes(q) ||
        (log.details || "").toLowerCase().includes(q)
      );
    });
  }, [initialLogs, query, actionFilter, userFilter]);

  return (
    <div className="min-h-[100dvh] bg-[#f6f7f6] text-[#0f1f19]">
      <header className="h-16 bg-white border-b border-[#e3e7e4] px-4 sm:px-8 flex items-center justify-between gap-4 sticky top-0 z-20">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="min-h-[38px] inline-flex items-center px-3 py-1.5 rounded-[7px] border border-[#e3e7e4] bg-white hover:bg-[#f6f7f6] text-xs font-semibold text-[#0f1f19]"
          >
            ← Dashboard
          </Link>
          <div>
            <h1 className="text-base sm:text-lg font-semibold text-[#0f1f19]">
              Admin Activity Log
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-3 text-xs">
          <span className="hidden sm:inline text-[#4c5e56]">
            {session.name} ({session.accountType})
          </span>
          <a
            href="/api/auth/logout"
            className="min-h-[36px] inline-flex items-center px-3 py-1.5 rounded-[7px] border border-[#e3e7e4] bg-white hover:bg-[#fef2f2] hover:border-[#fecaca] hover:text-[#991b1b] text-[#4c5e56] text-xs font-semibold"
          >
            Keluar
          </a>
        </div>
      </header>

      <main className="max-w-6xl mx-auto p-4 sm:p-8 space-y-6">
        {/* Summary Strip */}
        <section className="bg-white rounded-[12px] border border-[#e3e7e4] grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#e3e7e4]">
          <div className="px-4 py-3.5">
            <div className="text-xs text-[#4c5e56]">Total Aktivitas</div>
            <div className="mt-1 text-xl font-semibold tabular-nums">{initialLogs.length}</div>
          </div>
          <div className="px-4 py-3.5">
            <div className="text-xs text-[#4c5e56]">Total Tautan</div>
            <div className="mt-1 text-xl font-semibold tabular-nums">{initialLinks.length}</div>
          </div>
          <div className="px-4 py-3.5">
            <div className="text-xs text-[#4c5e56]">Pembuat Aktif</div>
            <div className="mt-1 text-xl font-semibold tabular-nums">{userSummary.length}</div>
          </div>
          <div className="px-4 py-3.5">
            <div className="text-xs text-[#4c5e56]">Domain Shortlink</div>
            <div className="mt-1 font-mono text-sm font-semibold text-[#065f46] truncate">
              {shortHost}
            </div>
          </div>
        </section>

        {/* View Switcher & Filters */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-1 bg-white p-1 rounded-[8px] border border-[#e3e7e4] self-start">
            <button
              type="button"
              onClick={() => setViewMode("logs")}
              className={`min-h-[36px] px-3.5 py-1.5 rounded-[6px] text-xs font-semibold ${
                viewMode === "logs"
                  ? "bg-[#0f1f19] text-white"
                  : "text-[#4c5e56] hover:bg-[#f6f7f6]"
              }`}
            >
              Riwayat Log ({filteredLogs.length})
            </button>
            <button
              type="button"
              onClick={() => setViewMode("users")}
              className={`min-h-[36px] px-3.5 py-1.5 rounded-[6px] text-xs font-semibold ${
                viewMode === "users"
                  ? "bg-[#0f1f19] text-white"
                  : "text-[#4c5e56] hover:bg-[#f6f7f6]"
              }`}
            >
              Rekap per User ({userSummary.length})
            </button>
          </div>

          {viewMode === "logs" && (
            <div className="flex items-center gap-2 flex-wrap">
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cari user ID, nama, slug..."
                className="h-10 px-3 rounded-[8px] border border-[#d6dfd9] bg-white text-sm text-[#0f1f19] placeholder:text-[#6e8077] focus:border-[#065f46] focus:outline-none"
              />

              <select
                aria-label="Filter aksi"
                value={actionFilter}
                onChange={(e) => setActionFilter(e.target.value)}
                className="h-10 px-3 rounded-[8px] border border-[#e3e7e4] bg-white text-xs font-semibold text-[#35473f]"
              >
                <option value="ALL">Semua Aksi</option>
                <option value="CREATE_LINK">Buat Link</option>
                <option value="UPDATE_LINK">Edit Link</option>
                <option value="TOGGLE_LINK">Ubah Status</option>
                <option value="DELETE_LINK">Hapus Link</option>
              </select>

              <select
                aria-label="Filter user"
                value={userFilter}
                onChange={(e) => setUserFilter(e.target.value)}
                className="h-10 px-3 rounded-[8px] border border-[#e3e7e4] bg-white text-xs font-semibold text-[#35473f]"
              >
                <option value="ALL">Semua User</option>
                {uniqueUsers.map((u) => (
                  <option key={u.userId} value={u.userId}>
                    {u.userName} ({u.userId})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* Logs Table */}
        {viewMode === "logs" ? (
          <section className="bg-white rounded-[12px] border border-[#e3e7e4] overflow-hidden">
            {filteredLogs.length === 0 ? (
              <div className="p-10 text-center text-sm text-[#4c5e56]">
                Belum ada catatan aktivitas yang cocok.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-[#e3e7e4] bg-[#fafbfa] text-xs font-semibold text-[#4c5e56]">
                      <th className="py-3 px-4">Waktu</th>
                      <th className="py-3 px-4">User & ID</th>
                      <th className="py-3 px-4">Aksi</th>
                      <th className="py-3 px-4">Slug</th>
                      <th className="py-3 px-4">Detail</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e3e7e4]">
                    {filteredLogs.map((log) => {
                      const badge = ACTION_LABELS[log.action] || {
                        label: log.action,
                        tone: "bg-[#f1f4f2] text-[#35473f]",
                      };
                      return (
                        <tr key={log.id} className="hover:bg-[#fafbfa]">
                          <td className="py-3 px-4 text-xs text-[#4c5e56] tabular-nums whitespace-nowrap">
                            {formatDateTime(log.createdAt)}
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-medium text-[#0f1f19]">{log.userName}</div>
                            <div className="font-mono text-[11px] text-[#4c5e56]">
                              ID: {log.userId} · {log.userRole}
                            </div>
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <span
                              className={`px-2 py-0.5 rounded-[5px] text-[11px] font-semibold ${badge.tone}`}
                            >
                              {badge.label}
                            </span>
                          </td>
                          <td className="py-3 px-4 font-mono text-xs text-[#065f46] whitespace-nowrap">
                            {log.slug ? `/${log.slug}` : "-"}
                          </td>
                          <td className="py-3 px-4 text-xs text-[#4c5e56] max-w-xs truncate">
                            {log.details || log.targetUrl || "-"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        ) : (
          <section className="bg-white rounded-[12px] border border-[#e3e7e4] overflow-hidden">
            {userSummary.length === 0 ? (
              <div className="p-10 text-center text-sm text-[#4c5e56]">
                Belum ada tautan yang dibuat oleh pengguna.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-[#e3e7e4] bg-[#fafbfa] text-xs font-semibold text-[#4c5e56]">
                      <th className="py-3 px-4">Nama</th>
                      <th className="py-3 px-4">User ID</th>
                      <th className="py-3 px-4">Role</th>
                      <th className="py-3 px-4">Jumlah Link</th>
                      <th className="py-3 px-4">Total Klik</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e3e7e4]">
                    {userSummary.map((u) => (
                      <tr key={u.userId} className="hover:bg-[#fafbfa]">
                        <td className="py-3 px-4">
                          <div className="font-medium text-[#0f1f19]">{u.name}</div>
                          <div className="text-xs text-[#4c5e56]">{u.email}</div>
                        </td>
                        <td className="py-3 px-4 font-mono text-xs text-[#35473f]">
                          {u.userId}
                        </td>
                        <td className="py-3 px-4">
                          <span className="px-2 py-0.5 rounded-[5px] bg-[#edf2ef] text-[#35473f] text-[11px] font-semibold">
                            {u.role}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-semibold tabular-nums">
                          {u.linkCount}
                        </td>
                        <td className="py-3 px-4 font-semibold tabular-nums text-[#065f46]">
                          {u.totalClicks}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
