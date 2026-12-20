import { NextResponse, type NextRequest } from "next/server";

/**
 * Edge middleware guards every non-public route. It checks only for the
 * presence of the gate cookie; the final cryptographic verification happens
 * inside server routes/pages via `getGateSession()`, which refuses to trust
 * a forged value.
 *
 * Returning an explicit no-store Cache-Control header on redirects ensures
 * private responses can't be reused by shared caches.
 */

const PUBLIC_PATHS = new Set<string>([
  "/",
  "/api/gate",
  "/api/gate/logout",
  "/api/sync/scheduled",
  "/favicon.ico",
  "/robots.txt",
  "/icon",
  "/apple-icon",
  "/apple-touch-icon.png",
  "/apple-touch-icon-precomposed.png"
]);

const PUBLIC_PREFIXES = ["/brand/", "/_next/", "/assets/"];

function isPublic(pathname: string): boolean {
  if (PUBLIC_PATHS.has(pathname)) return true;
  return PUBLIC_PREFIXES.some(p => pathname.startsWith(p));
}

export function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;

  if (isPublic(pathname)) {
    return NextResponse.next();
  }

  const gateCookie = req.cookies.get("mymun_gate");
  if (!gateCookie) {
    const url = req.nextUrl.clone();
    url.pathname = "/";
    url.search = `?from=${encodeURIComponent(pathname + search)}`;
    const res = NextResponse.redirect(url);
    res.headers.set("Cache-Control", "no-store, must-revalidate");
    return res;
  }

  const res = NextResponse.next();
  res.headers.set("Cache-Control", "no-store, must-revalidate");
  return res;
}

export const config = {
  matcher: [
    // Guard everything except Next internals and brand assets.
    "/((?!_next/static|_next/image|brand/).*)"
  ]
};
