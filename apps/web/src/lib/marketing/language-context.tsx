"use client";

import { createContext, useContext, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";

import { LOCALES, isLocale, type Locale } from "./locales";

export type { Locale };

type LanguageContextValue = {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  /** Prefix a marketing path with the active locale, e.g. "/th/refer". */
  localePath: (path?: string) => string;
};

const LanguageContext = createContext<LanguageContextValue | null>(null);

/**
 * The locale now comes from the route (/th, /en, /zh) rather than
 * localStorage, so the server renders the right language and crawlers can
 * index all three. Switching language navigates to the sibling URL.
 */
export function LanguageProvider({
  locale,
  children,
}: {
  locale: Locale;
  children: ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();

  const setLocale = (next: Locale) => {
    const segments = (pathname ?? "/").split("/").filter(Boolean);
    if (isLocale(segments[0])) {
      segments[0] = next;
    } else {
      segments.unshift(next);
    }
    router.push(`/${segments.join("/")}`);
  };

  const localePath = (path = "") => `/${locale}${path}`;

  return (
    <LanguageContext.Provider value={{ locale, setLocale, localePath }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error("useLanguage must be used within a LanguageProvider");
  }
  return ctx;
}

export { LOCALES };
