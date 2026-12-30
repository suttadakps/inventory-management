import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import { keepSessionWhenRefused, SESSION_COOKIE } from "./refusal";

const MAX_WAIT_MS = 5_000;

/**
 * Renews an expired session and saves it, on the request for the page about to
 * render and on the response for the browser. Pages cannot do this themselves:
 * cookies are read-only while a Server Component renders, so without this every
 * page view past the first hour renews the same session again until Supabase
 * starts refusing.
 *
 * Decides nothing about access. That stays with requireUser(), which validates
 * the token; getSession() here only looks at its expiry, and costs no request
 * until the hour is up.
 */
export async function refreshSession(
  request: NextRequest
): Promise<NextResponse> {
  let response = NextResponse.next({ request });

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !supabaseAnonKey) return response;
  if (!request.cookies.getAll().some((c) => SESSION_COOKIE.test(c.name))) {
    return response;
  }

  const session = keepSessionWhenRefused((cookies) => {
    for (const { name, value } of cookies) request.cookies.set(name, value);
    response = NextResponse.next({ request });
    for (const { name, value, options } of cookies) {
      response.cookies.set(name, value, options);
    }
  });

  try {
    const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
      global: { fetch: session.fetch },
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: session.setAll,
      },
    });
    // auth-js retries for 30 seconds when Supabase is down, which is longer
    // than a middleware may run.
    await Promise.race([
      supabase.auth.getSession(),
      new Promise((resolve) => setTimeout(resolve, MAX_WAIT_MS)),
    ]);
  } catch (error) {
    // The page checks the session for itself; this must not take it down.
    console.error("Could not renew the session", error);
  }
  return response;
}
