import type { MetadataRoute } from "next";

import { SITE_URL } from "@/lib/marketing/seo";
import { HTML_LANG, LOCALES, localeAlternates } from "@/lib/marketing/locales";
import { hasLocale, listArticles } from "@/lib/marketing/articles";

export const revalidate = 600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const lastModified = new Date();

  const pages = [
    { path: "", changeFrequency: "monthly", priority: 1 },
    { path: "/refer", changeFrequency: "yearly", priority: 0.5 },
  ] as const;

  // One entry per locale, each declaring the others as hreflang alternates.
  const localised = pages.flatMap(({ path, changeFrequency, priority }) =>
    LOCALES.map((locale) => ({
      url: `${SITE_URL}/${locale}${path}`,
      lastModified,
      changeFrequency,
      priority,
      alternates: { languages: localeAlternates(path, SITE_URL) },
    }))
  );

  // Each article in every language it has been translated into, each naming the others.
  const articles = (await listArticles()).flatMap((article) => {
    const locales = LOCALES.filter((locale) => hasLocale(article, locale));
    const languages = Object.fromEntries(
      locales.map((locale) => [HTML_LANG[locale], `${SITE_URL}/${locale}/articles/${article.slug}`]),
    );
    return locales.map((locale) => ({
      url: `${SITE_URL}/${locale}/articles/${article.slug}`,
      lastModified: new Date(article.updatedAt),
      changeFrequency: "monthly" as const,
      priority: 0.7,
      alternates: { languages },
    }));
  });

  const articleLists = LOCALES.map((locale) => ({
    url: `${SITE_URL}/${locale}/articles`,
    lastModified,
    changeFrequency: "weekly" as const,
    priority: 0.8,
    alternates: { languages: localeAlternates("/articles", SITE_URL) },
  }));

  return [...localised, ...articleLists, ...articles];
}
