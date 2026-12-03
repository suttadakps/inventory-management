import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { MarketingHeader } from "@/components/marketing/MarketingHeader";
import { ContactFooter } from "@/components/marketing/ContactFooter";
import { ARTICLE_UI, formatArticleDate, listArticles, localizeSummary } from "@/lib/marketing/articles";
import { COMPANY, SITE_URL } from "@/lib/marketing/seo";
import { OG_LOCALE, isLocale, localeAlternates } from "@/lib/marketing/locales";

// New articles appear within ten minutes, or at once when Content Studio publishes one.
export const revalidate = 600;

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const ui = ARTICLE_UI[locale];
  const url = `${SITE_URL}/${locale}/articles`;
  return {
    title: `${ui.title} | ${COMPANY.name}`,
    description: ui.description,
    alternates: { canonical: url, languages: localeAlternates("/articles", SITE_URL) },
    openGraph: {
      type: "website",
      url,
      title: ui.title,
      description: ui.description,
      images: [COMPANY.ogImage],
      locale: OG_LOCALE[locale],
    },
  };
}

export default async function ArticlesPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const ui = ARTICLE_UI[locale];
  const articles = (await listArticles()).map((article) => localizeSummary(article, locale));

  return (
    <>
      <MarketingHeader />
      <main className="bg-bg">
        <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8">
          <p className="text-body-sm font-medium uppercase tracking-[0.2em] text-primary-600">{ui.eyebrow}</p>
          <h1 className="mt-3 text-h1 font-bold text-text-primary sm:text-[32px]">{ui.title}</h1>
          <p className="mt-4 max-w-2xl text-body text-text-secondary">{ui.description}</p>

          {articles.length === 0 ? (
            <p className="mt-12 text-body text-text-secondary">{ui.empty}</p>
          ) : (
            <ul className="mt-10 grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
              {articles.map((article) => (
                <li key={article.slug}>
                  <Link href={`/${locale}/articles/${article.slug}`} className="group block">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={article.cover}
                      alt={article.title}
                      loading="lazy"
                      className="aspect-[4/5] w-full rounded-md object-cover transition-transform duration-300 group-hover:-translate-y-1"
                    />
                    <p className="mt-4 text-body-sm text-text-secondary">{formatArticleDate(article.publishedAt, locale)}</p>
                    <h2 className="mt-1 text-h3 font-semibold text-text-primary group-hover:text-primary-600">
                      {article.title}
                    </h2>
                    <p className="mt-2 line-clamp-3 text-body-sm text-text-secondary">{article.excerpt}</p>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
      <ContactFooter />
    </>
  );
}
