import { NextResponse, type NextRequest } from "next/server";

/**
 * Scoped to the public marketing site only.
 *
 * Its one job is to pass the pathname to the root layout, which owns the only
 * <html> tag but receives no route params and so cannot otherwise know which
 * locale to put in `lang`.
 *
 * Note: this file used to live at the package root (apps/web/middleware.ts),
 * where Next never picked it up because this project keeps its code in src/.
 * The ERP's auth therefore runs page-side via requireUser(), and that is left
 * untouched here — the matcher below deliberately excludes ERP routes so this
 * change cannot alter how they behave.
 */
export function middleware(request: NextRequest) {
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-pathname", request.nextUrl.pathname);

  return NextResponse.next({ request: { headers: requestHeaders } });
}

export const config = {
  matcher: ["/th/:path*", "/en/:path*", "/zh/:path*"],
};
