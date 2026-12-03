import { NextResponse, type NextRequest } from "next/server";
import { getIronSession, nextProxyCookies } from "iron-session";

import {
  getSessionOptions,
  isAuthSecretConfigured,
  type IAdminCookiePayload,
} from "@/lib/auth/session-config";

function applyPrivateSecurityHeaders(response: NextResponse): NextResponse {
  response.headers.set(
    "Content-Security-Policy",
    "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://res.cloudinary.com https://i.ibb.co.com; font-src 'self' data:; connect-src 'self'; frame-src 'self' https://www.youtube-nocookie.com https://res.cloudinary.com; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'",
  );
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  response.headers.set("X-Robots-Tag", "noindex, nofollow");
  response.headers.set("Cache-Control", "no-store, no-cache, must-revalidate, private");
  return response;
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const response = NextResponse.next();

  const isDashboardRoute = pathname === "/dashboard" || pathname.startsWith("/dashboard/");
  const isAdminApiRoute = pathname === "/api/admin" || pathname.startsWith("/api/admin/");

  if (!isDashboardRoute && !isAdminApiRoute) {
    return applyPrivateSecurityHeaders(response);
  }

  // Early routing optimization only; full DB session + role checks remain in server routes/layouts.
  if (!isAuthSecretConfigured()) {
    if (isAdminApiRoute) {
      return applyPrivateSecurityHeaders(
        NextResponse.json(
          { code: "AUTH_UNAVAILABLE", message: "Authentication is not configured." },
          { status: 503 },
        ),
      );
    }
    const loginUrl = new URL("/login", request.url);
    return applyPrivateSecurityHeaders(NextResponse.redirect(loginUrl));
  }

  const session = await getIronSession<IAdminCookiePayload>(
    nextProxyCookies(request, response),
    getSessionOptions(),
  );

  if (!session.sessionId || typeof session.adminUserId !== "number") {
    if (isAdminApiRoute) {
      return applyPrivateSecurityHeaders(
        NextResponse.json(
          { code: "UNAUTHORIZED", message: "Authentication required." },
          { status: 401 },
        ),
      );
    }
    const loginUrl = new URL("/login", request.url);
    return applyPrivateSecurityHeaders(NextResponse.redirect(loginUrl));
  }

  return applyPrivateSecurityHeaders(response);
}

export const config = {
  matcher: ["/dashboard/:path*", "/login", "/api/auth/:path*", "/api/admin/:path*"],
};
