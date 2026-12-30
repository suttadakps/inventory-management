import type { CookieOptions } from "@supabase/ssr";
import type { AuthError } from "@supabase/supabase-js";

export type CookieToSet = {
  name: string;
  value: string;
  options?: CookieOptions;
};

/** The session cookie, which is split into `.0`, `.1`… when it is long. */
export const SESSION_COOKIE = /^sb-.+-auth-token(\.\d+)?$/;

/**
 * Whether Supabase could not answer just now, as opposed to answering that the
 * session is no good: rate limited, down, or unreachable (status 0 or none).
 */
export function isTransientAuthError(error: AuthError): boolean {
  return (
    error.name === "AuthRetryableFetchError" ||
    error.status === 429 ||
    (error.status ?? 0) >= 500
  );
}

/**
 * Keeps a rate-limited renewal from signing the user out.
 *
 * auth-js takes a 429 for a dead refresh token and clears the session cookies.
 * The token is still good and the next request may well renew it, so a clearing
 * that follows a refused renewal is dropped. Anything that saves a session goes
 * through: a client also tries to renew the old one while signing in.
 */
export function keepSessionWhenRefused(
  write: (cookies: CookieToSet[]) => void
) {
  let refused = false;
  return {
    async fetch(input: RequestInfo | URL, init?: RequestInit) {
      const response = await fetch(input, init);
      const url = input instanceof Request ? input.url : String(input);
      if (url.includes("grant_type=refresh_token")) {
        refused = response.status === 429;
      }
      return response;
    },
    setAll(cookies: CookieToSet[]) {
      const clears = cookies.every((c) => c.value === "");
      if (!(refused && clears)) write(cookies);
    },
  };
}
