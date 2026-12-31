import { NextResponse } from "next/server";
import {
  OAUTH_NEXT_COOKIE,
  OAUTH_STATE_COOKIE,
  OAUTH_VERIFIER_COOKIE,
  generatePkcePair,
  generateRandomBase64Url,
  getAppBaseUrl,
  getIssuerUrl,
} from "@/lib/ssoAuth";

export async function GET(req) {
  const clientId = process.env.SSO_CLIENT_ID;
  if (!clientId) {
    return NextResponse.json(
      { error: "SSO_CLIENT_ID belum dikonfigurasi." },
      { status: 500 }
    );
  }

  const url = new URL(req.url);
  const nextParam = url.searchParams.get("next") || "/";
  const safeNext =
    nextParam.startsWith("/") && !nextParam.startsWith("//") ? nextParam : "/";

  const baseUrl = getAppBaseUrl(req);
  const redirectUri = `${baseUrl}/api/auth/callback/sre-sso`;

  const state = generateRandomBase64Url(24);
  const { codeVerifier, codeChallenge } = generatePkcePair();

  const authorizeUrl = new URL(`${getIssuerUrl()}/oauth/authorize`);
  authorizeUrl.searchParams.set("client_id", clientId);
  authorizeUrl.searchParams.set("redirect_uri", redirectUri);
  authorizeUrl.searchParams.set("response_type", "code");
  authorizeUrl.searchParams.set("scope", "openid email profile");
  authorizeUrl.searchParams.set("state", state);
  authorizeUrl.searchParams.set("code_challenge", codeChallenge);
  authorizeUrl.searchParams.set("code_challenge_method", "S256");

  const res = NextResponse.redirect(authorizeUrl);
  const cookieOpts = {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 10 * 60, // 10 minutes
  };

  res.cookies.set(OAUTH_STATE_COOKIE, state, cookieOpts);
  res.cookies.set(OAUTH_VERIFIER_COOKIE, codeVerifier, cookieOpts);
  res.cookies.set(OAUTH_NEXT_COOKIE, safeNext, cookieOpts);

  return res;
}
