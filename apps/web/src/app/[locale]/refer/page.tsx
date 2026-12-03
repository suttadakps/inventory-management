import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { LenisProvider } from "@/components/marketing/LenisProvider";
import { MarketingHeader } from "@/components/marketing/MarketingHeader";
import { ReferHero } from "@/components/marketing/ReferHero";
import { ReferralForm } from "@/components/marketing/ReferralForm";
import { ContactFooter } from "@/components/marketing/ContactFooter";
import { COMPANY, PAGE_SEO, SITE_URL } from "@/lib/marketing/seo";
import {
  LOCALES,
  OG_LOCALE,
  isLocale,
  localeAlternates,
} from "@/lib/marketing/locales";

export function generateStaticParams() {
  return LOCALES.map((locale) => ({ locale }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};

  const { title, description } = PAGE_SEO.refer[locale];
  const url = `${SITE_URL}/${locale}/refer`;

  return {
    title,
    description,
    alternates: {
      canonical: url,
      languages: localeAlternates("/refer", SITE_URL),
    },
    robots: { index: true, follow: true },
    openGraph: {
      type: "website",
      url,
      siteName: COMPANY.name,
      title,
      description,
      locale: OG_LOCALE[locale],
      images: [{ url: COMPANY.ogImage, width: 1200, height: 630 }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [COMPANY.ogImage],
    },
  };
}

export default async function ReferPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();

  return (
    <LenisProvider>
      <div className="marketing-dark min-h-screen bg-bg text-text-primary">
        <MarketingHeader />
        <main>
          <section className="mx-auto max-w-3xl px-6 py-24 lg:px-8">
            <ReferHero />

            <div className="mt-10">
              <ReferralForm />
            </div>
          </section>
        </main>
        <ContactFooter />
      </div>
    </LenisProvider>
  );
}
