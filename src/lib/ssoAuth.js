import crypto from "crypto";
import { cookies } from "next/headers";

export const SESSION_COOKIE = "sre_link_session";
export const OAUTH_STATE_COOKIE = "sre_link_oauth_state";
export const OAUTH_VERIFIER_COOKIE = "sre_link_oauth_verifier";
export const OAUTH_NEXT_COOKIE = "sre_link_oauth_next";

const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

function getSessionSecret() {
  const secret =
    process.env.APP_SESSION_SECRET ||
    (process.env.NODE_ENV !== "production" ? "dev-only-sre-link-session-secret" : "");
  if (!secret) {
    throw new Error("APP_SESSION_SECRET is required in production.");
  }
  return secret;
}

export function getIssuerUrl() {
  return (process.env.SSO_ISSUER_URL || "https://sso.sreupnjatim.com").replace(/\/$/, "");
}

export function getAppBaseUrl(req) {
  if (process.env.NEXT_PUBLIC_APP_URL) {
    return process.env.NEXT_PUBLIC_APP_URL.replace(/\/$/, "");
  }
  if (req) {
    const proto = req.headers.get("x-forwarded-proto") || new URL(req.url).protocol.replace(":", "");
    const host = req.headers.get("x-forwarded-host") || req.headers.get("host") || new URL(req.url).host;
    return `${proto}://${host}`;
  }
  return "http://localhost:3000";
}

export function generateRandomBase64Url(bytes = 32) {
  return crypto.randomBytes(bytes).toString("base64url");
}

export function generatePkcePair() {
  const codeVerifier = generateRandomBase64Url(32);
  const codeChallenge = crypto.createHash("sha256").update(codeVerifier).digest("base64url");
  return { codeVerifier, codeChallenge };
}

export function timingSafeEqualStr(a, b) {
  if (!a || !b) return false;
  const bufA = Buffer.from(String(a));
  const bufB = Buffer.from(String(b));
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function signSession(user) {
  const secret = getSessionSecret();
  const payload = {
    sub: String(user.sub),
    email: String(user.email || ""),
    name: String(user.name || user.email || "Pengguna"),
    npm: user.npm ? String(user.npm) : null,
    accountType: String(user.accountType || "MEMBER").toUpperCase(),
    exp: Date.now() + SESSION_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto.createHmac("sha256", secret).update(encoded).digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifySession(token) {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;

  const [encoded, sig] = parts;
  try {
    const secret = getSessionSecret();
    const expectedSig = crypto.createHmac("sha256", secret).update(encoded).digest("base64url");
    if (!timingSafeEqualStr(sig, expectedSig)) return null;

    const payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
    if (!payload?.sub || !payload?.exp || payload.exp <= Date.now()) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

export async function getSession() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  return verifySession(token);
}
