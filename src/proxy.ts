import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { ADMIN_HINT_COOKIE } from "@/features/admin/lib/adminSession";
import { env } from "@/lib/env";

// Runs on (almost) every request to do two unrelated jobs:
//  1. Redirect signed-out users away from protected routes to sign-in (and anyone without an admin session away
//     from the admin side, to its own sign-in page).
//  2. Set a Content-Security-Policy header with a fresh nonce on every response —
//     required so Next's own inline scripts are allowed to run, since we don't
//     allow 'unsafe-inline' in our script-src.

// Add a route prefix here as each signed-in area is built (e.g. "/dashboard").
const PROTECTED_PREFIXES: string[] = [];
const SIGN_IN_PATH = "/sign-in";

// The admin side (src/app/(admin)). Its hint cookie only says an admin session exists in this browser; the API
// checks the admin's token on every call, so this redirect is a courtesy, not the protection.
const ADMIN_PREFIX = "/admin";
const ADMIN_SIGN_IN_PATH = "/admin/sign-in";

function isAdminPage(pathname: string) {
  return (pathname === ADMIN_PREFIX || pathname.startsWith(`${ADMIN_PREFIX}/`)) && pathname !== ADMIN_SIGN_IN_PATH;
}

// Only set once the real backend is in use; until then the app talks to its in-browser mock only.
const API_ORIGIN = env.NEXT_PUBLIC_API_BASE_URL ? new URL(env.NEXT_PUBLIC_API_BASE_URL).origin : "";

function buildContentSecurityPolicy(nonce: string) {
  // The dev server's Fast Refresh relies on eval() for accurate stack traces —
  // only allow it outside production, where it stays disabled.
  const scriptSrc = [
    "'self'",
    `'nonce-${nonce}'`,
    "'strict-dynamic'",
    process.env.NODE_ENV !== "production" && "'unsafe-eval'",
  ]
    .filter(Boolean)
    .join(" ");

  return [
    "default-src 'self'",
    `script-src ${scriptSrc}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: https:",
    // Sermon audio plays from wherever the API's audioUrl points (Amazon S3 today), so any https host. blob: is
    // the admin's local files: reading a recording's length, and previewing one before it's saved.
    "media-src 'self' https: blob:",
    "font-src 'self'",
    `connect-src 'self'${API_ORIGIN ? ` ${API_ORIGIN}` : ""}`,
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join("; ");
}

export function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const contentSecurityPolicy = buildContentSecurityPolicy(nonce);

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", contentSecurityPolicy);

  const { pathname } = request.nextUrl;
  const isProtectedRoute = PROTECTED_PREFIXES.some((prefix) => pathname.startsWith(prefix));

  if (isProtectedRoute && !request.cookies.has(env.NEXT_PUBLIC_SESSION_COOKIE_NAME)) {
    const signInUrl = new URL(SIGN_IN_PATH, request.url);
    signInUrl.searchParams.set("redirectTo", pathname);
    return NextResponse.redirect(signInUrl);
  }

  if (isAdminPage(pathname) && !request.cookies.has(ADMIN_HINT_COOKIE)) {
    const signInUrl = new URL(ADMIN_SIGN_IN_PATH, request.url);
    signInUrl.searchParams.set("redirectTo", `${pathname}${request.nextUrl.search}`);
    return NextResponse.redirect(signInUrl);
  }

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", contentSecurityPolicy);
  return response;
}

export const config = {
  // Matches every route except static assets, so the CSP nonce is set on every
  // page — not just the protected ones checked above. The Bible's text files
  // (public/bible-data) are static data too: no page, so nothing to protect.
  matcher: ["/((?!_next/static|_next/image|favicon\\.ico|bible-data/).*)"],
};
