"use client";

import { useEffect, useMemo, useRef, useState } from "react";

function formatShortHost(shortBaseUrl) {
  try {
    return new URL(shortBaseUrl).host;
  } catch {
    return "s.sreupnjatim.com";
  }
}

function getHostname(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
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

function randomSlugSuggestion() {
  const words = ["sre", "event", "oprec", "link", "info", "daftar", "materi"];
  const prefix = words[Math.floor(Math.random() * words.length)];
  const suffix = Math.random().toString(36).slice(2, 6);
  return `${prefix}-${suffix}`;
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

  // Search, filter & sort
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all"); // "all" | "active" | "inactive"
  const [sortBy, setSortBy] = useState("newest"); // "newest" | "clicks" | "title"
  const searchInputRef = useRef(null);

  // Feedback states
  const [copiedId, setCopiedId] = useState(null);
  const [toast, setToast] = useState(null); // { message, tone: "success" | "error" }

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

  useEffect(() => {
    function onKeyDown(e) {
      if (
        e.key === "/" &&
        document.activeElement?.tagName !== "INPUT" &&
        document.activeElement?.tagName !== "TEXTAREA"
      ) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  function showToast(message, tone = "success") {
    setToast({ message, tone });
    setTimeout(() => {
      setToast((curr) => (curr?.message === message ? null : curr));
    }, 2600);
  }

  const stats = useMemo(() => {
    const totalLinks = links.length;
    const totalClicks = links.reduce((sum, item) => sum + (item.clicks || 0), 0);
    const activeLinks = links.filter((item) => item.isActive).length;
    const topLink = links.reduce(
      (best, item) => ((item.clicks || 0) > (best?.clicks || -1) ? item : best),
      null
    );
    const maxClicks = Math.max(1, ...links.map((item) => item.clicks || 0));
    return { totalLinks, totalClicks, activeLinks, topLink, maxClicks };
  }, [links]);

  const domainBreakdown = useMemo(() => {
    const counts = new Map();
    for (const item of links) {
      const host = getHostname(item.targetUrl) || "lainnya";
      counts.set(host, (counts.get(host) || 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([domain, count]) => ({ domain, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);
  }, [links]);

  const filteredLinks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = links.filter((item) => {
      if (statusFilter === "active" && !item.isActive) return false;
      if (statusFilter === "inactive" && item.isActive) return false;
      if (!q) return true;
      return (
        item.slug.toLowerCase().includes(q) ||
        item.targetUrl.toLowerCase().includes(q) ||
        (item.title || "").toLowerCase().includes(q)
      );
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === "clicks") return (b.clicks || 0) - (a.clicks || 0);
      if (sortBy === "title") return (a.title || a.slug).localeCompare(b.title || b.slug);
      return new Date(b.createdAt) - new Date(a.createdAt);
    });
  }, [links, searchQuery, statusFilter, sortBy]);

  async function handleCopy(url, id) {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(id);
      showToast(`Tersalin: ${url}`);
      setTimeout(() => {
        setCopiedId((current) => (current === id ? null : current));
      }, 1800);
    } catch {
      showToast("Gagal menyalin ke clipboard.", "error");
    }
  }

  async function handleCreate(e) {
    e.preventDefault();
    setFormError("");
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
      await handleCopy(`${cleanShortBase}/${data.link.slug}`, data.link.id);
    } catch {
      setFormError("Terjadi kesalahan jaringan saat membuat shortlink.");
    } finally {
      setCreating(false);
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
        showToast(
          data.link.isActive
            ? `/${data.link.slug} diaktifkan kembali`
            : `/${data.link.slug} dinonaktifkan`
        );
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
        showToast(`Shortlink /${link.slug} dihapus`);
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
      showToast(`Perubahan /${data.link.slug} disimpan`);
    } catch {
      setEditError("Terjadi kesalahan jaringan saat menyimpan.");
    } finally {
      setSavingEdit(false);
    }
  }

  const navItems = [
    {
      id: "links",
      label: "Links",
      count: stats.totalLinks,
      icon: (
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1"
          />
        </svg>
      ),
    },
    {
      id: "analytics",
      label: "Analytics",
      count: stats.totalClicks,
      icon: (
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"
          />
        </svg>
      ),
    },
    {
      id: "domains",
      label: "Domains",
      count: 2,
      icon: (
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M21 12a9 9 0 01-9 9m9-9a9 9 0 00-9-9m9 9H3m9 9a9 9 0 01-9-9m9 9c1.657 0 3-4.03 3-9s-1.343-9-3-9m0 18c-1.657 0-3-4.03-3-9s1.343-9 3-9m-9 9a9 9 0 019-9"
          />
        </svg>
      ),
    },
  ];

  return (
    <div className="min-h-[100dvh] bg-[#f3f7f5] text-[#0b231b] flex">
      {/* Mobile Sidebar Backdrop */}
      {mobileNavOpen && (
        <button
          type="button"
          aria-label="Tutup menu"
          onClick={() => setMobileNavOpen(false)}
          className="fixed inset-0 z-30 bg-black/45 backdrop-blur-[1px] lg:hidden"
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
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-[12px] bg-gradient-to-br from-[#064e3b] to-[#059669] text-white flex items-center justify-center font-extrabold text-base tracking-tight shadow-sm">
              s.
            </div>
            <div>
              <div className="font-bold text-[15px] leading-tight text-[#06241a]">
                SRE Link
              </div>
              <div className="text-[11px] font-semibold text-[#059669]">
                UPN Veteran Jatim
              </div>
            </div>
          </div>

          {/* Navigation */}
          <nav className="space-y-1.5">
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
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-[11px] text-sm font-medium transition-all cursor-pointer ${
                    active
                      ? "bg-[#ecfdf5] text-[#065f46] font-semibold shadow-2xs ring-1 ring-[#a7f3d0]"
                      : "text-[#4b6358] hover:bg-[#f6faf8] hover:text-[#06241a]"
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    {item.icon}
                    {item.label}
                  </span>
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

          {/* Shortcut tip card */}
          <div className="p-3.5 rounded-[12px] bg-[#f7faf8] border border-[#e3ece7] space-y-1">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#059669]">
              Domain Aktif
            </div>
            <div className="text-xs font-semibold text-[#06241a] truncate">
              {shortHost}
            </div>
            <p className="text-[11px] text-[#567064] leading-relaxed">
              Semua tautan baru otomatis diarahkan ke domain pendek SRE.
            </p>
          </div>
        </div>

        {/* User Profile Footer */}
        <div className="p-4 border-t border-[#e2eae5] bg-[#fafcfb] space-y-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-gradient-to-br from-[#064e3b] to-[#10b981] text-white flex items-center justify-center text-xs font-bold shrink-0">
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
        <header className="h-16 bg-white/90 backdrop-blur-md border-b border-[#e2eae5] px-4 sm:px-8 flex items-center justify-between gap-4 sticky top-0 z-20">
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
            <div>
              <h1 className="text-lg font-bold tracking-tight text-[#06241a]">
                {activeTab === "links" && "Manajemen Shortlink"}
                {activeTab === "analytics" && "Analitik Performa"}
                {activeTab === "domains" && "Konfigurasi Domain"}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 text-xs">
            <span className="hidden md:inline text-[#567064]">
              Tekan <kbd className="px-1.5 py-0.5 rounded bg-[#edf2ef] font-mono text-[11px]">/</kbd> untuk cari
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#ecfdf5] border border-[#a7f3d0] text-[#065f46] font-semibold">
              <span className="w-2 h-2 rounded-full bg-[#10b981]" />
              {shortHost}
            </span>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-6xl w-full mx-auto space-y-6">
          {/* Hero Quick Shorten Card */}
          {activeTab === "links" && (
            <section className="relative overflow-hidden rounded-[20px] bg-gradient-to-br from-[#042f24] via-[#064e3b] to-[#047857] text-white p-5 sm:p-7 shadow-lg">
              <div className="pointer-events-none absolute -right-16 -top-16 w-56 h-56 rounded-full bg-white/10 blur-2xl" />
              <div className="relative space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <div>
                    <h2 className="text-lg sm:text-xl font-bold tracking-tight">
                      Perpendek Tautan Baru
                    </h2>
                    <p className="text-xs sm:text-sm text-emerald-100/85">
                      Buat tautan singkat resmi SRE UPNVJT dalam hitungan detik.
                    </p>
                  </div>
                  <span className="self-start sm:self-auto px-3 py-1 rounded-full bg-white/15 border border-white/20 text-xs font-semibold backdrop-blur-xs">
                    {shortHost}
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
                        placeholder="Tempel URL panjang (contoh: https://docs.google.com/...)"
                        className="w-full h-12 px-4 rounded-[12px] bg-white text-sm text-[#06241a] placeholder:text-[#6e8579] shadow-xs focus:outline-none focus:ring-2 focus:ring-emerald-300"
                      />
                    </div>

                    <div className="lg:col-span-4 flex items-center h-12 rounded-[12px] bg-white overflow-hidden shadow-xs focus-within:ring-2 focus-within:ring-emerald-300">
                      <span className="px-3 h-full flex items-center bg-[#ecfdf5] border-r border-[#d1fae5] text-xs font-semibold text-[#065f46] shrink-0">
                        {shortHost}/
                      </span>
                      <input
                        type="text"
                        value={customSlug}
                        onChange={(e) => setCustomSlug(e.target.value)}
                        placeholder="custom-slug"
                        className="w-full h-full px-3 bg-transparent text-sm text-[#06241a] placeholder:text-[#6e8579] focus:outline-none"
                      />
                      <button
                        type="button"
                        title="Acak slug"
                        onClick={() => setCustomSlug(randomSlugSuggestion())}
                        className="px-2.5 h-full text-[11px] font-semibold text-[#059669] hover:bg-[#ecfdf5] border-l border-[#edf2ef] transition-colors cursor-pointer shrink-0"
                      >
                        Acak
                      </button>
                    </div>

                    <div className="lg:col-span-2">
                      <button
                        type="submit"
                        disabled={creating}
                        className="w-full h-12 rounded-[12px] bg-[#10b981] hover:bg-[#34d399] disabled:opacity-60 text-[#042f24] text-sm font-bold shadow-sm transition-colors cursor-pointer"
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
                      className="w-full h-10 px-4 rounded-[10px] bg-white/12 border border-white/20 text-xs sm:text-sm text-white placeholder:text-emerald-100/70 focus:outline-none focus:bg-white/18 focus:border-white/40"
                    />
                  </div>
                </form>

                {formError && (
                  <div
                    role="alert"
                    className="px-4 py-2.5 rounded-[10px] bg-red-500/20 border border-red-300/40 text-red-100 text-xs font-medium"
                  >
                    {formError}
                  </div>
                )}
              </div>
            </section>
          )}

          {/* Summary Stats Cards */}
          {(activeTab === "links" || activeTab === "analytics") && (
            <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              <div className="bg-white rounded-[16px] border border-[#dce7e1] p-4 sm:p-5 flex items-start justify-between gap-3">
                <div>
                  <div className="text-xs font-medium text-[#567064]">Total Links</div>
                  <div className="mt-1.5 text-2xl font-extrabold text-[#06241a]">
                    {stats.totalLinks}
                  </div>
                </div>
                <div className="w-9 h-9 rounded-[10px] bg-[#ecfdf5] text-[#059669] flex items-center justify-center shrink-0">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101" />
                  </svg>
                </div>
              </div>

              <div className="bg-white rounded-[16px] border border-[#dce7e1] p-4 sm:p-5 flex items-start justify-between gap-3">
                <div>
                  <div className="text-xs font-medium text-[#567064]">Total Klik</div>
                  <div className="mt-1.5 text-2xl font-extrabold text-[#059669]">
                    {stats.totalClicks}
                  </div>
                </div>
                <div className="w-9 h-9 rounded-[10px] bg-[#ecfdf5] text-[#059669] flex items-center justify-center shrink-0">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 15l-2 5L9 9l11 4-5 2zm0 0l5 5" />
                  </svg>
                </div>
              </div>

              <div className="bg-white rounded-[16px] border border-[#dce7e1] p-4 sm:p-5 flex items-start justify-between gap-3">
                <div>
                  <div className="text-xs font-medium text-[#567064]">Link Aktif</div>
                  <div className="mt-1.5 text-2xl font-extrabold text-[#06241a]">
                    {stats.activeLinks}
                  </div>
                </div>
                <div className="w-9 h-9 rounded-[10px] bg-[#ecfdf5] text-[#059669] flex items-center justify-center shrink-0">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                </div>
              </div>

              <div className="bg-white rounded-[16px] border border-[#dce7e1] p-4 sm:p-5 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-medium text-[#567064]">Terpopuler</div>
                  <div className="mt-1.5 text-sm font-bold text-[#06241a] truncate">
                    {stats.topLink ? `/${stats.topLink.slug}` : "-"}
                  </div>
                  <div className="text-[11px] text-[#567064]">
                    {stats.topLink ? `${stats.topLink.clicks || 0} klik` : "Belum ada data"}
                  </div>
                </div>
                <div className="w-9 h-9 rounded-[10px] bg-[#fef3c7] text-[#d97706] flex items-center justify-center shrink-0">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" />
                  </svg>
                </div>
              </div>
            </section>
          )}

          {/* Links List Section */}
          {activeTab === "links" && (
            <section className="space-y-4">
              {/* Filter, Search & Sort Bar */}
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="relative flex-1 max-w-md">
                  <svg
                    className="w-4 h-4 text-[#7c9287] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                    />
                  </svg>
                  <input
                    ref={searchInputRef}
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari judul, slug, atau URL tujuan..."
                    className="w-full h-10 pl-10 pr-3 rounded-[10px] border border-[#d2ded7] bg-white text-sm text-[#06241a] placeholder:text-[#7c9287] focus:outline-none focus:ring-2 focus:ring-[#10b981]/30 focus:border-[#059669]"
                  />
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <div className="flex items-center gap-1 bg-white p-1 rounded-[10px] border border-[#dce7e1]">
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

                  <select
                    aria-label="Urutkan"
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value)}
                    className="h-10 px-3 rounded-[10px] border border-[#dce7e1] bg-white text-xs font-semibold text-[#334b40] focus:outline-none focus:ring-2 focus:ring-[#10b981]/30"
                  >
                    <option value="newest">Terbaru</option>
                    <option value="clicks">Klik Terbanyak</option>
                    <option value="title">Judul (A-Z)</option>
                  </select>
                </div>
              </div>

              {/* Cards */}
              {filteredLinks.length === 0 ? (
                <div className="bg-white rounded-[16px] border border-dashed border-[#cbd9d2] p-12 text-center space-y-2">
                  <div className="text-sm font-bold text-[#06241a]">
                    {links.length === 0
                      ? "Belum ada shortlink dibuat"
                      : "Tidak ada shortlink yang cocok"}
                  </div>
                  <p className="text-xs text-[#567064]">
                    {links.length === 0
                      ? "Tempel URL panjang di panel hijau di atas lalu klik Shorten."
                      : "Coba ubah kata kunci pencarian atau filter status."}
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredLinks.map((link) => {
                    const fullShortUrl = `${cleanShortBase}/${link.slug}`;
                    const destHost = getHostname(link.targetUrl);
                    const isCopied = copiedId === link.id;
                    const isBusy = busyId === link.id;

                    return (
                      <article
                        key={link.id}
                        className="bg-white rounded-[16px] border border-[#dce7e1] p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:border-[#a7f3d0] hover:shadow-sm transition-all"
                      >
                        <div className="flex items-start gap-3.5 min-w-0">
                          <div className="w-10 h-10 rounded-[11px] bg-[#f1f6f3] border border-[#dce7e1] text-[#064e3b] flex items-center justify-center font-bold text-sm shrink-0 uppercase">
                            {(destHost || link.slug).slice(0, 2)}
                          </div>

                          <div className="min-w-0 space-y-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <h3 className="font-bold text-[15px] text-[#06241a] truncate">
                                {link.title || link.slug}
                              </h3>
                              <span
                                className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                                  link.isActive
                                    ? "bg-[#ecfdf5] text-[#065f46] border border-[#a7f3d0]"
                                    : "bg-[#f3f4f6] text-[#6b7280] border border-[#e5e7eb]"
                                }`}
                              >
                                <span
                                  className={`w-1.5 h-1.5 rounded-full ${
                                    link.isActive ? "bg-[#10b981]" : "bg-[#9ca3af]"
                                  }`}
                                />
                                {link.isActive ? "Aktif" : "Nonaktif"}
                              </span>
                            </div>

                            <div className="flex items-center gap-2 flex-wrap">
                              <a
                                href={fullShortUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-sm font-bold text-[#059669] hover:underline break-all"
                              >
                                {shortHost}/{link.slug}
                              </a>
                              <button
                                type="button"
                                onClick={() => handleCopy(fullShortUrl, link.id)}
                                className={`px-2.5 py-0.5 rounded-[7px] text-xs font-semibold transition-colors cursor-pointer ${
                                  isCopied
                                    ? "bg-[#064e3b] text-white"
                                    : "bg-[#f1f6f3] hover:bg-[#d1fae5] text-[#064e3b]"
                                }`}
                              >
                                {isCopied ? "Tersalin!" : "Copy"}
                              </button>
                            </div>

                            <div className="text-xs text-[#567064] truncate max-w-xl">
                              <a
                                href={link.targetUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="hover:underline"
                              >
                                {link.targetUrl}
                              </a>
                            </div>

                            <div className="flex items-center gap-2.5 text-[11px] text-[#6e8579] pt-0.5">
                              <span>{formatDate(link.createdAt)}</span>
                              {link.createdBy?.name && (
                                <span>· oleh {link.createdBy.name}</span>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Right Actions */}
                        <div className="flex items-center gap-2 shrink-0 flex-wrap">
                          <div className="px-3 py-1.5 rounded-[9px] bg-[#f6faf8] border border-[#e2eae5] text-xs font-bold text-[#06241a]">
                            {link.clicks || 0} klik
                          </div>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleToggleActive(link)}
                            className="px-3 py-1.5 rounded-[9px] border border-[#dce7e1] bg-white hover:bg-[#f4f7f5] text-xs font-semibold text-[#334b40] transition-colors cursor-pointer disabled:opacity-50"
                          >
                            {link.isActive ? "Nonaktifkan" : "Aktifkan"}
                          </button>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => openEditModal(link)}
                            className="px-3 py-1.5 rounded-[9px] border border-[#dce7e1] bg-white hover:bg-[#f4f7f5] text-xs font-semibold text-[#06241a] transition-colors cursor-pointer disabled:opacity-50"
                          >
                            Edit
                          </button>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleDelete(link)}
                            className="px-3 py-1.5 rounded-[9px] border border-[#fecaca] bg-[#fef2f2] hover:bg-[#fee2e2] text-xs font-semibold text-[#991b1b] transition-colors cursor-pointer disabled:opacity-50"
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
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              <section className="lg:col-span-2 bg-white rounded-[16px] border border-[#dce7e1] p-5 sm:p-6 space-y-4">
                <h2 className="text-base font-bold text-[#06241a]">
                  Peringkat Shortlink Berdasarkan Klik
                </h2>
                {links.length === 0 ? (
                  <p className="text-sm text-[#567064]">Belum ada data klik.</p>
                ) : (
                  <div className="space-y-4">
                    {[...links]
                      .sort((a, b) => (b.clicks || 0) - (a.clicks || 0))
                      .map((item) => {
                        const pct = Math.round(((item.clicks || 0) / stats.maxClicks) * 100);
                        return (
                          <div key={item.id} className="space-y-1.5">
                            <div className="flex items-center justify-between gap-4 text-sm">
                              <div className="min-w-0">
                                <span className="font-semibold text-[#06241a] truncate block">
                                  {item.title || item.slug}
                                </span>
                                <span className="text-xs text-[#059669]">
                                  {shortHost}/{item.slug}
                                </span>
                              </div>
                              <span className="font-bold text-[#06241a] shrink-0">
                                {item.clicks || 0} klik
                              </span>
                            </div>
                            <div className="h-2 rounded-full bg-[#edf2ef] overflow-hidden">
                              <div
                                className="h-full rounded-full bg-gradient-to-r from-[#064e3b] to-[#10b981] transition-all"
                                style={{ width: `${Math.max(pct, item.clicks ? 6 : 0)}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                  </div>
                )}
              </section>

              <section className="bg-white rounded-[16px] border border-[#dce7e1] p-5 sm:p-6 space-y-4">
                <h2 className="text-base font-bold text-[#06241a]">
                  Domain Tujuan Teratas
                </h2>
                {domainBreakdown.length === 0 ? (
                  <p className="text-sm text-[#567064]">Belum ada data domain.</p>
                ) : (
                  <div className="divide-y divide-[#edf2ef]">
                    {domainBreakdown.map((item) => (
                      <div
                        key={item.domain}
                        className="py-2.5 flex items-center justify-between gap-3 text-sm"
                      >
                        <span className="font-medium text-[#06241a] truncate">
                          {item.domain}
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full bg-[#ecfdf5] text-[#065f46] text-xs font-bold">
                          {item.count} link
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {/* Domains Tab */}
          {activeTab === "domains" && (
            <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="bg-white rounded-[16px] border border-[#dce7e1] p-5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-[#06241a]">
                    link.sreupnjatim.com
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#ecfdf5] text-[#065f46] text-[11px] font-semibold">
                    Dashboard
                  </span>
                </div>
                <p className="text-xs text-[#567064] leading-relaxed">
                  Domain utama untuk dashboard pengelolaan shortlink dan autentikasi SRE
                  SSO.
                </p>
              </div>

              <div className="bg-white rounded-[16px] border border-[#dce7e1] p-5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-[#06241a]">{shortHost}</span>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#ecfdf5] text-[#065f46] text-[11px] font-semibold">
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
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[1px] flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md bg-white rounded-[18px] border border-[#dce7e1] p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[#06241a]">Edit Shortlink</h2>
              <button
                type="button"
                onClick={() => setEditingLink(null)}
                className="text-xs font-semibold text-[#567064] hover:text-[#06241a] cursor-pointer"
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
                  className="px-4 py-2 rounded-[9px] border border-[#dce7e1] text-xs font-semibold text-[#334b40] hover:bg-[#f4f7f5] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="px-4 py-2 rounded-[9px] bg-[#064e3b] hover:bg-[#065f46] text-white text-xs font-semibold disabled:opacity-60 cursor-pointer"
                >
                  {savingEdit ? "Menyimpan..." : "Simpan Perubahan"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Floating Toast */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-[12px] shadow-lg text-xs font-semibold flex items-center gap-2 border ${
            toast.tone === "error"
              ? "bg-[#991b1b] text-white border-[#7f1d1d]"
              : "bg-[#06241a] text-white border-[#065f46]"
          }`}
        >
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
}
