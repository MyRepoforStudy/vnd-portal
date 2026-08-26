import { getToken } from "next-auth/jwt";
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const PUBLIC_API_PATHS = ["/api/auth", "/api/health"];
const NONE_ALLOWED_PATHS = ["/access-pending", "/api/access-requests"];
const HR_ONLY_PAGE_PATTERNS = [
  /^\/documents\/new$/,
  /^\/documents\/[^/]+\/edit$/,
  /^\/documents\/[^/]+\/versions\/new$/,
  /^\/categories\/new$/,
];
const HR_ONLY_API_PREFIXES = ["/api/documents", "/api/categories"];
const MUTATING_METHODS = new Set(["POST", "PATCH", "PUT", "DELETE"]);

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (PUBLIC_API_PATHS.some((p) => pathname.startsWith(p))) {
    return NextResponse.next();
  }

  const token = await getToken({ req: request, secret: process.env.NEXTAUTH_SECRET });
  const isApiRoute = pathname.startsWith("/api");

  if (!token) {
    if (isApiRoute) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("callbackUrl", pathname);
    return NextResponse.redirect(loginUrl);
  }

  const role = token.role;

  // NONE-role users (the default for every freshly-provisioned LDAP account)
  // can only ever reach /access-pending - everything else bounces back
  // there, with zero document/category data exposed in the redirect. This
  // is a UX/best-effort gate: the role here is the JWT's snapshot from
  // sign-in, not a live DB read (Prisma can't run on the Edge runtime
  // middleware uses). The authoritative, always-fresh check happens
  // server-side via requireRole()/getServerSession() in every page and API
  // route - see lib/rbac.ts.
  if (role === "NONE" && !NONE_ALLOWED_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    if (isApiRoute) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    return NextResponse.redirect(new URL("/access-pending", request.url));
  }
  if (role !== "NONE" && pathname.startsWith("/access-pending")) {
    return NextResponse.redirect(new URL("/", request.url));
  }

  const isAdminArea = pathname.startsWith("/admin") || pathname.startsWith("/api/admin");
  if (isAdminArea && role !== "ADMIN") {
    if (isApiRoute) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    return NextResponse.redirect(new URL("/", request.url));
  }

  const isHrOnlyPage = HR_ONLY_PAGE_PATTERNS.some((re) => re.test(pathname));
  const isHrOnlyMutation =
    isApiRoute &&
    MUTATING_METHODS.has(request.method) &&
    HR_ONLY_API_PREFIXES.some((p) => pathname.startsWith(p));
  if ((isHrOnlyPage || isHrOnlyMutation) && role !== "HR" && role !== "ADMIN") {
    if (isApiRoute) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    return NextResponse.redirect(new URL("/", request.url));
  }

  return NextResponse.next();
}

export const config = {
  // Explicit allowlist of routes that actually need auth, instead of trying
  // to exclude every static-asset pattern from a catch-all matcher - the
  // same approach corporate-portal uses. Anything not listed here (favicon,
  // logo.svg, _next/*, etc.) is never seen by this middleware.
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
