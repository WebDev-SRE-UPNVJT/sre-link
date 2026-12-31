import fs from "fs/promises";
import os from "os";
import path from "path";
import crypto from "crypto";
import { ensureSchema, hasDatabase } from "@/lib/db";

const DATA_DIR = process.env.VERCEL
  ? path.join(os.tmpdir(), "sre-link-data")
  : path.join(process.cwd(), "data");
const LINKS_FILE = path.join(DATA_DIR, "links.json");
const LOGS_FILE = path.join(DATA_DIR, "logs.json");

const RESERVED_SLUGS = new Set(["login", "api", "r", "admin", "analitik", "dashboard", "_next"]);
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

function buildUtmFromColumns(row) {
  if (!row.utm_source && !row.utm_medium && !row.utm_campaign) return null;
  return {
    ...(row.utm_source ? { source: row.utm_source } : {}),
    ...(row.utm_medium ? { medium: row.utm_medium } : {}),
    ...(row.utm_campaign ? { campaign: row.utm_campaign } : {}),
  };
}

function mapPgLinkRow(row, analytics = {}) {
  if (!row) return null;
  return {
    id: row.id,
    slug: row.slug,
    targetUrl: row.target_url,
    title: row.title,
    clicks: row.clicks || 0,
    isActive: Boolean(row.is_active),
    expiresAt: row.expires_at ? new Date(row.expires_at).toISOString() : null,
    utm: buildUtmFromColumns(row),
    passwordHash: row.password_hash || null,
    createdBy: row.created_by_user_id
      ? {
          sub: row.created_by_user_id,
          name: row.creator_name || "",
          email: row.creator_email || "",
          accountType: row.creator_role || "MEMBER",
        }
      : null,
    analytics,
    lastClickedAt: row.last_clicked_at ? new Date(row.last_clicked_at).toISOString() : null,
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

function mapPgLogRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    action: row.action,
    userId: row.user_id,
    userName: row.user_name || "Pengguna",
    userEmail: row.user_email || "",
    userRole: row.user_role || "MEMBER",
    linkId: row.link_id,
    slug: row.slug_snapshot,
    targetUrl: row.target_url_snapshot,
    details: row.details,
    createdAt: new Date(row.created_at).toISOString(),
  };
}

