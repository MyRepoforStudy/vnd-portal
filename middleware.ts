import { getToken } from "next-auth/jwt";
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { isSessionExpired } from "@/lib/session-policy";

const PUBLIC_API_PATHS = ["/api/auth", "/api/health"];

/**
 * Authentication-only gate. Deliberately does NOT branch on role: `getToken()`
 * reads the JWT as issued at sign-in, and this app's `session` callback
 * (lib/auth.ts) re-reads the role from the DB on every request specifically
 * so a role change/revocation by an Admin takes effect immediately - but
 * that fresher role never gets written back into the request's JWT/cookie
 * mid-session (App Router Server Components can't rotate cookies on read).
 * A role check here would therefore see a stale role that can *disagree*
 * with the DB-fresh check every page/API route already does via
 * requireRole()/getServerSession() (lib/rbac.ts) - which is exactly how an
 * earlier version of this file produced a redirect loop: middleware saw a
 * stale NONE and bounced to /access-pending, whose layout saw the fresh,
 * already-promoted role and bounced back to "/", forever. Role authority
 * lives *only* in the DB-fresh checks now; this file only ever answers
 * "is there a valid session at all".
 *
 * "Valid" includes the absolute lifetime cap (lib/session-policy.ts). That
 * check is safe here, unlike role: loginAt is fixed when the token is
 * issued, so middleware and lib/auth.ts always agree on it. It must live
 * here too - otherwise a cookie that's still unexpired but past the cap gets
 * through middleware while getServerSession() returns null, and pages
 * (which render in parallel with the layout's redirect) crash on it.
 */
export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (PUBLIC_API_PATHS.some((p) => pathname.startsWith(p))) {
    return NextResponse.next();
  }

  const token = await getToken({ req: request, secret: process.env.NEXTAUTH_SECRET });

  if (!token || isSessionExpired(token.loginAt)) {
    if (pathname.startsWith("/api")) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("callbackUrl", pathname);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  // Explicit allowlist of routes that actually need auth, instead of trying
  // to exclude every static-asset pattern from a catch-all matcher. Anything
  // not listed here (favicon, logo.svg, _next/*, etc.) is never seen by this
  // middleware and Next.js serves it normally.
  matcher: [
    "/",
    "/documents/:path*",
    "/categories/:path*",
    "/search/:path*",
    "/favorites/:path*",
    "/access-pending/:path*",
    "/admin/:path*",
    "/api/:path*",
  ],
};
