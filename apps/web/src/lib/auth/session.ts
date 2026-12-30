import { cache } from "react";
import { redirect } from "next/navigation";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isTransientAuthError } from "@/lib/supabase/refusal";
import { prisma } from "@/lib/db";
import { AuthBusyError } from "./busy";
import { canSeeMoney, isPortalRole, isRole, type Role } from "./roles";

/**
 * Session + RBAC helpers for Server Components / Route Handlers.
 * These enforce access on the server — the UI is never the security boundary
 * (docs/03_SYSTEM_ARCHITECTURE.md §6, docs/06_PERMISSION_MATRIX.md §7).
 */

export type CurrentUser = {
  id: string;
  email: string;
  fullName: string | null;
  role: Role;
};

/**
 * Returns the authenticated user + profile, or null if not signed in.
 * Wrapped in React's `cache()` — every page currently calls this both from
 * its layout (SidebarShell) and again from the page itself; without this,
 * that's 2x the Supabase auth + profile round trips on every navigation.
 * `cache()` memoizes per request, so both call sites share one result.
 *
 * Throws AuthBusyError when Supabase cannot tell: answering null would send
 * someone who is signed in to the login page.
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const supabase = await createSupabaseServerClient();

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error && isTransientAuthError(error)) throw new AuthBusyError(error);
  if (!user) return null;

  // Read the profile through Prisma rather than Supabase's REST API: it's the
  // same `profiles` table, but over the pooled Postgres connection this app
  // already holds, which saves an HTTP round trip on every single request.
  const profile = await prisma.user.findUnique({
    where: { id: user.id },
    select: { fullName: true, role: true },
  });

  const role: Role = isRole(profile?.role) ? profile.role : "client";

  return {
    id: user.id,
    email: user.email ?? "",
    fullName: profile?.fullName ?? null,
    role,
  };
});

/** Requires a signed-in user; redirects to /login otherwise. */
export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

/**
 * Requires the user to hold one of `allowed` roles; sends them back to the
 * dashboard otherwise. Extend with a proper 403 page when modules land.
 */
export async function requireRole(allowed: Role[]): Promise<CurrentUser> {
  const user = await requireUser();
  if (!allowed.includes(user.role)) redirect("/dashboard");
  return user;
}

/**
 * Requires a back-office user, sending portal roles to /site instead. Used by
 * the shells, so it covers every back-office page at one choke point.
 */
export async function requireBackOffice(): Promise<CurrentUser> {
  const user = await requireUser();
  if (isPortalRole(user.role)) redirect("/site");
  return user;
}

/**
 * Hard stop for anything that reads money. The shells already keep portal
 * roles out of the pages; this guards the repositories underneath them, so a
 * hand-made server-action call cannot read a price either.
 */
export function assertCanSeeMoney(user: CurrentUser): void {
  if (!canSeeMoney(user.role)) {
    throw new Error("Forbidden: this role cannot access financial data.");
  }
}
