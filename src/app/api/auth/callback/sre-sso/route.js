import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import {
  OAUTH_NEXT_COOKIE,
  OAUTH_STATE_COOKIE,
  OAUTH_VERIFIER_COOKIE,
  SESSION_COOKIE,
  getAppBaseUrl,
  getIssuerUrl,
  signSession,
  timingSafeEqualStr,
} from "@/lib/ssoAuth";

function redirectWithError(baseUrl, errorCode) {
  const loginUrl = new URL(`${baseUrl}/login`);
  loginUrl.searchParams.set("error", errorCode);
  return NextResponse.redirect(loginUrl);
}

export async function GET(req) {
  const baseUrl = getAppBaseUrl(req);
  const url = new URL(req.url);

  const errorParam = url.searchParams.get("error");
  if (errorParam) {
    return redirectWithError(baseUrl, errorParam);
  }

  const code = url.searchParams.get("code") || "";
  const state = url.searchParams.get("state") || "";

  const cookieStore = await cookies();
  const savedState = cookieStore.get(OAUTH_STATE_COOKIE)?.value || "";
  const codeVerifier = cookieStore.get(OAUTH_VERIFIER_COOKIE)?.value || "";
  const nextPath = cookieStore.get(OAUTH_NEXT_COOKIE)?.value || "/";

  if (!code || !state || !savedState || !timingSafeEqualStr(state, savedState)) {
    return redirectWithError(baseUrl, "invalid_state");
  }

  const issuer = getIssuerUrl();
  const redirectUri = `${baseUrl}/api/auth/callback/sre-sso`;
  const clientId = process.env.SSO_CLIENT_ID || "";
  const clientSecret = process.env.SSO_CLIENT_SECRET || "";

  if (!clientId || !clientSecret) {
    return redirectWithError(baseUrl, "sso_not_configured");
  }

  try {
    const tokenRes = await fetch(`${issuer}/api/oauth/token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        redirect_uri: redirectUri,
        client_id: clientId,
        client_secret: clientSecret,
        code_verifier: codeVerifier,
      }),
      cache: "no-store",
    });

    if (!tokenRes.ok) {
      return redirectWithError(baseUrl, "token_exchange_failed");
    }

    const tokenData = await tokenRes.json();
    const accessToken = tokenData.access_token;
    if (!accessToken) {
      return redirectWithError(baseUrl, "missing_access_token");
    }

    const userRes = await fetch(`${issuer}/api/oauth/userinfo`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: "no-store",
    });

    if (!userRes.ok) {
      return redirectWithError(baseUrl, "userinfo_failed");
    }

    const ssoUser = await userRes.json();
    if (!ssoUser?.sub || !ssoUser?.email) {
      return redirectWithError(baseUrl, "missing_identity");
    }

    // Optional role restriction via ALLOWED_ROLES env (e.g. "ADMIN,OFFICER")
    const allowedEnv = process.env.ALLOWED_ROLES;
    if (allowedEnv) {
      const allowed = allowedEnv
        .split(",")
        .map((r) => r.trim().toUpperCase())
        .filter(Boolean);
      const userRole = String(ssoUser.accountType || "MEMBER").toUpperCase();
      if (allowed.length > 0 && !allowed.includes(userRole)) {
        return redirectWithError(baseUrl, "access_denied");
      }
    }

    const sessionToken = signSession(ssoUser);
    const safeNext =
      nextPath.startsWith("/") && !nextPath.startsWith("//") && !nextPath.startsWith("/login")
        ? nextPath
        : "/";

    const res = NextResponse.redirect(`${baseUrl}${safeNext}`);
    res.cookies.set(SESSION_COOKIE, sessionToken, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 7 * 24 * 60 * 60,
    });

    res.cookies.delete(OAUTH_STATE_COOKIE);
    res.cookies.delete(OAUTH_VERIFIER_COOKIE);
    res.cookies.delete(OAUTH_NEXT_COOKIE);

    return res;
  } catch (err) {
    console.error("[sre-link][oauth callback]", err);
    return redirectWithError(baseUrl, "server_error");
  }
}
