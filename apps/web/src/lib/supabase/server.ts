import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

import { keepSessionWhenRefused } from "./refusal";

/**
 * Supabase client for Server Components, Server Actions, and Route Handlers.
 * Cookies carry the session; the middleware (see src/lib/supabase/middleware.ts)
 * is responsible for refreshing them on every request.
 */
export async function createSupabaseServerClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY."
    );
  }

  const cookieStore = await cookies();

  const session = keepSessionWhenRefused((cookiesToSet) => {
    try {
      for (const { name, value, options } of cookiesToSet) {
        cookieStore.set(name, value, options);
      }
    } catch {
      // Called from a Server Component render, where cookies are read-only.
      // Safe to ignore — the middleware refreshes the session cookies on the
      // next request.
    }
  });

  return createServerClient(supabaseUrl, supabaseAnonKey, {
    global: { fetch: session.fetch },
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: session.setAll,
    },
  });
}
