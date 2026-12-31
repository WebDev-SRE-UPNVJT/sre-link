"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import AppShell from "@/components/AppShell";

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

function formatDateTime(iso) {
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

export default function AnalyticsClient({
  session,
  initialLinks,
  shortBaseUrl,
  initialSelectedId = "",
}) {
  const links = useMemo(() => initialLinks || [], [initialLinks]);
  const [selectedId, setSelectedId] = useState(
    () => initialSelectedId || links[0]?.id || ""
  );
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);

  const shortHost = useMemo(
    () => formatShortHost(shortBaseUrl || "https://s.sreupnjatim.com"),
    [shortBaseUrl]
  );

  const totalClicks = useMemo(
    () => links.reduce((sum, item) => sum + (item.clicks || 0), 0),
    [links]
  );

  const maxClicks = useMemo(
    () => Math.max(1, ...links.map((item) => item.clicks || 0)),
    [links]
  );

  const selectedLink = useMemo(() => {
    if (links.length === 0) return null;
    return links.find((item) => item.id === selectedId) || links[0];
  }, [links, selectedId]);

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

  return (
    <AppShell
      session={session}
      activePath="/analitik"
      pageTitle="Analitik Tautan"
      shortHost={shortHost}
      linksCount={links.length}
      totalClicks={totalClicks}
      headerAction={
        <Link
          href="/"
          className="min-h-[40px] inline-flex items-center px-3.5 py-2 rounded-[8px] border border-[#e3e7e4] bg-white hover:bg-[#f6f7f6] text-xs font-semibold text-[#0f1f19]"
        >
          ← Kembali ke Tautan
        </Link>
      }
    >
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
                onChange={(e) => setSelectedId(e.target.value)}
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
                  ? formatDateTime(selectedLink.lastClickedAt)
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
                  ? formatDateTime(selectedLink.expiresAt)
                  : "Tidak ada"}
              </div>
            </div>
          </div>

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
                          {formatDateTime(evt.at)}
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
                  const pct = Math.round(((item.clicks || 0) / maxClicks) * 100);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSelectedId(item.id)}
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
    </AppShell>
  );
}
