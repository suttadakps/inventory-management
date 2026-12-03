"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Menu, X } from "lucide-react";

import { useTranslation } from "@/lib/marketing/translations";
import { useLanguage } from "@/lib/marketing/language-context";
import { LanguageSwitcher } from "@/components/marketing/LanguageSwitcher";

export function MarketingHeader() {
  const t = useTranslation();
  const { localePath } = useLanguage();
  const [menuOpen, setMenuOpen] = useState(false);

  const navLinks = [
    { href: localePath("#about"), label: t.nav.about },
    { href: localePath("#services"), label: t.nav.services },
    { href: localePath("#portfolio"), label: t.nav.portfolio },
    { href: localePath("/articles"), label: t.nav.articles },
    { href: localePath("#contact"), label: t.nav.contact },
  ];

  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [menuOpen]);

  return (
    <header className="sticky top-0 z-30 border-b border-border/60 bg-surface/90 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-4 sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={() => setMenuOpen((open) => !open)}
            aria-label={menuOpen ? t.nav.closeMenu : t.nav.openMenu}
            aria-expanded={menuOpen}
            aria-controls="mobile-nav"
            className="-ml-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-sm text-text-primary transition-colors hover:bg-primary-100 hover:text-primary-600 md:hidden"
          >
            {menuOpen ? (
              <X className="h-5 w-5" strokeWidth={2} />
            ) : (
              <Menu className="h-5 w-5" strokeWidth={2} />
            )}
          </button>
          <Link
            href={localePath()}
            className="min-w-0 shrink"
            onClick={() => setMenuOpen(false)}
          >
            <Image
              src="/artiverges-next-logo.png"
              alt="Artiverges Next"
              width={220}
              height={28}
              priority
              className="logo-adaptive h-3.5 w-auto sm:h-5 lg:h-6"
            />
          </Link>
        </div>
        <div className="flex shrink-0 items-center gap-2 sm:gap-5 lg:gap-8">
          <nav className="hidden items-center gap-8 md:flex">
            {navLinks.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="relative py-1 text-body-sm font-medium text-text-secondary transition-colors after:absolute after:bottom-0 after:left-0 after:h-[2px] after:w-0 after:bg-primary-600 after:transition-all after:duration-300 hover:text-primary-600 hover:after:w-full"
              >
                {link.label}
              </a>
            ))}
          </nav>
          <LanguageSwitcher />
          <Link
            href={localePath("/refer")}
            className="inline-flex h-9 shrink-0 items-center whitespace-nowrap rounded-sm bg-accent-600 px-3 text-body-sm font-medium text-white shadow-1 transition-all duration-200 hover:-translate-y-0.5 hover:bg-accent-600/90 hover:shadow-2 sm:h-10 sm:px-5"
          >
            <span className="sm:hidden">{t.nav.referShort}</span>
            <span className="hidden sm:inline">{t.nav.refer}</span>
          </Link>
        </div>
      </div>

      {/* Mobile menu — the nav links are hidden above, so this is the only way
          to reach them on a phone. */}
      {menuOpen && (
        <div
          id="mobile-nav"
          className="border-t border-border/60 bg-surface md:hidden"
        >
          <nav className="mx-auto flex max-w-6xl flex-col px-4 py-2 sm:px-6">
            {navLinks.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={() => setMenuOpen(false)}
                className="border-b border-border/40 py-3.5 text-body font-medium text-text-primary transition-colors last:border-b-0 hover:text-primary-600"
              >
                {link.label}
              </a>
            ))}
          </nav>
        </div>
      )}
    </header>
  );
}
