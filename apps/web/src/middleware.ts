import { NextResponse, type NextRequest } from "next/server";

import { refreshSession } from "@/lib/supabase/middleware";

const MARKETING = /^\/(th|en|zh)(\/|$)/;

/**
 * Two jobs, by route.
 *
 * On the public marketing site it passes the pathname to the root layout, which
 * owns the only <html> tag but receives no route params and so cannot otherwise
 * know which locale to put in `lang`.
 *
 * Everywhere else it keeps the signed-in session renewed. Who may see what is
 * still decided page-side, by requireUser().
 *
 * Note: this file used to live at the package root (apps/web/middleware.ts),
 * where Next never picked it up because this project keeps its code in src/.
 */
export async function middleware(request: NextRequest) {
  if (!MARKETING.test(request.nextUrl.pathname)) return refreshSession(request);

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-pathname", request.nextUrl.pathname);

  return NextResponse.next({ request: { headers: requestHeaders } });
}

export const config = {
  matcher: [
    "/th/:path*",
    "/en/:path*",
    "/zh/:path*",
    // Not files, public endpoints, or the pages that replace the session.
    "/((?!_next/|legal/|auth/|login|forgot-password|reset-password|api/(?!site-files)|.*\\.[a-zA-Z0-9]+$).+)",
  ],
};
