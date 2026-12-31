import fs from "fs/promises";
import os from "os";
import path from "path";
import crypto from "crypto";

const DATA_DIR = process.env.VERCEL
  ? path.join(os.tmpdir(), "sre-link-data")
  : path.join(process.cwd(), "data");
const DATA_FILE = path.join(DATA_DIR, "links.json");

const RESERVED_SLUGS = new Set(["login", "api", "r", "admin", "dashboard", "_next"]);
const SLUG_REGEX = /^[a-zA-Z0-9_-]{2,64}$/;

async function ensureDataFile() {
  await fs.mkdir(DATA_DIR, { recursive: true });
  try {
    await fs.access(DATA_FILE);
  } catch {
    await fs.writeFile(DATA_FILE, JSON.stringify([], null, 2), "utf8");
  }
}

async function readAllLinks() {
  await ensureDataFile();
  const raw = await fs.readFile(DATA_FILE, "utf8");
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function writeAllLinks(links) {
  await ensureDataFile();
  await fs.writeFile(DATA_FILE, JSON.stringify(links, null, 2), "utf8");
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

export async function listLinks() {
  const links = await readAllLinks();
  return links.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

export async function getLinkBySlug(slug) {
  const target = String(slug || "").trim().toLowerCase();
  if (!target) return null;
  const links = await readAllLinks();
  return links.find((item) => item.slug.toLowerCase() === target) || null;
}

export async function createLink({ targetUrl, customSlug, title, createdBy }) {
  const normalizedUrl = normalizeUrl(targetUrl);
  if (!normalizedUrl) {
    return { ok: false, status: 400, error: "URL tujuan tidak valid." };
  }

  const links = await readAllLinks();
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

  const now = new Date().toISOString();
  const parsedHost = new URL(normalizedUrl).hostname.replace(/^www\./, "");
  const record = {
    id: crypto.randomUUID(),
    slug: finalSlug,
    targetUrl: normalizedUrl,
    title: String(title || "").trim() || parsedHost,
    clicks: 0,
    isActive: true,
    createdBy: createdBy || null,
    createdAt: now,
    updatedAt: now,
  };

  links.unshift(record);
  await writeAllLinks(links);
  return { ok: true, link: record };
}

export async function updateLink(id, updates) {
  const links = await readAllLinks();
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
    updatedAt: new Date().toISOString(),
  };

  links[idx] = updated;
  await writeAllLinks(links);
  return { ok: true, link: updated };
}

export async function deleteLink(id) {
  const links = await readAllLinks();
  const nextLinks = links.filter((item) => item.id !== id);
  if (nextLinks.length === links.length) {
    return { ok: false, status: 404, error: "Shortlink tidak ditemukan." };
  }
  await writeAllLinks(nextLinks);
  return { ok: true };
}

export async function recordClick(slug) {
  const target = String(slug || "").trim().toLowerCase();
  if (!target) return null;
  const links = await readAllLinks();
  const idx = links.findIndex((item) => item.slug.toLowerCase() === target);
  if (idx === -1) return null;

  links[idx] = {
    ...links[idx],
    clicks: (links[idx].clicks || 0) + 1,
    lastClickedAt: new Date().toISOString(),
  };
  await writeAllLinks(links);
  return links[idx];
}
