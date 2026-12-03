import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { MarketingHeader } from "@/components/marketing/MarketingHeader";
import { ContactFooter } from "@/components/marketing/ContactFooter";
import { ARTICLE_UI, formatArticleDate, getArticle, hasLocale, localizeArticle } from "@/lib/marketing/articles";
import { COMPANY, SITE_URL } from "@/lib/marketing/seo";
import { HTML_LANG, LOCALES, OG_LOCALE, isLocale } from "@/lib/marketing/locales";

export const revalidate = 600;

type Params = Promise<{ locale: string; slug: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { locale, slug } = await params;
  const original = await getArticle(slug);
  if (!original || !isLocale(locale)) return {};
  const article = localizeArticle(original, locale);
  // An untranslated page is a copy of the Thai one, so search engines are pointed there instead.
  const canonical = `${SITE_URL}/${hasLocale(original, locale) ? locale : "th"}/articles/${slug}`;
  const languages = Object.fromEntries(
    LOCALES.filter((l) => hasLocale(original, l)).map((l) => [HTML_LANG[l], `${SITE_URL}/${l}/articles/${slug}`]),
  );
  return {
    title: `${article.title} | ${COMPANY.name}`,
    description: article.excerpt,
    alternates: { canonical, languages: { ...languages, "x-default": `${SITE_URL}/th/articles/${slug}` } },
    openGraph: {
      type: "article",
      url: canonical,
      title: article.title,
      description: article.excerpt,
      images: [article.cover],
      locale: OG_LOCALE[locale],
      publishedTime: article.publishedAt,
      modifiedTime: article.updatedAt,
    },
  };
}

export default async function ArticlePage({ params }: { params: Params }) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  const original = await getArticle(slug);
  if (!original) notFound();
  const article = localizeArticle(original, locale);
  const ui = ARTICLE_UI[locale];

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: article.title,
    description: article.excerpt,
    image: [article.cover],
    inLanguage: HTML_LANG[hasLocale(original, locale) ? locale : "th"],
    datePublished: article.publishedAt,
    dateModified: article.updatedAt,
    author: { "@type": "Organization", name: COMPANY.name, url: SITE_URL },
    publisher: { "@type": "Organization", name: COMPANY.name, logo: { "@type": "ImageObject", url: COMPANY.logo } },
    mainEntityOfPage: `${SITE_URL}/${locale}/articles/${article.slug}`,
  };

  return (
    <>
      <MarketingHeader />
      <main className="bg-bg">
        <article className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
          <Link href={`/${locale}/articles`} className="text-body-sm text-primary-600 hover:underline">
            {ui.back}
          </Link>
          <p className="mt-6 text-body-sm text-text-secondary">{formatArticleDate(article.publishedAt, locale)}</p>
          <h1 className="mt-2 text-h1 font-bold leading-tight text-text-primary sm:text-[34px]">{article.title}</h1>
          <p className="mt-4 text-body text-text-secondary">{article.excerpt}</p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={article.cover} alt={article.title} className="mt-8 w-full rounded-md object-cover" />

          {article.sections.map((section, index) => (
            <section key={index} className="mt-10">
              <h2 className="text-h2 font-semibold text-text-primary">{section.heading}</h2>
              {section.paragraphs.map((paragraph, p) => (
                <p key={p} className="mt-4 text-body leading-relaxed text-text-primary/90">
                  {paragraph}
                </p>
              ))}
              {section.bullets?.length ? (
                <ul className="mt-4 list-disc space-y-2 pl-6 text-body text-text-primary/90">
                  {section.bullets.map((bullet, b) => (
                    <li key={b}>{bullet}</li>
                  ))}
                </ul>
              ) : null}
              {section.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={section.image} alt={section.heading} loading="lazy" className="mt-6 w-full rounded-md object-cover" />
              ) : null}
            </section>
          ))}

          <div className="mt-14 rounded-md border border-border bg-surface p-6">
            <h2 className="text-h3 font-semibold text-text-primary">{ui.ctaTitle}</h2>
            <p className="mt-2 text-body-sm text-text-secondary">{ui.ctaBody(COMPANY.telephoneDisplay)}</p>
            <div className="mt-4 flex flex-wrap gap-3">
              <a
                href={`tel:${COMPANY.telephone}`}
                className="inline-flex h-10 items-center rounded-sm bg-accent-600 px-5 text-body-sm font-medium text-white"
              >
                {ui.call}
              </a>
              <Link
                href={`/${locale}/refer`}
                className="inline-flex h-10 items-center rounded-sm border border-border px-5 text-body-sm font-medium text-text-primary"
              >
                {ui.refer}
              </Link>
            </div>
          </div>

          {article.links?.length ? (
            <p className="mt-8 text-body-sm text-text-secondary">
              {ui.original}:{" "}
              {article.links.map((link, i) => (
                <span key={link.url}>
                  {i > 0 ? " · " : ""}
                  <a href={link.url} target="_blank" rel="noopener noreferrer" className="text-primary-600 hover:underline">
                    {link.label}
                  </a>
                </span>
              ))}
            </p>
          ) : null}
        </article>
      </main>
      <ContactFooter />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
    </>
  );
}
