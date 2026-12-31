import fs from "fs/promises";
import os from "os";
import path from "path";
import crypto from "crypto";

const DATA_DIR = process.env.VERCEL
  ? path.join(os.tmpdir(), "sre-link-data")
  : path.join(process.cwd(), "data");
const LINKS_FILE = path.join(DATA_DIR, "links.json");
const LOGS_FILE = path.join(DATA_DIR, "logs.json");

const RESERVED_SLUGS = new Set(["login", "api", "r", "admin", "dashboard", "_next"]);
const SLUG_REGEX = /^[a-zA-Z0-9_-]{2,64}$/;
const MAX_LOGS = 1000;

async function ensureJsonFile(filePath) {
  await fs.mkdir(DATA_DIR, { recursive: true });
  try {
    await fs.access(filePath);
  } catch {
    await fs.writeFile(filePath, JSON.stringify([], null, 2), "utf8");
  }
}

async function readJsonArray(filePath) {
  await ensureJsonFile(filePath);
  const raw = await fs.readFile(filePath, "utf8");
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function writeJsonArray(filePath, items) {
  await ensureJsonFile(filePath);
  await fs.writeFile(filePath, JSON.stringify(items, null, 2), "utf8");
}

export function normalizeUrl(input) {
  const trimmed = String(input || "").trim();
  if (!trimmed) return null;
  const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(withProto);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export function generateRandomSlug(length = 6) {
  const alphabet = "abcdefghijkmnpqrstuvwxyz23456789";
  const bytes = crypto.randomBytes(length);
  let out = "";
  for (let i = 0; i < length; i++) {
    out += alphabet[bytes[i] % alphabet.length];
  }
  return out;
}

export function validateSlug(slug) {
  const cleaned = String(slug || "").trim();
  if (!SLUG_REGEX.test(cleaned)) {
    return {
      ok: false,
      error: "Slug harus 2-64 karakter (huruf, angka, tanda hubung '-', atau '_').",
    };
  }
  if (RESERVED_SLUGS.has(cleaned.toLowerCase())) {
    return {
      ok: false,
      error: `Slug "${cleaned}" tidak dapat digunakan karena dipesan sistem.`,
    };
  }
  return { ok: true, slug: cleaned };
}

function hashPassword(plain) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(String(plain), salt, 32).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyLinkPassword(link, plain) {
  if (!link?.passwordHash) return true;
  if (!plain || typeof plain !== "string") return false;
  const [salt, storedHex] = String(link.passwordHash).split(":");
  if (!salt || !storedHex) return false;
  try {
    const derived = crypto.scryptSync(plain, salt, 32);
    const stored = Buffer.from(storedHex, "hex");
    if (derived.length !== stored.length) return false;
    return crypto.timingSafeEqual(derived, stored);
  } catch {
    return false;
  }
}

function normalizeUtm(utmInput) {
  const source = String(utmInput?.source || "").trim();
  const medium = String(utmInput?.medium || "").trim();
  const campaign = String(utmInput?.campaign || "").trim();
  if (!source && !medium && !campaign) return null;
  return {
    ...(source ? { source } : {}),
    ...(medium ? { medium } : {}),
    ...(campaign ? { campaign } : {}),
  };
}

function parseExpiresAt(input) {
  if (!input) return { ok: true, value: null };
  const date = new Date(input);
  if (Number.isNaN(date.getTime())) {
    return { ok: false, error: "Format tanggal kedaluwarsa tidak valid." };
  }
  return { ok: true, value: date.toISOString() };
}

export function isLinkExpired(link) {
  if (!link?.expiresAt) return false;
  return new Date(link.expiresAt).getTime() <= Date.now();
}

export function buildDestinationUrl(link) {
  const url = new URL(link.targetUrl);
  if (link.utm?.source) url.searchParams.set("utm_source", link.utm.source);
  if (link.utm?.medium) url.searchParams.set("utm_medium", link.utm.medium);
  if (link.utm?.campaign) url.searchParams.set("utm_campaign", link.utm.campaign);
  return url.toString();
}

export function sanitizeLink(link) {
  if (!link) return null;
  const { passwordHash, ...rest } = link;
  return {
    ...rest,
    isProtected: Boolean(passwordHash),
  };
}

export async function appendLog({ action, user, link, details }) {
  const logs = await readJsonArray(LOGS_FILE);
  const entry = {
    id: crypto.randomUUID(),
    action,
    userId: user?.sub ? String(user.sub) : "unknown",
    userName: user?.name || "Pengguna",
    userEmail: user?.email || "",
    userRole: user?.accountType || "MEMBER",
    linkId: link?.id || null,
    slug: link?.slug || null,
    targetUrl: link?.targetUrl || null,
    details: details || "",
    createdAt: new Date().toISOString(),
  };
  logs.unshift(entry);
  if (logs.length > MAX_LOGS) {
    logs.length = MAX_LOGS;
  }
  await writeJsonArray(LOGS_FILE, logs);
  return entry;
}

export async function listLogs({ userId, action, query } = {}) {
  const logs = await readJsonArray(LOGS_FILE);
  const q = String(query || "").trim().toLowerCase();
  const uid = String(userId || "").trim();
  const act = String(action || "").trim().toUpperCase();

  return logs.filter((item) => {
    if (uid && item.userId !== uid) return false;
    if (act && item.action !== act) return false;
    if (!q) return true;
    return (
      (item.slug || "").toLowerCase().includes(q) ||
      (item.userName || "").toLowerCase().includes(q) ||
      (item.userEmail || "").toLowerCase().includes(q) ||
      (item.userId || "").toLowerCase().includes(q) ||
      (item.details || "").toLowerCase().includes(q)
    );
  });
}

export async function listLinks() {
  const links = await readJsonArray(LINKS_FILE);
  return links
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .map(sanitizeLink);
}

export async function getRawLinkBySlug(slug) {
  const target = String(slug || "").trim().toLowerCase();
  if (!target) return null;
  const links = await readJsonArray(LINKS_FILE);
  return links.find((item) => item.slug.toLowerCase() === target) || null;
}

export async function createLink({
  targetUrl,
  customSlug,
  title,
  expiresAt,
  utm,
  password,
  createdBy,
}) {
  const normalizedUrl = normalizeUrl(targetUrl);
  if (!normalizedUrl) {
    return { ok: false, status: 400, error: "URL tujuan tidak valid." };
  }

  const expiryCheck = parseExpiresAt(expiresAt);
  if (!expiryCheck.ok) {
    return { ok: false, status: 400, error: expiryCheck.error };
  }

  const links = await readJsonArray(LINKS_FILE);
  let finalSlug = String(customSlug || "").trim();

  if (finalSlug) {
    const check = validateSlug(finalSlug);
    if (!check.ok) {
      return { ok: false, status: 400, error: check.error };
    }
    finalSlug = check.slug;
    const exists = links.some((item) => item.slug.toLowerCase() === finalSlug.toLowerCase());
    if (exists) {
      return { ok: false, status: 409, error: `Slug "${finalSlug}" sudah digunakan.` };
    }
  } else {
    do {
      finalSlug = generateRandomSlug(6);
    } while (links.some((item) => item.slug.toLowerCase() === finalSlug.toLowerCase()));
  }

  const cleanPassword = String(password || "").trim();
  const now = new Date().toISOString();
  const parsedHost = new URL(normalizedUrl).hostname.replace(/^www\./, "");

  const record = {
    id: crypto.randomUUID(),
    slug: finalSlug,
    targetUrl: normalizedUrl,
    title: String(title || "").trim() || parsedHost,
    clicks: 0,
    isActive: true,
    expiresAt: expiryCheck.value,
    utm: normalizeUtm(utm),
    passwordHash: cleanPassword ? hashPassword(cleanPassword) : null,
    createdBy: createdBy
      ? {
          sub: String(createdBy.sub),
          name: createdBy.name || "",
          email: createdBy.email || "",
          accountType: createdBy.accountType || "MEMBER",
        }
      : null,
    createdAt: now,
    updatedAt: now,
  };

  links.unshift(record);
  await writeJsonArray(LINKS_FILE, links);

  await appendLog({
    action: "CREATE_LINK",
    user: createdBy,
    link: record,
    details: [
      record.expiresAt ? "time-based" : null,
      record.utm ? "utm" : null,
      record.passwordHash ? "protected" : null,
    ]
      .filter(Boolean)
      .join(", "),
  });

  return { ok: true, link: sanitizeLink(record) };
}

export async function updateLink(id, updates, actor) {
  const links = await readJsonArray(LINKS_FILE);
  const idx = links.findIndex((item) => item.id === id);
  if (idx === -1) {
    return { ok: false, status: 404, error: "Shortlink tidak ditemukan." };
  }

  const current = links[idx];
  let nextSlug = current.slug;
  if (typeof updates.slug === "string" && updates.slug.trim() !== current.slug) {
    const check = validateSlug(updates.slug);
    if (!check.ok) {
      return { ok: false, status: 400, error: check.error };
    }
    const conflict = links.some(
      (item) => item.id !== id && item.slug.toLowerCase() === check.slug.toLowerCase()
    );
    if (conflict) {
      return { ok: false, status: 409, error: `Slug "${check.slug}" sudah digunakan.` };
    }
    nextSlug = check.slug;
  }

  let nextUrl = current.targetUrl;
  if (typeof updates.targetUrl === "string") {
    const normalized = normalizeUrl(updates.targetUrl);
    if (!normalized) {
      return { ok: false, status: 400, error: "URL tujuan tidak valid." };
    }
    nextUrl = normalized;
  }

  let nextExpiresAt = current.expiresAt || null;
  if (updates.expiresAt !== undefined) {
    const expiryCheck = parseExpiresAt(updates.expiresAt);
    if (!expiryCheck.ok) {
      return { ok: false, status: 400, error: expiryCheck.error };
    }
    nextExpiresAt = expiryCheck.value;
  }

  const nextUtm = updates.utm !== undefined ? normalizeUtm(updates.utm) : current.utm || null;

  let nextPasswordHash = current.passwordHash || null;
  if (updates.clearPassword) {
    nextPasswordHash = null;
  } else if (typeof updates.password === "string" && updates.password.trim()) {
    nextPasswordHash = hashPassword(updates.password.trim());
  }

  const nextTitle =
    typeof updates.title === "string"
      ? updates.title.trim() || new URL(nextUrl).hostname.replace(/^www\./, "")
      : current.title;

  const nextActive =
    typeof updates.isActive === "boolean" ? updates.isActive : current.isActive;

  const updated = {
    ...current,
    slug: nextSlug,
    targetUrl: nextUrl,
    title: nextTitle,
    isActive: nextActive,
    expiresAt: nextExpiresAt,
    utm: nextUtm,
    passwordHash: nextPasswordHash,
    updatedAt: new Date().toISOString(),
  };

  links[idx] = updated;
  await writeJsonArray(LINKS_FILE, links);

  const isToggleOnly =
    typeof updates.isActive === "boolean" &&
    updates.slug === undefined &&
    updates.targetUrl === undefined &&
    updates.title === undefined;

  await appendLog({
    action: isToggleOnly ? "TOGGLE_LINK" : "UPDATE_LINK",
    user: actor,
    link: updated,
    details: isToggleOnly ? (updated.isActive ? "diaktifkan" : "dinonaktifkan") : "diperbarui",
  });

  return { ok: true, link: sanitizeLink(updated) };
}

export async function deleteLink(id, actor) {
  const links = await readJsonArray(LINKS_FILE);
  const target = links.find((item) => item.id === id);
  if (!target) {
    return { ok: false, status: 404, error: "Shortlink tidak ditemukan." };
  }
  const nextLinks = links.filter((item) => item.id !== id);
  await writeJsonArray(LINKS_FILE, nextLinks);

  await appendLog({
    action: "DELETE_LINK",
    user: actor,
    link: target,
    details: "dihapus",
  });

  return { ok: true };
}

function parseUserAgent(uaRaw) {
  const ua = String(uaRaw || "");
  if (!ua) {
    return { device: "Lainnya", browser: "Lainnya", os: "Lainnya" };
  }

  let device = "Desktop";
  if (/bot|crawl|spider|slurp|facebookexternalhit|whatsapp/i.test(ua)) {
    device = "Bot/Preview";
  } else if (/ipad|tablet|playbook|silk/i.test(ua) || (/android/i.test(ua) && !/mobile/i.test(ua))) {
    device = "Tablet";
  } else if (/mobile|iphone|ipod|android.*mobile|iemobile|opera mini/i.test(ua)) {
    device = "Mobile";
  }

  let browser = "Lainnya";
  if (/edg\//i.test(ua)) browser = "Edge";
  else if (/opr\/|opera/i.test(ua)) browser = "Opera";
  else if (/chrome|crios/i.test(ua) && !/edg\//i.test(ua)) browser = "Chrome";
  else if (/firefox|fxios/i.test(ua)) browser = "Firefox";
  else if (/safari/i.test(ua) && !/chrome|crios/i.test(ua)) browser = "Safari";

  let os = "Lainnya";
  if (/iphone|ipad|ipod/i.test(ua)) os = "iOS";
  else if (/android/i.test(ua)) os = "Android";
  else if (/windows/i.test(ua)) os = "Windows";
  else if (/mac os x|macintosh/i.test(ua)) os = "macOS";
  else if (/linux/i.test(ua)) os = "Linux";

  return { device, browser, os };
}

function parseReferrer(refererRaw) {
  const raw = String(refererRaw || "").trim();
  if (!raw) return "Direct";
  try {
    return new URL(raw).hostname.replace(/^www\./, "") || "Direct";
  } catch {
    return "Direct";
  }
}

export async function recordClick(slug, request) {
  const target = String(slug || "").trim().toLowerCase();
  if (!target) return null;
  const links = await readJsonArray(LINKS_FILE);
  const idx = links.findIndex((item) => item.slug.toLowerCase() === target);
  if (idx === -1) return null;

  const nowIso = new Date().toISOString();
  const dayKey = nowIso.slice(0, 10);
  const { device, browser, os } = parseUserAgent(request?.headers?.get("user-agent"));
  const referrer = parseReferrer(request?.headers?.get("referer"));

  const prevAnalytics = links[idx].analytics || {};
  const daily = { ...(prevAnalytics.daily || {}) };
  const devices = { ...(prevAnalytics.devices || {}) };
  const browsers = { ...(prevAnalytics.browsers || {}) };
  const osMap = { ...(prevAnalytics.os || {}) };
  const referrers = { ...(prevAnalytics.referrers || {}) };

  daily[dayKey] = (daily[dayKey] || 0) + 1;
  devices[device] = (devices[device] || 0) + 1;
  browsers[browser] = (browsers[browser] || 0) + 1;
  osMap[os] = (osMap[os] || 0) + 1;
  referrers[referrer] = (referrers[referrer] || 0) + 1;

  const recentClicks = [
    { at: nowIso, device, browser, os, referrer },
    ...(Array.isArray(prevAnalytics.recentClicks) ? prevAnalytics.recentClicks : []),
  ].slice(0, 20);

  links[idx] = {
    ...links[idx],
    clicks: (links[idx].clicks || 0) + 1,
    lastClickedAt: nowIso,
    analytics: {
      daily,
      devices,
      browsers,
      os: osMap,
      referrers,
      recentClicks,
    },
  };
  await writeJsonArray(LINKS_FILE, links);
  return sanitizeLink(links[idx]);
}
