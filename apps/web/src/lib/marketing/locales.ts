/**
 * Locale routing for the public marketing site.
 *
 * Each language gets its own URL (/th, /en, /zh) so search engines can index
 * all three. Thai is the default: most customers search in Thai.
 */

export type Locale = "en" | "th" | "zh";

export const LOCALES: readonly Locale[] = ["th", "en", "zh"] as const;

export const DEFAULT_LOCALE: Locale = "th";

export function isLocale(value: string | undefined): value is Locale {
  return value !== undefined && (LOCALES as readonly string[]).includes(value);
}

/** BCP 47 tags for <html lang> and hreflang. */
export const HTML_LANG: Record<Locale, string> = {
  th: "th-TH",
  en: "en",
  zh: "zh-Hans",
};

/** Open Graph locale tags. */
export const OG_LOCALE: Record<Locale, string> = {
  th: "th_TH",
  en: "en_US",
  zh: "zh_CN",
};

/**
 * Pick the best locale from an Accept-Language header, falling back to Thai.
 * Deliberately simple — we only have three options and no regional variants.
 */
export function matchLocale(acceptLanguage: string | null): Locale {
  if (!acceptLanguage) return DEFAULT_LOCALE;

  const ranked = acceptLanguage
    .split(",")
    .map((part) => {
      const [tag, ...params] = part.trim().split(";");
      const q = params.find((p) => p.trim().startsWith("q="));
      const quality = q ? Number.parseFloat(q.split("=")[1] ?? "1") : 1;
      return { tag: (tag ?? "").trim().toLowerCase(), quality };
    })
    .filter((entry) => entry.tag !== "")
    .sort((a, b) => b.quality - a.quality);

  for (const { tag } of ranked) {
    if (tag.startsWith("th")) return "th";
    if (tag.startsWith("zh")) return "zh";
    if (tag.startsWith("en")) return "en";
  }
  return DEFAULT_LOCALE;
}

/** Build hreflang alternates for a path that exists in every locale. */
export function localeAlternates(path: string, siteUrl: string) {
  const languages = Object.fromEntries(
    LOCALES.map((locale) => [HTML_LANG[locale], `${siteUrl}/${locale}${path}`])
  );
  return {
    ...languages,
    // Tells Google which URL to serve when no language matches.
    "x-default": `${siteUrl}/${DEFAULT_LOCALE}${path}`,
  };
}
