"use client";

import { useMemo, useState } from "react";

function formatShortHost(shortBaseUrl) {
  try {
    return new URL(shortBaseUrl).host;
  } catch {
    return "s.sreupnjatim.com";
  }
}

function formatDate(iso) {
  if (!iso) return "-";
  try {
    return new Intl.DateTimeFormat("id-ID", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    }).format(new Date(iso));
  } catch {
    return "-";
  }
}

export default function DashboardClient({ session, initialLinks, shortBaseUrl }) {
  const [links, setLinks] = useState(initialLinks || []);
  const [activeTab, setActiveTab] = useState("links"); // "links" | "analytics" | "domains"
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  // Quick shorten form state
  const [targetUrl, setTargetUrl] = useState("");
  const [customSlug, setCustomSlug] = useState("");
  const [title, setTitle] = useState("");
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState("");
  const [formSuccess, setFormSuccess] = useState("");

  // Search & filter
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all"); // "all" | "active" | "inactive"

  // Copy feedback
  const [copiedId, setCopiedId] = useState(null);

  // Edit modal
  const [editingLink, setEditingLink] = useState(null);
  const [editTitle, setEditTitle] = useState("");
  const [editSlug, setEditSlug] = useState("");
  const [editTargetUrl, setEditTargetUrl] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState("");

  const [busyId, setBusyId] = useState(null);

  const cleanShortBase = (shortBaseUrl || "https://s.sreupnjatim.com").replace(/\/$/, "");
  const shortHost = useMemo(() => formatShortHost(cleanShortBase), [cleanShortBase]);

  const stats = useMemo(() => {
    const totalLinks = links.length;
    const totalClicks = links.reduce((sum, item) => sum + (item.clicks || 0), 0);
    const activeLinks = links.filter((item) => item.isActive).length;
    const topLink = links.reduce(
      (best, item) => ((item.clicks || 0) > (best?.clicks || -1) ? item : best),
      null
    );
    return { totalLinks, totalClicks, activeLinks, topLink };
  }, [links]);

  const filteredLinks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return links.filter((item) => {
      if (statusFilter === "active" && !item.isActive) return false;
      if (statusFilter === "inactive" && item.isActive) return false;
      if (!q) return true;
      return (
        item.slug.toLowerCase().includes(q) ||
        item.targetUrl.toLowerCase().includes(q) ||
        (item.title || "").toLowerCase().includes(q)
      );
    });
  }, [links, searchQuery, statusFilter]);

  async function handleCreate(e) {
    e.preventDefault();
    setFormError("");
    setFormSuccess("");
    if (!targetUrl.trim()) {
      setFormError("Masukkan URL tujuan terlebih dahulu.");
      return;
    }

    setCreating(true);
    try {
      const res = await fetch("/api/links", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetUrl: targetUrl.trim(),
          customSlug: customSlug.trim() || undefined,
          title: title.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormError(data?.error || "Gagal membuat shortlink.");
        return;
      }

      setLinks((prev) => [data.link, ...prev]);
      setTargetUrl("");
      setCustomSlug("");
      setTitle("");
      setFormSuccess(`${cleanShortBase}/${data.link.slug}`);
      await handleCopy(`${cleanShortBase}/${data.link.slug}`, data.link.id);
    } catch {
      setFormError("Terjadi kesalahan jaringan saat membuat shortlink.");
    } finally {
      setCreating(false);
    }
  }

  async function handleCopy(url, id) {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(id);
      setTimeout(() => {
        setCopiedId((current) => (current === id ? null : current));
      }, 1800);
    } catch {
      // Clipboard API may be blocked in non-HTTPS contexts
    }
  }

  async function handleToggleActive(link) {
    setBusyId(link.id);
    try {
      const res = await fetch(`/api/links/${link.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !link.isActive }),
      });
      const data = await res.json();
      if (res.ok && data.link) {
        setLinks((prev) => prev.map((item) => (item.id === link.id ? data.link : item)));
      }
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(link) {
    if (!window.confirm(`Hapus shortlink "${shortHost}/${link.slug}"?`)) return;
    setBusyId(link.id);
    try {
      const res = await fetch(`/api/links/${link.id}`, { method: "DELETE" });
      if (res.ok) {
        setLinks((prev) => prev.filter((item) => item.id !== link.id));
      }
    } finally {
      setBusyId(null);
    }
  }

  function openEditModal(link) {
    setEditingLink(link);
    setEditTitle(link.title || "");
    setEditSlug(link.slug);
    setEditTargetUrl(link.targetUrl);
    setEditError("");
  }

  async function handleSaveEdit(e) {
    e.preventDefault();
    if (!editingLink) return;
    setSavingEdit(true);
    setEditError("");
    try {
      const res = await fetch(`/api/links/${editingLink.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: editTitle.trim(),
          slug: editSlug.trim(),
          targetUrl: editTargetUrl.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setEditError(data?.error || "Gagal memperbarui shortlink.");
        return;
      }
      setLinks((prev) => prev.map((item) => (item.id === editingLink.id ? data.link : item)));
      setEditingLink(null);
    } catch {
      setEditError("Terjadi kesalahan jaringan saat menyimpan.");
    } finally {
      setSavingEdit(false);
    }
  }

  const navItems = [
    { id: "links", label: "Links", count: stats.totalLinks },
    { id: "analytics", label: "Analytics", count: stats.totalClicks },
    { id: "domains", label: "Domains", count: 2 },
  ];

  return (
    <div className="min-h-[100dvh] bg-[#f4f7f5] text-[#0b231b] flex">
      {/* Mobile Sidebar Backdrop */}
      {mobileNavOpen && (
        <button
          type="button"
          aria-label="Tutup menu"
          onClick={() => setMobileNavOpen(false)}
          className="fixed inset-0 z-30 bg-black/40 lg:hidden"
        />
      )}

      {/* Left Sidebar (s.id style) */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 bg-white border-r border-[#e2eae5] flex flex-col justify-between transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileNavOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="p-5 space-y-6">
          {/* Brand */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-[10px] bg-[#064e3b] text-white flex items-center justify-center font-bold text-sm tracking-tight shadow-xs">
                s.
              </div>
              <div>
                <div className="font-bold text-[15px] leading-tight text-[#06241a]">
                  SRE Link
                </div>
                <div className="text-[11px] font-medium text-[#059669]">
                  {shortHost}
                </div>
              </div>
            </div>
          </div>

          {/* Navigation */}
          <nav className="space-y-1">
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id);
                    setMobileNavOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-[10px] text-sm font-medium transition-colors ${
                    active
                      ? "bg-[#ecfdf5] text-[#065f46] font-semibold"
                      : "text-[#4b6358] hover:bg-[#f6faf8] hover:text-[#06241a]"
                  }`}
                >
                  <span>{item.label}</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                      active
                        ? "bg-[#d1fae5] text-[#065f46]"
                        : "bg-[#edf2ef] text-[#4b6358]"
                    }`}
                  >
                    {item.count}
                  </span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* User Profile Footer */}
        <div className="p-4 border-t border-[#e2eae5] space-y-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-[#064e3b] text-white flex items-center justify-center text-xs font-bold shrink-0">
              {(session.name || "U").slice(0, 2).toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className="text-sm font-semibold text-[#06241a] truncate">
                {session.name}
              </div>
              <div className="text-xs text-[#567064] truncate">{session.email}</div>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="px-2 py-0.5 rounded-[6px] bg-[#ecfdf5] border border-[#a7f3d0] text-[#065f46] text-[10px] font-bold uppercase tracking-wide">
              {session.accountType}
            </span>
            <a
              href="/api/auth/logout"
              className="px-3 py-1.5 rounded-[8px] border border-[#fecaca] bg-[#fef2f2] hover:bg-[#fee2e2] text-[#991b1b] text-xs font-semibold transition-colors"
            >
              Keluar
            </a>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="h-16 bg-white border-b border-[#e2eae5] px-4 sm:px-8 flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Buka menu"
              className="lg:hidden p-2 rounded-[8px] border border-[#dce7e1] text-[#06241a] hover:bg-[#f4f7f5]"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M4 6h16M4 12h16M4 18h16"
                />
              </svg>
            </button>
            <h1 className="text-lg font-bold tracking-tight text-[#06241a]">
              {activeTab === "links" && "Links"}
              {activeTab === "analytics" && "Analytics"}
              {activeTab === "domains" && "Domains"}
            </h1>
          </div>

          <div className="flex items-center gap-2 text-xs text-[#4b6358]">
            <span className="hidden sm:inline">Domain Shortlink:</span>
            <span className="px-2.5 py-1 rounded-full bg-[#ecfdf5] border border-[#a7f3d0] text-[#065f46] font-semibold">
              {shortHost}
            </span>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-6xl w-full mx-auto space-y-6">
          {/* Quick Shorten Box (s.id signature bar) */}
          {activeTab === "links" && (
            <section className="bg-white rounded-[16px] border border-[#dce7e1] p-5 sm:p-6 shadow-2xs space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
                <h2 className="text-base font-bold text-[#06241a]">
                  Perpendek Tautan Baru
                </h2>
                <span className="text-xs text-[#567064]">
                  Hasil shortlink otomatis menggunakan{" "}
                  <strong className="text-[#065f46]">{shortHost}</strong>
                </span>
              </div>

              <form onSubmit={handleCreate} className="space-y-3">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
                  <div className="lg:col-span-6">
                    <label className="sr-only" htmlFor="target-url">
                      URL Tujuan
                    </label>
                    <input
                      id="target-url"
                      type="text"
                      value={targetUrl}
                      onChange={(e) => setTargetUrl(e.target.value)}
                      placeholder="Tempel URL panjang di sini (contoh: https://docs.google.com/...)"
                      className="w-full h-11 px-3.5 rounded-[10px] border border-[#d2ded7] bg-[#fbfdfb] text-sm text-[#06241a] placeholder:text-[#7c9287] focus:outline-none focus:ring-2 focus:ring-[#10b981]/30 focus:border-[#059669]"
                    />
                  </div>

                  <div className="lg:col-span-4 flex items-center h-11 rounded-[10px] border border-[#d2ded7] bg-[#fbfdfb] overflow-hidden focus-within:ring-2 focus-within:ring-[#10b981]/30 focus-within:border-[#059669]">
                    <span className="px-3 h-full flex items-center bg-[#f1f6f3] border-r border-[#d2ded7] text-xs font-medium text-[#4b6358] shrink-0">
                      {shortHost}/
                    </span>
                    <input
                      type="text"
                      value={customSlug}
                      onChange={(e) => setCustomSlug(e.target.value)}
                      placeholder="custom-slug (opsional)"
                      className="w-full h-full px-3 bg-transparent text-sm text-[#06241a] placeholder:text-[#7c9287] focus:outline-none"
                    />
                  </div>

                  <div className="lg:col-span-2">
                    <button
                      type="submit"
                      disabled={creating}
                      className="w-full h-11 rounded-[10px] bg-[#064e3b] hover:bg-[#065f46] disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
                    >
                      {creating ? "Memproses..." : "Shorten"}
                    </button>
                  </div>
                </div>

                <div>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Judul / label singkat (opsional, misal: Pendaftaran Oprec SRE 2026)"
                    className="w-full h-10 px-3.5 rounded-[10px] border border-[#e3ece7] bg-white text-xs sm:text-sm text-[#06241a] placeholder:text-[#7c9287] focus:outline-none focus:ring-2 focus:ring-[#10b981]/30 focus:border-[#059669]"
                  />
                </div>
              </form>

              {formError && (
                <div
                  role="alert"
                  className="px-3.5 py-2.5 rounded-[10px] bg-[#fef2f2] border border-[#fecaca] text-[#991b1b] text-xs font-medium"
                >
                  {formError}
                </div>
              )}

              {formSuccess && (
                <div className="px-3.5 py-2.5 rounded-[10px] bg-[#ecfdf5] border border-[#a7f3d0] text-[#065f46] text-xs font-medium flex items-center justify-between gap-3">
                  <span>
                    Shortlink siap dipakai & disalin: <strong>{formSuccess}</strong>
                  </span>
                </div>
              )}
            </section>
          )}

          {/* Summary Stats Cards */}
          {(activeTab === "links" || activeTab === "analytics") && (
            <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              <div className="bg-white rounded-[14px] border border-[#dce7e1] p-4">
                <div className="text-xs font-medium text-[#567064]">Total Links</div>
                <div className="mt-1 text-2xl font-bold text-[#06241a]">
                  {stats.totalLinks}
                </div>
              </div>
              <div className="bg-white rounded-[14px] border border-[#dce7e1] p-4">
                <div className="text-xs font-medium text-[#567064]">Total Klik</div>
                <div className="mt-1 text-2xl font-bold text-[#059669]">
                  {stats.totalClicks}
                </div>
              </div>
              <div className="bg-white rounded-[14px] border border-[#dce7e1] p-4">
                <div className="text-xs font-medium text-[#567064]">Link Aktif</div>
                <div className="mt-1 text-2xl font-bold text-[#06241a]">
                  {stats.activeLinks}
                </div>
              </div>
              <div className="bg-white rounded-[14px] border border-[#dce7e1] p-4">
                <div className="text-xs font-medium text-[#567064]">Terpopuler</div>
                <div className="mt-1 text-sm font-bold text-[#06241a] truncate">
                  {stats.topLink ? `/${stats.topLink.slug}` : "-"}
                </div>
                <div className="text-[11px] text-[#567064]">
                  {stats.topLink ? `${stats.topLink.clicks || 0} klik` : "Belum ada data"}
                </div>
              </div>
            </section>
          )}

          {/* Links List Section */}
          {activeTab === "links" && (
            <section className="space-y-4">
              {/* Filter & Search Bar */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="relative flex-1 max-w-md">
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari judul, slug, atau URL tujuan..."
                    className="w-full h-10 pl-3.5 pr-3 rounded-[10px] border border-[#d2ded7] bg-white text-sm text-[#06241a] placeholder:text-[#7c9287] focus:outline-none focus:ring-2 focus:ring-[#10b981]/30 focus:border-[#059669]"
                  />
                </div>

                <div className="flex items-center gap-1.5 bg-white p-1 rounded-[10px] border border-[#dce7e1] self-start">
                  {[
                    { id: "all", label: "Semua" },
                    { id: "active", label: "Aktif" },
                    { id: "inactive", label: "Nonaktif" },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setStatusFilter(tab.id)}
                      className={`px-3 py-1.5 rounded-[7px] text-xs font-semibold transition-colors cursor-pointer ${
                        statusFilter === tab.id
                          ? "bg-[#064e3b] text-white"
                          : "text-[#4b6358] hover:bg-[#f4f7f5]"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Cards */}
              {filteredLinks.length === 0 ? (
                <div className="bg-white rounded-[16px] border border-dashed border-[#cbd9d2] p-10 text-center space-y-2">
                  <div className="text-sm font-semibold text-[#06241a]">
                    {links.length === 0
                      ? "Belum ada shortlink dibuat"
                      : "Tidak ada shortlink yang cocok dengan pencarian"}
                  </div>
                  <p className="text-xs text-[#567064]">
                    {links.length === 0
                      ? "Tempel URL di kolom atas lalu klik Shorten untuk membuat tautan pertama."
                      : "Coba ubah kata kunci atau filter status."}
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredLinks.map((link) => {
                    const fullShortUrl = `${cleanShortBase}/${link.slug}`;
                    const isCopied = copiedId === link.id;
                    const isBusy = busyId === link.id;

                    return (
                      <article
                        key={link.id}
                        className="bg-white rounded-[14px] border border-[#dce7e1] p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:border-[#b9cec3] transition-colors"
                      >
                        <div className="min-w-0 space-y-1.5">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="font-bold text-[15px] text-[#06241a] truncate">
                              {link.title || link.slug}
                            </h3>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                                link.isActive
                                  ? "bg-[#ecfdf5] text-[#065f46] border border-[#a7f3d0]"
                                  : "bg-[#f3f4f6] text-[#6b7280] border border-[#e5e7eb]"
                              }`}
                            >
                              {link.isActive ? "Aktif" : "Nonaktif"}
                            </span>
                          </div>

                          <div className="flex items-center gap-2 flex-wrap">
                            <a
                              href={fullShortUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-sm font-semibold text-[#059669] hover:underline break-all"
                            >
                              {shortHost}/{link.slug}
                            </a>
                            <button
                              type="button"
                              onClick={() => handleCopy(fullShortUrl, link.id)}
                              className="px-2.5 py-1 rounded-[7px] bg-[#f1f6f3] hover:bg-[#e2ede7] text-[#064e3b] text-xs font-semibold transition-colors cursor-pointer"
                            >
                              {isCopied ? "Tersalin!" : "Copy"}
                            </button>
                          </div>

                          <div className="text-xs text-[#567064] truncate max-w-2xl">
                            <a
                              href={link.targetUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="hover:underline"
                            >
                              {link.targetUrl}
                            </a>
                          </div>

                          <div className="flex items-center gap-3 text-[11px] text-[#6e8579] pt-0.5">
                            <span>{formatDate(link.createdAt)}</span>
                            {link.createdBy?.name && (
                              <span>· oleh {link.createdBy.name}</span>
                            )}
                          </div>
                        </div>

                        {/* Right Actions */}
                        <div className="flex items-center gap-2 shrink-0 flex-wrap">
                          <div className="px-3 py-1.5 rounded-[8px] bg-[#f6faf8] border border-[#e2eae5] text-xs font-semibold text-[#06241a]">
                            {link.clicks || 0} klik
                          </div>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleToggleActive(link)}
                            className="px-3 py-1.5 rounded-[8px] border border-[#dce7e1] bg-white hover:bg-[#f4f7f5] text-xs font-semibold text-[#334b40] transition-colors cursor-pointer disabled:opacity-50"
                          >
                            {link.isActive ? "Nonaktifkan" : "Aktifkan"}
                          </button>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => openEditModal(link)}
                            className="px-3 py-1.5 rounded-[8px] border border-[#dce7e1] bg-white hover:bg-[#f4f7f5] text-xs font-semibold text-[#06241a] transition-colors cursor-pointer disabled:opacity-50"
                          >
                            Edit
                          </button>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleDelete(link)}
                            className="px-3 py-1.5 rounded-[8px] border border-[#fecaca] bg-[#fef2f2] hover:bg-[#fee2e2] text-xs font-semibold text-[#991b1b] transition-colors cursor-pointer disabled:opacity-50"
                          >
                            Hapus
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* Analytics Tab */}
          {activeTab === "analytics" && (
            <section className="bg-white rounded-[16px] border border-[#dce7e1] p-5 sm:p-6 space-y-4">
              <h2 className="text-base font-bold text-[#06241a]">
                Peringkat Shortlink Berdasarkan Klik
              </h2>
              {links.length === 0 ? (
                <p className="text-sm text-[#567064]">Belum ada data klik.</p>
              ) : (
                <div className="divide-y divide-[#edf2ef]">
                  {[...links]
                    .sort((a, b) => (b.clicks || 0) - (a.clicks || 0))
                    .map((item) => (
                      <div
                        key={item.id}
                        className="py-3 flex items-center justify-between gap-4 text-sm"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-[#06241a] truncate">
                            {item.title || item.slug}
                          </div>
                          <div className="text-xs text-[#059669] truncate">
                            {shortHost}/{item.slug}
                          </div>
                        </div>
                        <div className="font-bold text-[#06241a] shrink-0">
                          {item.clicks || 0} klik
                        </div>
                      </div>
                    ))}
                </div>
              )}
            </section>
          )}

          {/* Domains Tab */}
          {activeTab === "domains" && (
            <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="bg-white rounded-[16px] border border-[#dce7e1] p-5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-[#06241a]">
                    link.sreupnjatim.com
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-[#ecfdf5] text-[#065f46] text-[11px] font-semibold">
                    Dashboard
                  </span>
                </div>
                <p className="text-xs text-[#567064] leading-relaxed">
                  Domain utama untuk dashboard pengelolaan shortlink dan autentikasi SRE
                  SSO.
                </p>
              </div>

              <div className="bg-white rounded-[16px] border border-[#dce7e1] p-5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-[#06241a]">{shortHost}</span>
                  <span className="px-2 py-0.5 rounded-full bg-[#ecfdf5] text-[#065f46] text-[11px] font-semibold">
                    Shortlink Redirect
                  </span>
                </div>
                <p className="text-xs text-[#567064] leading-relaxed">
                  Domain khusus hasil shortlink. Setiap permintaan ke{" "}
                  <code>/{`<slug>`}</code> otomatis di-rewrite melalui{" "}
                  <code>src/proxy.js</code> ke handler redirect.
                </p>
              </div>
            </section>
          )}
        </main>
      </div>

      {/* Edit Modal */}
      {editingLink && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md bg-white rounded-[16px] border border-[#dce7e1] p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[#06241a]">Edit Shortlink</h2>
              <button
                type="button"
                onClick={() => setEditingLink(null)}
                className="text-xs font-semibold text-[#567064] hover:text-[#06241a]"
              >
                Tutup
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#334b40]">Judul</label>
                <input
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full h-10 px-3 rounded-[10px] border border-[#d2ded7] text-sm text-[#06241a]"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#334b40]">Slug</label>
                <div className="flex items-center h-10 rounded-[10px] border border-[#d2ded7] overflow-hidden">
                  <span className="px-2.5 h-full flex items-center bg-[#f1f6f3] border-r border-[#d2ded7] text-xs text-[#4b6358]">
                    {shortHost}/
                  </span>
                  <input
                    type="text"
                    value={editSlug}
                    onChange={(e) => setEditSlug(e.target.value)}
                    className="w-full h-full px-3 text-sm text-[#06241a] focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#334b40]">URL Tujuan</label>
                <input
                  type="text"
                  value={editTargetUrl}
                  onChange={(e) => setEditTargetUrl(e.target.value)}
                  className="w-full h-10 px-3 rounded-[10px] border border-[#d2ded7] text-sm text-[#06241a]"
                />
              </div>

              {editError && (
                <div className="px-3 py-2 rounded-[8px] bg-[#fef2f2] border border-[#fecaca] text-[#991b1b] text-xs font-medium">
                  {editError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingLink(null)}
                  className="px-4 py-2 rounded-[9px] border border-[#dce7e1] text-xs font-semibold text-[#334b40] hover:bg-[#f4f7f5]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="px-4 py-2 rounded-[9px] bg-[#064e3b] hover:bg-[#065f46] text-white text-xs font-semibold disabled:opacity-60"
                >
                  {savingEdit ? "Menyimpan..." : "Simpan Perubahan"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
