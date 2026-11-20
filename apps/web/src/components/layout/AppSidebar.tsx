"use client";

import { useEffect } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/lib/utils/cn";
import { useMobileSidebar } from "@/components/layout/MobileSidebarContext";

type Item = { label: string; href?: string; adminOnly?: boolean };

/**
 * Left navigation for the ARTIVERGES NEXT operations shell (Thai labels, per
 * the design reference). Items without a route yet render as muted,
 * non-clickable entries so we never link to a page that does not exist.
 */
const NAV: Item[] = [
  { label: "Dashboard", href: "/dashboard" },
  { label: "โปรเจค", href: "/projects" },
  { label: "ปฏิทิน", href: "/calendar" },
  { label: "BOQ / ใบเสนอราคา", href: "/boq" },
  { label: "ราคากลาง", href: "/price-catalog" },
  { label: "เบิกเงิน", href: "/disbursements" },
  { label: "บันทึกต้นทุน", href: "/costs" },
  { label: "สรุปค่าแรง", href: "/wages" },
  { label: "รายชื่อช่าง", href: "/workers" },
  { label: "ใบทวิ 50", href: "/wht" },
  { label: "ภ.พ.30", href: "/vat" },
  { label: "อัพเดทหน้างาน", href: "/site" },
  { label: "ภาพรวมลูกค้า", href: "/portal" },
  { label: "โปรเจคของฉัน (AE)", href: "/my-projects" },
  { label: "พาร์ทเนอร์แนะนำงาน", href: "/referrals" },
  { label: "ผู้ใช้งาน", href: "/users", adminOnly: true },
];

function SidebarContent({
  roleLabel,
  pathname,
  canManageUsers,
  onNavigate,
}: {
  roleLabel: string;
  pathname: string;
  canManageUsers: boolean;
  onNavigate?: () => void;
}) {
  const items = NAV.filter((i) => !i.adminOnly || canManageUsers);
  return (
    <>
      <div className="px-6 pb-6 pt-6">
        <Image
          src="/artiverges-next-logo.png"
          alt="ARTIVERGES NEXT"
          width={170}
          height={40}
          priority
          style={{ height: "auto", width: "150px" }}
        />
        <p className="mt-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-text-secondary">
          Contractor &amp; Interior Ops
        </p>
      </div>

      <nav className="flex-1 space-y-0.5 px-3">
        {items.map((item) => {
          if (!item.href) {
            return (
              <span
                key={item.label}
                className="flex cursor-default items-center gap-2.5 rounded-md px-3 py-2 text-body-sm text-text-disabled"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-[#d8d2c4]" />
                {item.label}
              </span>
            );
          }
          const active =
            pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <Link
              key={item.label}
              href={item.href}
              prefetch={false}
              onClick={onNavigate}
              className={cn(
                "flex items-center gap-2.5 rounded-md px-3 py-2 text-body-sm font-medium transition-colors",
                active
                  ? "bg-white text-primary-700 shadow-1"
                  : "text-text-secondary hover:bg-white/70 hover:text-text-primary"
              )}
            >
              <span
                className={cn(
                  "h-1.5 w-1.5 rounded-full",
                  active ? "bg-primary-700" : "bg-[#c9c2b2]"
                )}
              />
              {item.label}
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-[#e7e1d5] px-5 py-5">
        <p className="text-caption text-text-secondary">มุมมองผู้ใช้</p>
        <div className="mt-2 rounded-md border border-[#e2ddd0] bg-white px-3 py-2 text-body-sm font-medium text-text-primary">
          {roleLabel}
        </div>
      </div>
    </>
  );
}

export function AppSidebar({
  roleLabel,
  canManageUsers,
  /**
   * Drop the static desktop column and keep only the drawer. The site portal
   * runs a single centred column at every width, so staff reach the back
   * office there through the hamburger rather than a second sidebar.
   */
  drawerOnly = false,
}: {
  roleLabel: string;
  canManageUsers: boolean;
  drawerOnly?: boolean;
}) {
  const pathname = usePathname();
  const { open, setOpen } = useMobileSidebar();

  // Close the mobile drawer whenever the route changes (covers link clicks,
  // back/forward navigation, etc. — not just the explicit onNavigate below).
  useEffect(() => {
    setOpen(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  return (
    <>
      {/* Desktop: static sidebar */}
      {!drawerOnly && (
        <aside className="hidden w-64 shrink-0 flex-col border-r border-[#e7e1d5] bg-[#fbfaf6] lg:flex print:!hidden">
          <SidebarContent
            roleLabel={roleLabel}
            pathname={pathname}
            canManageUsers={canManageUsers}
          />
        </aside>
      )}

      {/* Mobile/tablet: off-canvas drawer, toggled by the hamburger button in the top bar */}
      <div
        className={cn(
          "fixed inset-0 z-50",
          drawerOnly ? "" : "lg:hidden",
          open ? "pointer-events-auto" : "pointer-events-none"
        )}
        aria-hidden={!open}
      >
        <div
          className={cn(
            "absolute inset-0 bg-black/40 transition-opacity duration-200",
            open ? "opacity-100" : "opacity-0"
          )}
          onClick={() => setOpen(false)}
        />
        <aside
          className={cn(
            "absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col bg-[#fbfaf6] shadow-3 transition-transform duration-200",
            open ? "translate-x-0" : "-translate-x-full"
          )}
        >
          <div className="flex items-center justify-end px-4 pt-4">
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="ปิดเมนู"
              className="flex h-8 w-8 items-center justify-center rounded-md text-text-secondary transition-colors hover:bg-white"
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 16 16"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
              >
                <path d="M3 3l10 10M13 3L3 13" />
              </svg>
            </button>
          </div>
          <SidebarContent
            roleLabel={roleLabel}
            pathname={pathname}
            canManageUsers={canManageUsers}
            onNavigate={() => setOpen(false)}
          />
        </aside>
      </div>
    </>
  );
}