async function upsertPgUser(pool, schema, user) {
  const userId = user?.sub ? String(user.sub) : "unknown";
  const name = String(user?.name || user?.email || "Pengguna");
  const email = String(user?.email || "");
  const role = String(user?.accountType || "MEMBER").toUpperCase();

  await pool.query(
    `INSERT INTO "${schema}"."users" (id, name, email, role, updated_at)
     VALUES ($1, $2, $3, $4, NOW())
     ON CONFLICT (id) DO UPDATE
     SET name = EXCLUDED.name, email = EXCLUDED.email, role = EXCLUDED.role, updated_at = NOW()`,
    [userId, name, email, role]
  );
  return userId;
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

export async function appendLog({ action, user, link, details, linkExists = true }) {
  const entry = {
    id: crypto.randomUUID(),
    action,
    userId: user?.sub ? String(user.sub) : "unknown",
    userName: user?.name || "Pengguna",
    userEmail: user?.email || "",
    userRole: user?.accountType || "MEMBER",
    linkId: linkExists && link?.id ? link.id : null,
    slug: link?.slug || null,
    targetUrl: link?.targetUrl || null,
    details: details || "",
    createdAt: new Date().toISOString(),
  };

  if (hasDatabase()) {
    const { pool, schema } = await ensureSchema();
    const userId = await upsertPgUser(pool, schema, user);
    await pool.query(
      `INSERT INTO "${schema}"."activity_logs"
        (id, action, user_id, link_id, slug_snapshot, target_url_snapshot, details, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        entry.id,
        entry.action,
        userId,
        entry.linkId,
        entry.slug,
        entry.targetUrl,
        entry.details,
        entry.createdAt,
      ]
    );
    return entry;
  }

  const logs = await readJsonArray(LOGS_FILE);
  logs.unshift(entry);
  if (logs.length > MAX_LOGS) {
    logs.length = MAX_LOGS;
  }
  await writeJsonArray(LOGS_FILE, logs);
  return entry;
}

export async function listLogs({ userId, action, query } = {}) {
  const q = String(query || "").trim().toLowerCase();
  const uid = String(userId || "").trim();
  const act = String(action || "").trim().toUpperCase();

  let logs;
  if (hasDatabase()) {
    const { pool, schema } = await ensureSchema();
    const res = await pool.query(
      `SELECT l.*, u.name AS user_name, u.email AS user_email, u.role AS user_role
       FROM "${schema}"."activity_logs" l
       JOIN "${schema}"."users" u ON u.id = l.user_id
       ORDER BY l.created_at DESC
       LIMIT $1`,
      [MAX_LOGS]
    );
    logs = res.rows.map(mapPgLogRow);
  } else {
    logs = await readJsonArray(LOGS_FILE);
  }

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

function aggregateClickEvents(events) {
  const byLink = new Map();
  for (const evt of events) {
    let bucket = byLink.get(evt.link_id);
    if (!bucket) {
      bucket = {
        daily: {},
        devices: {},
        browsers: {},
        os: {},
        referrers: {},
        recentClicks: [],
      };
      byLink.set(evt.link_id, bucket);
    }

    const atIso = new Date(evt.clicked_at).toISOString();
    const dayKey = atIso.slice(0, 10);
    bucket.daily[dayKey] = (bucket.daily[dayKey] || 0) + 1;
    bucket.devices[evt.device] = (bucket.devices[evt.device] || 0) + 1;
    bucket.browsers[evt.browser] = (bucket.browsers[evt.browser] || 0) + 1;
    bucket.os[evt.os] = (bucket.os[evt.os] || 0) + 1;
    bucket.referrers[evt.referrer] = (bucket.referrers[evt.referrer] || 0) + 1;

    if (bucket.recentClicks.length < 20) {
      bucket.recentClicks.push({
        at: atIso,
        device: evt.device,
        browser: evt.browser,
        os: evt.os,
        referrer: evt.referrer,
      });
    }
  }
  return byLink;
}

export async function listLinks() {
  if (hasDatabase()) {
    const { pool, schema } = await ensureSchema();
    const [linksRes, eventsRes] = await Promise.all([
      pool.query(
        `SELECT l.*, u.name AS creator_name, u.email AS creator_email, u.role AS creator_role
         FROM "${schema}"."links" l
         LEFT JOIN "${schema}"."users" u ON u.id = l.created_by_user_id
         ORDER BY l.created_at DESC`
      ),
      pool.query(
        `SELECT link_id, clicked_at, device, browser, os, referrer
         FROM "${schema}"."click_events"
         ORDER BY clicked_at DESC`
      ),
    ]);

    const analyticsByLink = aggregateClickEvents(eventsRes.rows);
    return linksRes.rows
      .map((row) => mapPgLinkRow(row, analyticsByLink.get(row.id) || {}))
      .map(sanitizeLink);
  }

  const links = await readJsonArray(LINKS_FILE);
  return links
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .map(sanitizeLink);
}

export async function getRawLinkBySlug(slug) {
  const target = String(slug || "").trim().toLowerCase();
  if (!target) return null;

  if (hasDatabase()) {
    const { pool, schema } = await ensureSchema();
    const res = await pool.query(
      `SELECT l.*, u.name AS creator_name, u.email AS creator_email, u.role AS creator_role
       FROM "${schema}"."links" l
       LEFT JOIN "${schema}"."users" u ON u.id = l.created_by_user_id
       WHERE LOWER(l.slug) = $1
       LIMIT 1`,
      [target]
    );
    return mapPgLinkRow(res.rows[0]);
  }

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

  const cleanPassword = String(password || "").trim();
  const now = new Date().toISOString();
  const parsedHost = new URL(normalizedUrl).hostname.replace(/^www\./, "");
  const utmNormalized = normalizeUtm(utm);
  const createdByObj = createdBy
    ? {
        sub: String(createdBy.sub),
        name: createdBy.name || "",
        email: createdBy.email || "",
        accountType: createdBy.accountType || "MEMBER",
      }
    : null;

  if (hasDatabase()) {
    const { pool, schema } = await ensureSchema();
    let finalSlug = String(customSlug || "").trim();

    if (finalSlug) {
      const check = validateSlug(finalSlug);
      if (!check.ok) {
        return { ok: false, status: 400, error: check.error };
      }
      finalSlug = check.slug;
      const existing = await pool.query(
        `SELECT 1 FROM "${schema}"."links" WHERE LOWER(slug) = LOWER($1) LIMIT 1`,
        [finalSlug]
      );
      if (existing.rowCount > 0) {
        return { ok: false, status: 409, error: `Slug "${finalSlug}" sudah digunakan.` };
      }
    } else {
      let exists = true;
      while (exists) {
        finalSlug = generateRandomSlug(6);
        const res = await pool.query(
          `SELECT 1 FROM "${schema}"."links" WHERE LOWER(slug) = LOWER($1) LIMIT 1`,
          [finalSlug]
        );
        exists = res.rowCount > 0;
      }
    }

    const userId = createdBy ? await upsertPgUser(pool, schema, createdBy) : null;

    const record = {
      id: crypto.randomUUID(),
      slug: finalSlug,
      targetUrl: normalizedUrl,
      title: String(title || "").trim() || parsedHost,
      clicks: 0,
      isActive: true,
      expiresAt: expiryCheck.value,
      utm: utmNormalized,
      passwordHash: cleanPassword ? hashPassword(cleanPassword) : null,
      createdBy: createdByObj,
      analytics: {},
      createdAt: now,
      updatedAt: now,
    };

    await pool.query(
      `INSERT INTO "${schema}"."links"
        (id, slug, target_url, title, is_active, expires_at, password_hash, utm_source, utm_medium, utm_campaign, created_by_user_id, clicks, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`,
      [
        record.id,
        record.slug,
        record.targetUrl,
        record.title,
        record.isActive,
        record.expiresAt,
        record.passwordHash,
        record.utm?.source || null,
        record.utm?.medium || null,
        record.utm?.campaign || null,
        userId,
        0,
        record.createdAt,
        record.updatedAt,
      ]
    );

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

  const record = {
    id: crypto.randomUUID(),
    slug: finalSlug,
    targetUrl: normalizedUrl,
    title: String(title || "").trim() || parsedHost,
    clicks: 0,
    isActive: true,
    expiresAt: expiryCheck.value,
    utm: utmNormalized,
    passwordHash: cleanPassword ? hashPassword(cleanPassword) : null,
    createdBy: createdByObj,
    analytics: {},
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
  let current;
  let pgCtx = null;

  if (hasDatabase()) {
    pgCtx = await ensureSchema();
    const res = await pgCtx.pool.query(
      `SELECT l.*, u.name AS creator_name, u.email AS creator_email, u.role AS creator_role
       FROM "${pgCtx.schema}"."links" l
       LEFT JOIN "${pgCtx.schema}"."users" u ON u.id = l.created_by_user_id
       WHERE l.id = $1
       LIMIT 1`,
      [id]
    );
    current = mapPgLinkRow(res.rows[0]);
    if (!current) {
      return { ok: false, status: 404, error: "Shortlink tidak ditemukan." };
    }
  } else {
    const links = await readJsonArray(LINKS_FILE);
    current = links.find((item) => item.id === id);
    if (!current) {
      return { ok: false, status: 404, error: "Shortlink tidak ditemukan." };
    }
  }

  let nextSlug = current.slug;
  if (typeof updates.slug === "string" && updates.slug.trim() !== current.slug) {
    const check = validateSlug(updates.slug);
    if (!check.ok) {
      return { ok: false, status: 400, error: check.error };
    }
    if (pgCtx) {
      const conflict = await pgCtx.pool.query(
        `SELECT 1 FROM "${pgCtx.schema}"."links" WHERE id <> $1 AND LOWER(slug) = LOWER($2) LIMIT 1`,
        [id, check.slug]
      );
      if (conflict.rowCount > 0) {
        return { ok: false, status: 409, error: `Slug "${check.slug}" sudah digunakan.` };
      }
    } else {
      const links = await readJsonArray(LINKS_FILE);
      const conflict = links.some(
        (item) => item.id !== id && item.slug.toLowerCase() === check.slug.toLowerCase()
      );
      if (conflict) {
        return { ok: false, status: 409, error: `Slug "${check.slug}" sudah digunakan.` };
      }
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

  if (pgCtx) {
    await pgCtx.pool.query(
      `UPDATE "${pgCtx.schema}"."links"
       SET slug = $2, target_url = $3, title = $4, is_active = $5,
           expires_at = $6, password_hash = $7,
           utm_source = $8, utm_medium = $9, utm_campaign = $10, updated_at = $11
       WHERE id = $1`,
      [
        id,
        updated.slug,
        updated.targetUrl,
        updated.title,
        updated.isActive,
        updated.expiresAt,
        updated.passwordHash,
        updated.utm?.source || null,
        updated.utm?.medium || null,
        updated.utm?.campaign || null,
        updated.updatedAt,
      ]
    );
  } else {
    const links = await readJsonArray(LINKS_FILE);
    const idx = links.findIndex((item) => item.id === id);
    if (idx !== -1) {
      links[idx] = updated;
      await writeJsonArray(LINKS_FILE, links);
    }
  }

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
  let target;
  if (hasDatabase()) {
    const { pool, schema } = await ensureSchema();
    const res = await pool.query(
      `DELETE FROM "${schema}"."links" WHERE id = $1 RETURNING *`,
      [id]
    );
    target = mapPgLinkRow(res.rows[0]);
    if (!target) {
      return { ok: false, status: 404, error: "Shortlink tidak ditemukan." };
    }
  } else {
    const links = await readJsonArray(LINKS_FILE);
    target = links.find((item) => item.id === id);
    if (!target) {
      return { ok: false, status: 404, error: "Shortlink tidak ditemukan." };
    }
    const nextLinks = links.filter((item) => item.id !== id);
    await writeJsonArray(LINKS_FILE, nextLinks);
  }

  await appendLog({
    action: "DELETE_LINK",
    user: actor,
    link: target,
    linkExists: false,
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

  const nowIso = new Date().toISOString();
  const dayKey = nowIso.slice(0, 10);
  const { device, browser, os } = parseUserAgent(request?.headers?.get("user-agent"));
  const referrer = parseReferrer(request?.headers?.get("referer"));

  if (hasDatabase()) {
    const { pool, schema } = await ensureSchema();
    const updatedRes = await pool.query(
      `UPDATE "${schema}"."links"
       SET clicks = clicks + 1, last_clicked_at = $2
       WHERE LOWER(slug) = $1
       RETURNING *`,
      [target, nowIso]
    );
    const link = mapPgLinkRow(updatedRes.rows[0]);
    if (!link) return null;

    await pool.query(
      `INSERT INTO "${schema}"."click_events" (id, link_id, clicked_at, device, browser, os, referrer)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [crypto.randomUUID(), link.id, nowIso, device, browser, os, referrer]
    );
    return sanitizeLink(link);
  }

  const links = await readJsonArray(LINKS_FILE);
  const idx = links.findIndex((item) => item.slug.toLowerCase() === target);
  if (idx === -1) return null;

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
