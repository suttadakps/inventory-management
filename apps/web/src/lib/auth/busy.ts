/** Digest of AuthBusyError: all of an error that reaches the browser. */
export const AUTH_BUSY = "AUTH_BUSY";

/** Supabase could not say who is signed in. Not the same as nobody being so. */
export class AuthBusyError extends Error {
  readonly digest = AUTH_BUSY;

  constructor(cause: unknown) {
    super("Supabase could not check the session just now", { cause });
    this.name = "AuthBusyError";
  }
}
