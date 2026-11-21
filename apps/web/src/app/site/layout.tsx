import Image from "next/image";
import Link from "next/link";

import { logout } from "@/lib/auth/actions";
import { requireUser } from "@/lib/auth/session";
import { isPortalRole, ROLE_TH } from "@/lib/auth/roles";
import { canManageUsers } from "@/lib/users/permissions";
import { AppSidebar } from "@/components/layout/AppSidebar";
import { MobileSidebarProvider } from "@/components/layout/MobileSidebarContext";
import { MobileMenuButton } from "@/components/layout/MobileMenuButton";

/**
 * Shell for the site portal — deliberately *not* SidebarShell.
 *
 * Clients, site engineers and workers get this and nothing else: a logo, who
 * they are, a way out, and the page. There is no navigation to the back
 * office because there is nothing in the back office they are allowed to see.
 *
 * Staff opening the same page do get the back-office menu, as a drawer behind
 * the hamburger: the nav itself is only ever rendered for a role that passes
 * isPortalRole, so a client's page carries no menu markup at all.
 */
export default async function SiteLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireUser();
  const name = user.fullName ?? user.email;
  const initial = (name ?? "A").trim().charAt(0).toUpperCase();
  // Back-office staff open this page to see what the client sees; without a
  // way out they would be stuck here, since this shell has no sidebar.
  const isStaff = !isPortalRole(user.role);

  return (
    <MobileSidebarProvider>
      <div className="min-h-screen bg-[#f6f3ec]">
        {isStaff && (
          <AppSidebar
            drawerOnly
            roleLabel={ROLE_TH[user.role]}
            canManageUsers={canManageUsers(user.role)}
          />
        )}
        <header className="border-b border-[#e7e1d5] bg-white">
          <div className="mx-auto flex w-full max-w-[1800px] items-center justify-between gap-3 px-4 py-3 sm:px-6 xl:px-10">
            <div className="flex min-w-0 items-center gap-2.5">
              {isStaff && <MobileMenuButton always />}
              <Link href="/site" className="flex min-w-0 items-center">
                <Image
                  src="/artiverges-next-logo.png"
                  alt="ARTIVERGES NEXT"
                  width={170}
                  height={40}
                  priority
                  style={{ height: "auto", width: "130px" }}
                />
              </Link>
            </div>

            <div className="flex shrink-0 items-center gap-3">
              {isStaff && (
                <Link
                  href="/dashboard"
                  className="hidden rounded-md border border-[#e2ddd0] px-3 py-1.5 text-body-sm font-medium text-text-primary transition-colors hover:bg-[#faf8f3] sm:block"
                >
                  ← หลังบ้าน
                </Link>
              )}
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-primary-700 text-body-sm font-semibold text-white">
                {initial}
              </span>
              <span className="hidden text-body-sm font-medium text-text-primary sm:block">
                {name}
              </span>
              <form action={logout}>
                <button
                  type="submit"
                  className="rounded-md border border-accent-600 px-3 py-1.5 text-body-sm font-medium text-accent-600 transition-colors hover:bg-accent-100"
                >
                  ออกจากระบบ
                </button>
              </form>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1800px] px-4 py-6 sm:px-6 xl:px-10">
          {children}
        </main>
      </div>
    </MobileSidebarProvider>
  );
}
