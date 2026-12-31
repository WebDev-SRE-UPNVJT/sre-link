"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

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

function formatExpiry(iso) {
  if (!iso) return "";
  try {
    return new Intl.DateTimeFormat("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(new Date(iso));
  } catch {
    return "";
  }
}

function randomSlugSuggestion() {
  const words = ["sre", "event", "oprec", "info", "daftar", "materi"];
  const prefix = words[Math.floor(Math.random() * words.length)];
  const suffix = Math.random().toString(36).slice(2, 6);
  return `${prefix}-${suffix}`;
}

function formatShortDay(dayStr) {
  if (!dayStr) return "";
  const [, month, day] = dayStr.split("-");
  return `${day}/${month}`;
}

function BreakdownCard({ title, dataMap, totalClicks }) {
  const entries = Object.entries(dataMap || {}).sort((a, b) => b[1] - a[1]);
  return (
    <div className="bg-white rounded-[12px] border border-[#e3e7e4] p-4 sm:p-5 space-y-3">
      <h3 className="text-sm font-semibold text-[#0f1f19]">{title}</h3>
      {entries.length === 0 ? (
        <p className="text-xs text-[#4c5e56]">Belum ada data klik.</p>
      ) : (
        <div className="space-y-2.5">
          {entries.map(([label, count]) => {
            const pct = totalClicks > 0 ? Math.round((count / totalClicks) * 100) : 0;
            return (
              <div key={label} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[#0f1f19] truncate">{label}</span>
                  <span className="tabular-nums text-[#4c5e56]">
                    {count} ({pct}%)
                  </span>
                </div>
                <div className="h-1.5 rounded-[3px] bg-[#eff2f0] overflow-hidden">
                  <div
                    className="h-full bg-[#065f46]"
                    style={{ width: `${Math.max(pct, 4)}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function getDefaultExpiryParts() {
  const d = new Date(Date.now() + 24 * 60 * 60 * 1000);
  return {
    day: d.getDate(),
    month: d.getMonth(),
    year: d.getFullYear(),
    hour: d.getHours(),
    minute: d.getMinutes(),
  };
}

export default function DashboardClient({ session, initialLinks, shortBaseUrl }) {
  const [links, setLinks] = useState(initialLinks || []);
  const [activeTab, setActiveTab] = useState("links"); // "links" | "analytics" | "domains"
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  // Create / Edit Link Modal state
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [editingLink, setEditingLink] = useState(null);
  const [targetUrl, setTargetUrl] = useState("");
  const [title, setTitle] = useState("");
  const [customSlug, setCustomSlug] = useState("");
  const [hasExpiry, setHasExpiry] = useState(false);
  const [expiryParts, setExpiryParts] = useState(getDefaultExpiryParts);
  const [utmSource, setUtmSource] = useState("");
  const [utmMedium, setUtmMedium] = useState("");
  const [utmCampaign, setUtmCampaign] = useState("");
  const [protectEnabled, setProtectEnabled] = useState(false);
  const [linkPassword, setLinkPassword] = useState("");
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState("");

  // Search, filter & sort
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all"); // "all" | "active" | "inactive"
  const [sortBy, setSortBy] = useState("newest"); // "newest" | "clicks" | "title"
  const searchInputRef = useRef(null);

  // Feedback
  const [copiedId, setCopiedId] = useState(null);
  const [toast, setToast] = useState(null);

  const [busyId, setBusyId] = useState(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [selectedAnalyticsId, setSelectedAnalyticsId] = useState(
    () => (initialLinks && initialLinks[0]?.id) || ""
  );

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);

  const cleanShortBase = (shortBaseUrl || "https://s.sreupnjatim.com").replace(/\/$/, "");
  const shortHost = useMemo(() => formatShortHost(cleanShortBase), [cleanShortBase]);

  const computedExpiryDate = useMemo(() => {
    if (!hasExpiry) return null;
    const d = new Date(
      Number(expiryParts.year),
      Number(expiryParts.month),
      Number(expiryParts.day),
      Number(expiryParts.hour),
      Number(expiryParts.minute),
      0,
      0
    );
    return Number.isNaN(d.getTime()) ? null : d;
  }, [hasExpiry, expiryParts]);

  useEffect(() => {
    function onKeyDown(e) {
      if (e.key === "Escape") {
        if (createModalOpen) setCreateModalOpen(false);
        if (mobileNavOpen) setMobileNavOpen(false);
        return;
      }
      if (
        e.key === "/" &&
        !createModalOpen &&
        document.activeElement?.tagName !== "INPUT" &&
        document.activeElement?.tagName !== "TEXTAREA"
      ) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [createModalOpen, mobileNavOpen]);

  function showToast(message, tone = "success") {
    setToast({ message, tone });
    setTimeout(() => {
      setToast((curr) => (curr?.message === message ? null : curr));
    }, 2600);
  }

  function resetCreateModal() {
    setEditingLink(null);
    setTargetUrl("");
    setTitle("");
    setCustomSlug("");
    setHasExpiry(false);
    setExpiryParts(getDefaultExpiryParts());
    setUtmSource("");
    setUtmMedium("");
    setUtmCampaign("");
    setProtectEnabled(false);
    setLinkPassword("");
    setFormError("");
  }

  function openEditModal(link) {
    setEditingLink(link);
    setTargetUrl(link.targetUrl || "");
    setTitle(link.title || "");
    setCustomSlug(link.slug || "");
    if (link.expiresAt) {
      const d = new Date(link.expiresAt);
      setHasExpiry(true);
      setExpiryParts({
        day: d.getDate(),
        month: d.getMonth(),
        year: d.getFullYear(),
        hour: d.getHours(),
        minute: d.getMinutes(),
      });
    } else {
      setHasExpiry(false);
      setExpiryParts(getDefaultExpiryParts());
    }
    setUtmSource(link.utm?.source || "");
    setUtmMedium(link.utm?.medium || "");
    setUtmCampaign(link.utm?.campaign || "");
    setProtectEnabled(Boolean(link.isProtected));
    setLinkPassword("");
    setFormError("");
    setCreateModalOpen(true);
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

  const selectedLink = useMemo(() => {
    if (links.length === 0) return null;
    return links.find((item) => item.id === selectedAnalyticsId) || links[0];
  }, [links, selectedAnalyticsId]);

  const last7DaysSeries = useMemo(() => {
    if (!selectedLink) return [];
    const daily = selectedLink.analytics?.daily || {};
    const days = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(nowMs - i * 24 * 60 * 60 * 1000);
      const key = d.toISOString().slice(0, 10);
      days.push({ key, label: formatShortDay(key), count: daily[key] || 0 });
    }
    return days;
  }, [selectedLink, nowMs]);

  const maxDailyClicks = useMemo(
    () => Math.max(1, ...last7DaysSeries.map((d) => d.count)),
    [last7DaysSeries]
  );

  function openLinkAnalytics(linkId) {
    setSelectedAnalyticsId(linkId);
    setActiveTab("analytics");
  }

  const domainBreakdown = useMemo(() => {
    const counts = new Map();
    for (const item of links) {
      const host = getHostname(item.targetUrl) || "lainnya";
      counts.set(host, (counts.get(host) || 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([domain, count]) => ({ domain, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);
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
      setFormError("Masukkan Long URL terlebih dahulu.");
      return;
    }
    if (protectEnabled && !editingLink && !linkPassword.trim()) {
      setFormError("Masukkan kata sandi untuk Protect Link.");
      return;
    }
    if (editingLink && !customSlug.trim()) {
      setFormError("Slug tidak boleh kosong saat mengedit tautan.");
      return;
    }

    const utmPayload =
      utmSource.trim() || utmMedium.trim() || utmCampaign.trim()
        ? {
            source: utmSource.trim(),
            medium: utmMedium.trim(),
            campaign: utmCampaign.trim(),
          }
        : null;

    const expiresPayload =
      hasExpiry && computedExpiryDate ? computedExpiryDate.toISOString() : null;

    setCreating(true);
    try {
      if (editingLink) {
        const res = await fetch(`/api/links/${editingLink.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            targetUrl: targetUrl.trim(),
            title: title.trim(),
            slug: customSlug.trim(),
            expiresAt: expiresPayload,
            utm: utmPayload,
            ...(protectEnabled
              ? linkPassword.trim()
                ? { password: linkPassword.trim() }
                : {}
              : editingLink.isProtected
                ? { clearPassword: true }
                : {}),
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setFormError(data?.error || "Gagal memperbarui shortlink.");
          return;
        }
        setLinks((prev) =>
          prev.map((item) => (item.id === editingLink.id ? data.link : item))
        );
        setCreateModalOpen(false);
        resetCreateModal();
        showToast(`Perubahan /${data.link.slug} disimpan`);
        return;
      }

      const res = await fetch("/api/links", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetUrl: targetUrl.trim(),
          title: title.trim() || undefined,
          customSlug: customSlug.trim() || undefined,
          expiresAt: expiresPayload,
          utm: utmPayload,
          password: protectEnabled ? linkPassword.trim() : null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormError(data?.error || "Gagal membuat shortlink.");
        return;
      }

      setLinks((prev) => [data.link, ...prev]);
      setCreateModalOpen(false);
      resetCreateModal();
      await handleCopy(`${cleanShortBase}/${data.link.slug}`, data.link.id);
    } catch {
      setFormError("Terjadi kesalahan jaringan saat menyimpan shortlink.");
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

  const navItems = [
    {
      id: "links",
      label: "Tautan",
      count: stats.totalLinks,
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
      id: "analytics",
      label: "Analitik",
      count: stats.totalClicks,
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
    {
      id: "domains",
      label: "Domain",
      count: 2,
      icon: (
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={1.75}
            d="M21 12a9 9 0 01-9 9m9-9a9 9 0 00-9-9m9 9H3m9 9a9 9 0 01-9-9m9 9c1.657 0 3-4.03 3-9s-1.343-9-3-9m0 18c-1.657 0-3-4.03-3-9s1.343-9 3-9m-9 9a9 9 0 019-9"
          />
        </svg>
      ),
    },
  ];

  const isAdmin = session.accountType === "ADMIN";
  const currentYear = new Date().getFullYear();
  const years = Array.from({ length: 6 }, (_, i) => currentYear + i);

  return (
    <div className="min-h-[100dvh] bg-[#f6f7f6] text-[#0f1f19] flex">
      {/* Mobile Sidebar Backdrop */}
      {mobileNavOpen && (
        <button
          type="button"
          aria-label="Tutup menu"
          onClick={() => setMobileNavOpen(false)}
          className="fixed inset-0 z-30 bg-[#0f1f19]/40 lg:hidden"
        />
      )}

      {/* Left Sidebar */}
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

          <button
            type="button"
            onClick={() => {
              resetCreateModal();
              setCreateModalOpen(true);
              setMobileNavOpen(false);
            }}
            className="w-full min-h-[44px] rounded-[8px] bg-[#065f46] hover:bg-[#047857] text-white text-sm font-semibold transition-colors"
          >
            + Create Link
          </button>

          <nav aria-label="Menu utama" className="space-y-1">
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
                </button>
              );
            })}

            {isAdmin && (
              <Link
                href="/admin"
                className="w-full min-h-[44px] flex items-center justify-between px-3 py-2 rounded-[8px] text-sm text-[#4c5e56] font-medium hover:bg-[#eff2f0] hover:text-[#0f1f19] transition-colors"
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

        {/* User Profile Footer */}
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

      {/* Main Content */}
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
              {activeTab === "links" && "Manajemen Shortlink"}
              {activeTab === "analytics" && "Analitik Tautan"}
              {activeTab === "domains" && "Domain Terhubung"}
            </h1>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden md:inline font-mono text-xs font-medium text-[#065f46] px-2.5 py-1 rounded-[6px] bg-[#ecfdf5] border border-[#bbf7d0]">
              {shortHost}
            </span>
            <button
              type="button"
              onClick={() => {
                resetCreateModal();
                setCreateModalOpen(true);
              }}
              className="min-h-[40px] px-4 py-2 rounded-[8px] bg-[#065f46] hover:bg-[#047857] text-white text-xs sm:text-sm font-semibold transition-colors"
            >
              + Create Link
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-5xl w-full mx-auto space-y-6">
          {/* Compact Inline Summary Strip */}
          {(activeTab === "links" || activeTab === "analytics") && (
            <section
              aria-label="Ringkasan statistik"
              className="bg-white rounded-[12px] border border-[#e3e7e4] grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#e3e7e4]"
            >
              <div className="px-4 py-3.5">
                <div className="text-xs text-[#4c5e56]">Total Tautan</div>
                <div className="mt-1 text-xl font-semibold tabular-nums text-[#0f1f19]">
                  {stats.totalLinks}
                </div>
              </div>
              <div className="px-4 py-3.5">
                <div className="text-xs text-[#4c5e56]">Total Klik</div>
                <div className="mt-1 text-xl font-semibold tabular-nums text-[#065f46]">
                  {stats.totalClicks}
                </div>
              </div>
              <div className="px-4 py-3.5">
                <div className="text-xs text-[#4c5e56]">Status Aktif</div>
                <div className="mt-1 text-xl font-semibold tabular-nums text-[#0f1f19]">
                  {stats.activeLinks}
                </div>
              </div>
              <div className="px-4 py-3.5 min-w-0">
                <div className="text-xs text-[#4c5e56]">Paling Banyak Diklik</div>
                <div className="mt-1 text-sm font-semibold font-mono text-[#0f1f19] truncate">
                  {stats.topLink ? `/${stats.topLink.slug}` : "-"}
                </div>
                <div className="text-xs text-[#4c5e56] tabular-nums">
                  {stats.topLink ? `${stats.topLink.clicks || 0} klik` : "Belum ada data"}
                </div>
              </div>
            </section>
          )}

          {/* Links Directory */}
          {activeTab === "links" && (
            <section aria-label="Daftar shortlink" className="space-y-3">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="relative flex-1 max-w-md">
                  <label htmlFor="search-links" className="sr-only">
                    Cari shortlink
                  </label>
                  <svg
                    className="w-4 h-4 text-[#6e8077] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={1.75}
                      d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                    />
                  </svg>
                  <input
                    id="search-links"
                    ref={searchInputRef}
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari judul, slug, atau URL tujuan..."
                    className="w-full h-11 pl-10 pr-3 rounded-[8px] border border-[#d6dfd9] bg-white text-sm text-[#0f1f19] placeholder:text-[#6e8077] focus:border-[#065f46] focus:outline-none"
                  />
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <div className="flex items-center gap-1 bg-white p-1 rounded-[8px] border border-[#e3e7e4]">
                    {[
                      { id: "all", label: "Semua" },
                      { id: "active", label: "Aktif" },
                      { id: "inactive", label: "Nonaktif" },
                    ].map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setStatusFilter(tab.id)}
                        className={`min-h-[36px] px-3 py-1.5 rounded-[6px] text-xs font-semibold transition-colors ${
                          statusFilter === tab.id
                            ? "bg-[#0f1f19] text-white"
                            : "text-[#4c5e56] hover:bg-[#f6f7f6]"
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  <label htmlFor="sort-links" className="sr-only">
                    Urutkan daftar
                  </label>
                  <select
                    id="sort-links"
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value)}
                    className="h-11 px-3 rounded-[8px] border border-[#e3e7e4] bg-white text-xs font-semibold text-[#35473f] focus:border-[#065f46] focus:outline-none"
                  >
                    <option value="newest">Urutkan: Terbaru</option>
                    <option value="clicks">Urutkan: Klik Terbanyak</option>
                    <option value="title">Urutkan: Judul (A-Z)</option>
                  </select>
                </div>
              </div>

              {filteredLinks.length === 0 ? (
                <div className="bg-white rounded-[12px] border border-dashed border-[#cfd8d3] p-10 text-center space-y-3">
                  <div className="text-sm font-semibold text-[#0f1f19]">
                    {links.length === 0
                      ? "Belum ada shortlink yang dibuat"
                      : "Tidak ada shortlink yang cocok"}
                  </div>
                  <p className="text-xs text-[#4c5e56]">
                    {links.length === 0
                      ? "Klik tombol + Create Link untuk membuat tautan singkat dengan opsi masa berlaku, UTM, dan kata sandi."
                      : "Ubah kata kunci pencarian atau pilih filter status lain."}
                  </p>
                  {links.length === 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        resetCreateModal();
                        setCreateModalOpen(true);
                      }}
                      className="min-h-[40px] px-4 py-2 rounded-[8px] bg-[#065f46] hover:bg-[#047857] text-white text-xs font-semibold"
                    >
                      + Create Link
                    </button>
                  )}
                </div>
              ) : (
                <div className="bg-white rounded-[12px] border border-[#e3e7e4] divide-y divide-[#e3e7e4]">
                  {filteredLinks.map((link) => {
                    const fullShortUrl = `${cleanShortBase}/${link.slug}`;
                    const destHost = getHostname(link.targetUrl);
                    const isCopied = copiedId === link.id;
                    const isBusy = busyId === link.id;
                    const expired =
                      Boolean(link.expiresAt) && new Date(link.expiresAt).getTime() <= nowMs;

                    return (
                      <article key={link.id} className="p-4 sm:p-5 transition-colors hover:bg-[#fafbfa]">
                        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                            <div className="flex items-start gap-3.5 min-w-0">
                              <div className="w-9 h-9 rounded-[8px] bg-[#f1f4f2] border border-[#e3e7e4] text-[#35473f] flex items-center justify-center font-mono font-semibold text-xs shrink-0 uppercase">
                                {(destHost || link.slug).slice(0, 2)}
                              </div>

                              <div className="min-w-0 space-y-1">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <h3 className="font-semibold text-[15px] text-[#0f1f19] truncate">
                                    {link.title || link.slug}
                                  </h3>
                                  <span
                                    className={`px-2 py-0.5 rounded-[5px] text-[11px] font-semibold ${
                                      link.isActive && !expired
                                        ? "bg-[#ecfdf5] text-[#065f46]"
                                        : "bg-[#f1f4f2] text-[#4c5e56]"
                                    }`}
                                  >
                                    {expired ? "Kedaluwarsa" : link.isActive ? "Aktif" : "Nonaktif"}
                                  </span>
                                  {link.isProtected && (
                                    <span className="px-2 py-0.5 rounded-[5px] bg-[#fefce8] text-[#854d0e] text-[11px] font-semibold">
                                      Terproteksi
                                    </span>
                                  )}
                                  {link.utm && (
                                    <span className="px-2 py-0.5 rounded-[5px] bg-[#eff6ff] text-[#1e40af] text-[11px] font-semibold">
                                      UTM{link.utm.campaign ? `: ${link.utm.campaign}` : ""}
                                    </span>
                                  )}
                                </div>

                                <div className="flex items-center gap-2 flex-wrap">
                                  <a
                                    href={fullShortUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="font-mono text-sm font-medium text-[#065f46] hover:underline underline-offset-4 break-all"
                                  >
                                    {shortHost}/{link.slug}
                                  </a>
                                  <button
                                    type="button"
                                    onClick={() => handleCopy(fullShortUrl, link.id)}
                                    className={`min-h-[30px] px-2.5 py-0.5 rounded-[6px] text-xs font-semibold transition-colors ${
                                      isCopied
                                        ? "bg-[#065f46] text-white"
                                        : "bg-[#eff2f0] hover:bg-[#dfe6e2] text-[#0f1f19]"
                                    }`}
                                  >
                                    {isCopied ? "Tersalin" : "Salin"}
                                  </button>
                                </div>

                                <div className="text-xs text-[#4c5e56] truncate max-w-xl">
                                  <a
                                    href={link.targetUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="hover:underline underline-offset-2"
                                  >
                                    {link.targetUrl}
                                  </a>
                                </div>

                                <div className="text-xs text-[#63756d] tabular-nums flex flex-wrap gap-x-2">
                                  <span>{formatDate(link.createdAt)}</span>
                                  {link.createdBy?.name && <span>· oleh {link.createdBy.name}</span>}
                                  {link.expiresAt && (
                                    <span>· sampai {formatExpiry(link.expiresAt)}</span>
                                  )}
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0 flex-wrap">
                              <span className="px-2.5 py-1.5 rounded-[7px] bg-[#f6f7f6] border border-[#e3e7e4] text-xs font-semibold tabular-nums text-[#0f1f19]">
                                {link.clicks || 0} klik
                              </span>

                              <button
                                type="button"
                                onClick={() => openLinkAnalytics(link.id)}
                                className="min-h-[38px] px-3 py-1.5 rounded-[7px] border border-[#e3e7e4] bg-white hover:bg-[#ecfdf5] hover:border-[#bbf7d0] hover:text-[#065f46] text-xs font-semibold text-[#35473f] transition-colors"
                              >
                                Analitik
                              </button>

                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleToggleActive(link)}
                                className="min-h-[38px] px-3 py-1.5 rounded-[7px] border border-[#e3e7e4] bg-white hover:bg-[#f6f7f6] text-xs font-semibold text-[#35473f] transition-colors disabled:opacity-50"
                              >
                                {link.isActive ? "Nonaktifkan" : "Aktifkan"}
                              </button>

                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => openEditModal(link)}
                                className="min-h-[38px] px-3 py-1.5 rounded-[7px] border border-[#e3e7e4] bg-white hover:bg-[#f6f7f6] text-xs font-semibold text-[#0f1f19] transition-colors disabled:opacity-50"
                              >
                                Edit
                              </button>

                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleDelete(link)}
                                className="min-h-[38px] px-3 py-1.5 rounded-[7px] border border-[#fecaca] bg-white hover:bg-[#fef2f2] text-xs font-semibold text-[#991b1b] transition-colors disabled:opacity-50"
                              >
                                Hapus
                              </button>
                            </div>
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
            <div className="space-y-6">
              {/* Per-Link Selector & Detail */}
              {selectedLink ? (
                <section className="space-y-4">
                  <div className="bg-white rounded-[12px] border border-[#e3e7e4] p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="min-w-0 space-y-1">
                      <div className="text-xs font-semibold text-[#065f46]">
                        Detail Analitik Per Tautan
                      </div>
                      <h2 className="text-base font-semibold text-[#0f1f19] truncate">
                        {selectedLink.title || selectedLink.slug}
                      </h2>
                      <div className="flex items-center gap-2 flex-wrap text-xs">
                        <span className="font-mono font-medium text-[#065f46]">
                          {shortHost}/{selectedLink.slug}
                        </span>
                        <span className="text-[#4c5e56]">·</span>
                        <span className="text-[#4c5e56] truncate max-w-md">
                          {selectedLink.targetUrl}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <label htmlFor="analytics-link-select" className="sr-only">
                        Pilih tautan
                      </label>
                      <select
                        id="analytics-link-select"
                        value={selectedLink.id}
                        onChange={(e) => setSelectedAnalyticsId(e.target.value)}
                        className="h-10 px-3 rounded-[8px] border border-[#d6dfd9] bg-white text-xs font-semibold text-[#0f1f19] max-w-[240px]"
                      >
                        {links.map((item) => (
                          <option key={item.id} value={item.id}>
                            /{item.slug} ({item.clicks || 0} klik)
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Per-Link Key Metrics */}
                  <div className="bg-white rounded-[12px] border border-[#e3e7e4] grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#e3e7e4]">
                    <div className="px-4 py-3.5">
                      <div className="text-xs text-[#4c5e56]">Total Klik</div>
                      <div className="mt-1 text-xl font-semibold tabular-nums text-[#065f46]">
                        {selectedLink.clicks || 0}
                      </div>
                    </div>
                    <div className="px-4 py-3.5">
                      <div className="text-xs text-[#4c5e56]">Klik Terakhir</div>
                      <div className="mt-1 text-xs font-semibold tabular-nums text-[#0f1f19]">
                        {selectedLink.lastClickedAt
                          ? formatExpiry(selectedLink.lastClickedAt)
                          : "Belum ada"}
                      </div>
                    </div>
                    <div className="px-4 py-3.5">
                      <div className="text-xs text-[#4c5e56]">UTM Campaign</div>
                      <div className="mt-1 text-xs font-mono font-semibold text-[#0f1f19] truncate">
                        {selectedLink.utm?.campaign ||
                          selectedLink.utm?.source ||
                          "Tidak diset"}
                      </div>
                    </div>
                    <div className="px-4 py-3.5">
                      <div className="text-xs text-[#4c5e56]">Kedaluwarsa</div>
                      <div className="mt-1 text-xs font-semibold tabular-nums text-[#0f1f19]">
                        {selectedLink.expiresAt
                          ? formatExpiry(selectedLink.expiresAt)
                          : "Tidak ada"}
                      </div>
                    </div>
                  </div>

                  {/* 7-Day Click Bar Chart */}
                  <div className="bg-white rounded-[12px] border border-[#e3e7e4] p-5 space-y-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-semibold text-[#0f1f19]">
                        Tren Klik 7 Hari Terakhir
                      </h3>
                      <span className="text-xs text-[#4c5e56]">UTC harian</span>
                    </div>
                    <div className="grid grid-cols-7 gap-2 items-end h-32 pt-4">
                      {last7DaysSeries.map((day) => {
                        const heightPct = Math.round((day.count / maxDailyClicks) * 100);
                        return (
                          <div
                            key={day.key}
                            className="flex flex-col items-center gap-1.5 h-full justify-end"
                          >
                            <span className="text-[11px] font-semibold tabular-nums text-[#35473f]">
                              {day.count}
                            </span>
                            <div className="w-full max-w-[36px] flex-1 flex items-end bg-[#f6f7f6] rounded-[4px] overflow-hidden">
                              <div
                                className="w-full bg-[#065f46] rounded-[4px] transition-all"
                                style={{
                                  height: `${day.count > 0 ? Math.max(heightPct, 10) : 0}%`,
                                }}
                              />
                            </div>
                            <span className="text-[11px] font-mono text-[#4c5e56] tabular-nums">
                              {day.label}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Breakdown Grid: Device, Browser, OS, Referrer */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <BreakdownCard
                      title="Perangkat"
                      dataMap={selectedLink.analytics?.devices}
                      totalClicks={selectedLink.clicks || 0}
                    />
                    <BreakdownCard
                      title="Browser"
                      dataMap={selectedLink.analytics?.browsers}
                      totalClicks={selectedLink.clicks || 0}
                    />
                    <BreakdownCard
                      title="Sistem Operasi"
                      dataMap={selectedLink.analytics?.os}
                      totalClicks={selectedLink.clicks || 0}
                    />
                    <BreakdownCard
                      title="Referrer"
                      dataMap={selectedLink.analytics?.referrers}
                      totalClicks={selectedLink.clicks || 0}
                    />
                  </div>

                  {/* Recent Clicks Log */}
                  <div className="bg-white rounded-[12px] border border-[#e3e7e4] overflow-hidden">
                    <div className="px-5 py-3.5 border-b border-[#e3e7e4]">
                      <h3 className="text-sm font-semibold text-[#0f1f19]">
                        Riwayat Klik Terbaru (20 Terakhir)
                      </h3>
                    </div>
                    {!selectedLink.analytics?.recentClicks?.length ? (
                      <div className="p-6 text-xs text-[#4c5e56]">
                        Belum ada klik yang tercatat untuk tautan ini.
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead>
                            <tr className="border-b border-[#e3e7e4] bg-[#fafbfa] text-[#4c5e56]">
                              <th className="py-2.5 px-4 font-semibold">Waktu</th>
                              <th className="py-2.5 px-4 font-semibold">Perangkat</th>
                              <th className="py-2.5 px-4 font-semibold">OS</th>
                              <th className="py-2.5 px-4 font-semibold">Browser</th>
                              <th className="py-2.5 px-4 font-semibold">Referrer</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#e3e7e4]">
                            {selectedLink.analytics.recentClicks.map((evt, idx) => (
                              <tr key={`${evt.at}-${idx}`} className="hover:bg-[#fafbfa]">
                                <td className="py-2.5 px-4 tabular-nums text-[#0f1f19] whitespace-nowrap">
                                  {formatExpiry(evt.at)}
                                </td>
                                <td className="py-2.5 px-4 text-[#35473f]">{evt.device}</td>
                                <td className="py-2.5 px-4 text-[#35473f]">{evt.os}</td>
                                <td className="py-2.5 px-4 text-[#35473f]">{evt.browser}</td>
                                <td className="py-2.5 px-4 font-mono text-[#065f46]">
                                  {evt.referrer}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </section>
              ) : (
                <div className="bg-white rounded-[12px] border border-[#e3e7e4] p-8 text-center text-sm text-[#4c5e56]">
                  Belum ada tautan untuk dianalisis.
                </div>
              )}

              {/* Global Ranking & Top Domains */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                <section className="lg:col-span-2 bg-white rounded-[12px] border border-[#e3e7e4] p-5 sm:p-6 space-y-4">
                  <h2 className="text-base font-semibold text-[#0f1f19]">
                    Peringkat Semua Tautan
                  </h2>
                  {links.length === 0 ? (
                    <p className="text-sm text-[#4c5e56]">Belum ada data klik untuk ditampilkan.</p>
                  ) : (
                    <div className="space-y-3">
                      {[...links]
                        .sort((a, b) => (b.clicks || 0) - (a.clicks || 0))
                        .map((item) => {
                          const pct = Math.round(((item.clicks || 0) / stats.maxClicks) * 100);
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => setSelectedAnalyticsId(item.id)}
                              className="w-full text-left space-y-1.5 p-2 -mx-2 rounded-[8px] hover:bg-[#f6f7f6] transition-colors"
                            >
                              <div className="flex items-center justify-between gap-4 text-sm">
                                <div className="min-w-0">
                                  <span className="font-medium text-[#0f1f19] truncate block">
                                    {item.title || item.slug}
                                  </span>
                                  <span className="font-mono text-xs text-[#065f46]">
                                    {shortHost}/{item.slug}
                                  </span>
                                </div>
                                <span className="font-semibold tabular-nums text-[#0f1f19] shrink-0">
                                  {item.clicks || 0} klik
                                </span>
                              </div>
                              <div className="h-2 rounded-[4px] bg-[#eff2f0] overflow-hidden">
                                <div
                                  className="h-full bg-[#065f46] transition-all"
                                  style={{ width: `${Math.max(pct, item.clicks ? 4 : 0)}%` }}
                                />
                              </div>
                            </button>
                          );
                        })}
                    </div>
                  )}
                </section>

                <section className="bg-white rounded-[12px] border border-[#e3e7e4] p-5 sm:p-6 space-y-4">
                  <h2 className="text-base font-semibold text-[#0f1f19]">
                    Domain Tujuan Teratas
                  </h2>
                  {domainBreakdown.length === 0 ? (
                    <p className="text-sm text-[#4c5e56]">Belum ada data domain tujuan.</p>
                  ) : (
                    <div className="divide-y divide-[#e3e7e4]">
                      {domainBreakdown.map((item) => (
                        <div
                          key={item.domain}
                          className="py-2.5 flex items-center justify-between gap-3 text-sm"
                        >
                          <span className="font-medium text-[#0f1f19] truncate">
                            {item.domain}
                          </span>
                          <span className="font-mono text-xs font-semibold tabular-nums text-[#065f46]">
                            {item.count} link
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            </div>
          )}

          {/* Domains Tab */}
          {activeTab === "domains" && (
            <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="bg-white rounded-[12px] border border-[#e3e7e4] p-5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-sm font-semibold text-[#0f1f19]">
                    link.sreupnjatim.com
                  </span>
                  <span className="px-2 py-0.5 rounded-[5px] bg-[#ecfdf5] text-[#065f46] text-xs font-semibold">
                    Dashboard
                  </span>
                </div>
                <p className="text-xs text-[#4c5e56] leading-relaxed">
                  Domain utama untuk pengelolaan tautan dan autentikasi SRE UPNVJT SSO.
                </p>
              </div>

              <div className="bg-white rounded-[12px] border border-[#e3e7e4] p-5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-sm font-semibold text-[#0f1f19]">
                    {shortHost}
                  </span>
                  <span className="px-2 py-0.5 rounded-[5px] bg-[#ecfdf5] text-[#065f46] text-xs font-semibold">
                    Redirect
                  </span>
                </div>
                <p className="text-xs text-[#4c5e56] leading-relaxed">
                  Domain khusus hasil shortlink. Permintaan ke{" "}
                  <code className="font-mono">/&lt;slug&gt;</code> di-rewrite lewat{" "}
                  <code className="font-mono">src/proxy.js</code> ke handler redirect.
                </p>
              </div>
            </section>
          )}
        </main>
      </div>

      {/* Create Link Modal */}
      {createModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-link-title"
          className="fixed inset-0 z-50 bg-[#0f1f19]/45 flex items-center justify-center p-4 overflow-y-auto"
        >
          <div className="w-full max-w-xl bg-white rounded-[14px] border border-[#e3e7e4] shadow-xl my-auto">
            <div className="px-6 py-4 border-b border-[#e3e7e4] flex items-center justify-between">
              <h2 id="create-link-title" className="text-base font-semibold text-[#0f1f19]">
                {editingLink ? "Edit Tautan" : "Create Link"}
              </h2>
              <button
                type="button"
                onClick={() => setCreateModalOpen(false)}
                className="min-h-[36px] px-2.5 rounded-[6px] text-xs font-semibold text-[#4c5e56] hover:bg-[#f6f7f6]"
              >
                Tutup
              </button>
            </div>

            <form onSubmit={handleCreate} className="p-6 space-y-5 max-h-[82dvh] overflow-y-auto">
              {/* Long URL */}
              <div className="space-y-1.5">
                <label htmlFor="modal-long-url" className="block text-xs font-semibold text-[#35473f]">
                  Long URL
                </label>
                <input
                  id="modal-long-url"
                  type="text"
                  required
                  value={targetUrl}
                  onChange={(e) => setTargetUrl(e.target.value)}
                  placeholder="https://docs.google.com/forms/..."
                  className="w-full h-11 px-3.5 rounded-[8px] border border-[#cfd8d3] text-sm text-[#0f1f19] placeholder:text-[#6e8077] focus:border-[#065f46] focus:outline-none"
                />
              </div>

              {/* Title (Optional) */}
              <div className="space-y-1.5">
                <label htmlFor="modal-title" className="block text-xs font-semibold text-[#35473f]">
                  Title (Optional)
                </label>
                <input
                  id="modal-title"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Misal: Pendaftaran Oprec SRE 2026"
                  className="w-full h-10 px-3.5 rounded-[8px] border border-[#cfd8d3] text-sm text-[#0f1f19] placeholder:text-[#6e8077] focus:border-[#065f46] focus:outline-none"
                />
              </div>

              {/* Domain + Short URL */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-5 space-y-1.5">
                  <label htmlFor="modal-domain" className="block text-xs font-semibold text-[#35473f]">
                    Domain
                  </label>
                  <input
                    id="modal-domain"
                    type="text"
                    readOnly
                    value={shortHost}
                    className="w-full h-10 px-3 rounded-[8px] border border-[#e3e7e4] bg-[#f6f7f6] font-mono text-xs font-medium text-[#35473f]"
                  />
                </div>

                <div className="sm:col-span-7 space-y-1.5">
                  <label htmlFor="modal-short-url" className="block text-xs font-semibold text-[#35473f]">
                    Short URL (Optional)
                  </label>
                  <div className="flex items-center h-10 rounded-[8px] border border-[#cfd8d3] overflow-hidden focus-within:border-[#065f46]">
                    <span className="px-2.5 h-full flex items-center bg-[#f6f7f6] border-r border-[#e3e7e4] font-mono text-xs text-[#4c5e56]">
                      /
                    </span>
                    <input
                      id="modal-short-url"
                      type="text"
                      value={customSlug}
                      onChange={(e) => setCustomSlug(e.target.value)}
                      placeholder="custom-slug"
                      className="w-full h-full px-2.5 font-mono text-sm text-[#0f1f19] placeholder:text-[#6e8077] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setCustomSlug(randomSlugSuggestion())}
                      className="px-2.5 h-full text-xs font-semibold text-[#065f46] hover:bg-[#ecfdf5] border-l border-[#e3e7e4]"
                    >
                      Acak
                    </button>
                  </div>
                </div>
              </div>

              {/* Time-based link */}
              <div className="rounded-[10px] border border-[#e3e7e4] bg-[#fafbfa] p-4 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold text-[#0f1f19]">
                      Time-based link
                    </div>
                    <p className="text-[11px] text-[#4c5e56]">
                      {hasExpiry
                        ? "When it expires, it will no longer be accessible."
                        : "No expiration set"}
                    </p>
                  </div>
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#065f46]">
                    <input
                      type="checkbox"
                      checked={hasExpiry}
                      onChange={(e) => setHasExpiry(e.target.checked)}
                      className="w-4 h-4 accent-[#065f46]"
                    />
                    Set expiration
                  </label>
                </div>

                {hasExpiry && (
                  <div className="space-y-3 pt-2 border-t border-[#e3e7e4]">
                    <div className="text-xs font-medium text-[#0f1f19]">
                      Link will be accessible until:{" "}
                      <strong className="font-mono text-[#065f46]">
                        {computedExpiryDate ? formatExpiry(computedExpiryDate.toISOString()) : "-"}
                      </strong>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label htmlFor="exp-day" className="block text-[11px] font-medium text-[#4c5e56] mb-1">
                          Day
                        </label>
                        <select
                          id="exp-day"
                          value={expiryParts.day}
                          onChange={(e) =>
                            setExpiryParts((p) => ({ ...p, day: Number(e.target.value) }))
                          }
                          className="w-full h-9 px-2 rounded-[7px] border border-[#cfd8d3] bg-white text-xs text-[#0f1f19]"
                        >
                          {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                            <option key={d} value={d}>
                              {d}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label htmlFor="exp-month" className="block text-[11px] font-medium text-[#4c5e56] mb-1">
                          Month
                        </label>
                        <select
                          id="exp-month"
                          value={expiryParts.month}
                          onChange={(e) =>
                            setExpiryParts((p) => ({ ...p, month: Number(e.target.value) }))
                          }
                          className="w-full h-9 px-2 rounded-[7px] border border-[#cfd8d3] bg-white text-xs text-[#0f1f19]"
                        >
                          {MONTHS.map((m, idx) => (
                            <option key={m} value={idx}>
                              {m}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label htmlFor="exp-year" className="block text-[11px] font-medium text-[#4c5e56] mb-1">
                          Year
                        </label>
                        <select
                          id="exp-year"
                          value={expiryParts.year}
                          onChange={(e) =>
                            setExpiryParts((p) => ({ ...p, year: Number(e.target.value) }))
                          }
                          className="w-full h-9 px-2 rounded-[7px] border border-[#cfd8d3] bg-white text-xs text-[#0f1f19]"
                        >
                          {years.map((y) => (
                            <option key={y} value={y}>
                              {y}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label htmlFor="exp-hour" className="block text-[11px] font-medium text-[#4c5e56] mb-1">
                          Hour
                        </label>
                        <select
                          id="exp-hour"
                          value={expiryParts.hour}
                          onChange={(e) =>
                            setExpiryParts((p) => ({ ...p, hour: Number(e.target.value) }))
                          }
                          className="w-full h-9 px-2 rounded-[7px] border border-[#cfd8d3] bg-white text-xs text-[#0f1f19]"
                        >
                          {Array.from({ length: 24 }, (_, i) => i).map((h) => (
                            <option key={h} value={h}>
                              {String(h).padStart(2, "0")}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label htmlFor="exp-minute" className="block text-[11px] font-medium text-[#4c5e56] mb-1">
                          Minute
                        </label>
                        <select
                          id="exp-minute"
                          value={expiryParts.minute}
                          onChange={(e) =>
                            setExpiryParts((p) => ({ ...p, minute: Number(e.target.value) }))
                          }
                          className="w-full h-9 px-2 rounded-[7px] border border-[#cfd8d3] bg-white text-xs text-[#0f1f19]"
                        >
                          {Array.from({ length: 60 }, (_, i) => i).map((min) => (
                            <option key={min} value={min}>
                              {String(min).padStart(2, "0")}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <p className="text-[11px] text-[#63756d]">
                      *Date &amp; Time based on browser time.
                    </p>
                  </div>
                )}
              </div>

              {/* UTM Campaign Parameters */}
              <div className="rounded-[10px] border border-[#e3e7e4] bg-[#fafbfa] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-semibold text-[#0f1f19]">
                    UTM Parameters (Campaign)
                  </div>
                  <a
                    href="https://support.google.com/analytics/answer/1033863?hl=en&ref_topic=1032998#zippy=%2Cin-this-article"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[11px] font-semibold text-[#065f46] hover:underline"
                  >
                    Learn More
                  </a>
                </div>
                <p className="text-[11px] text-[#4c5e56]">
                  UTM parameters make it easy for you to know where links and clicks are coming from.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label htmlFor="utm-source" className="block text-[11px] font-medium text-[#35473f] mb-1">
                      Source
                    </label>
                    <input
                      id="utm-source"
                      type="text"
                      value={utmSource}
                      onChange={(e) => setUtmSource(e.target.value)}
                      placeholder="instagram"
                      className="w-full h-9 px-2.5 rounded-[7px] border border-[#cfd8d3] bg-white text-xs text-[#0f1f19]"
                    />
                  </div>
                  <div>
                    <label htmlFor="utm-medium" className="block text-[11px] font-medium text-[#35473f] mb-1">
                      Medium
                    </label>
                    <input
                      id="utm-medium"
                      type="text"
                      value={utmMedium}
                      onChange={(e) => setUtmMedium(e.target.value)}
                      placeholder="social"
                      className="w-full h-9 px-2.5 rounded-[7px] border border-[#cfd8d3] bg-white text-xs text-[#0f1f19]"
                    />
                  </div>
                  <div>
                    <label htmlFor="utm-campaign" className="block text-[11px] font-medium text-[#35473f] mb-1">
                      Campaign
                    </label>
                    <input
                      id="utm-campaign"
                      type="text"
                      value={utmCampaign}
                      onChange={(e) => setUtmCampaign(e.target.value)}
                      placeholder="oprec_2026"
                      className="w-full h-9 px-2.5 rounded-[7px] border border-[#cfd8d3] bg-white text-xs text-[#0f1f19]"
                    />
                  </div>
                </div>
              </div>

              {/* Protect Link */}
              <div className="rounded-[10px] border border-[#e3e7e4] bg-[#fafbfa] p-4 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold text-[#0f1f19]">
                      Protect Link
                    </div>
                    <p className="text-[11px] text-[#4c5e56]">
                      Pengunjung harus memasukkan kata sandi sebelum diarahkan ke URL tujuan.
                    </p>
                  </div>
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#065f46]">
                    <input
                      type="checkbox"
                      checked={protectEnabled}
                      onChange={(e) => setProtectEnabled(e.target.checked)}
                      className="w-4 h-4 accent-[#065f46]"
                    />
                    Aktifkan
                  </label>
                </div>

                {protectEnabled && (
                  <div>
                    <label htmlFor="link-password" className="block text-[11px] font-medium text-[#35473f] mb-1">
                      Kata Sandi Tautan
                    </label>
                    <input
                      id="link-password"
                      type="password"
                      value={linkPassword}
                      onChange={(e) => setLinkPassword(e.target.value)}
                      placeholder={
                        editingLink?.isProtected
                          ? "Kosongkan jika tetap pakai kata sandi lama"
                          : "Masukkan kata sandi"
                      }
                      className="w-full h-9 px-3 rounded-[7px] border border-[#cfd8d3] bg-white text-xs text-[#0f1f19]"
                    />
                  </div>
                )}
              </div>

              {formError && (
                <div
                  role="alert"
                  className="px-3.5 py-2.5 rounded-[8px] bg-[#fef2f2] border border-[#fecaca] text-[#991b1b] text-xs font-medium"
                >
                  {formError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#e3e7e4]">
                <button
                  type="button"
                  onClick={() => setCreateModalOpen(false)}
                  className="min-h-[40px] px-4 py-2 rounded-[8px] border border-[#e3e7e4] bg-white text-xs font-semibold text-[#35473f] hover:bg-[#f6f7f6]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="min-h-[40px] px-5 py-2 rounded-[8px] bg-[#065f46] hover:bg-[#047857] text-white text-xs font-semibold disabled:opacity-60"
                >
                  {creating
                    ? "Menyimpan..."
                    : editingLink
                      ? "Simpan Perubahan"
                      : "Create Link"}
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
          className={`fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-[8px] shadow-md text-xs font-semibold border ${
            toast.tone === "error"
              ? "bg-[#991b1b] text-white border-[#7f1d1d]"
              : "bg-[#0f1f19] text-white border-[#065f46]"
          }`}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
}
