import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { LenisProvider } from "@/components/marketing/LenisProvider";
import { MarketingHeader } from "@/components/marketing/MarketingHeader";
import { Hero } from "@/components/marketing/Hero";
import { About } from "@/components/marketing/About";
import { WhyChooseUs } from "@/components/marketing/WhyChooseUs";
import { Services } from "@/components/marketing/Services";
import { Process } from "@/components/marketing/Process";
import { Turnkey } from "@/components/marketing/Turnkey";
import { ClientWall } from "@/components/marketing/ClientWall";
import { Portfolio } from "@/components/marketing/Portfolio";
import { ContactFooter } from "@/components/marketing/ContactFooter";
import {
  COMPANY,
  KEYWORDS,
  PAGE_SEO,
  SITE_URL,
  buildOrganizationJsonLd,
  buildWebSiteJsonLd,
} from "@/lib/marketing/seo";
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

  const { title, description } = PAGE_SEO.home[locale];
  const url = `${SITE_URL}/${locale}`;

  return {
    title,
    description,
    keywords: KEYWORDS,
    alternates: {
      canonical: url,
      languages: localeAlternates("", SITE_URL),
    },
    robots: {
      index: true,
      follow: true,
      googleBot: { index: true, follow: true, "max-image-preview": "large" },
    },
    openGraph: {
      type: "website",
      url,
      siteName: COMPANY.name,
      title,
      description,
      locale: OG_LOCALE[locale],
      alternateLocale: LOCALES.filter((l) => l !== locale).map(
        (l) => OG_LOCALE[l]
      ),
      images: [
        {
          url: COMPANY.ogImage,
          width: 1200,
          height: 630,
          alt: `${COMPANY.name} — ${COMPANY.tagline}`,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [COMPANY.ogImage],
    },
  };
}

export default async function Home({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();

  return (
    <LenisProvider>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify([
            buildOrganizationJsonLd(),
            buildWebSiteJsonLd(),
          ]),
        }}
      />
      <div className="marketing-dark min-h-screen bg-bg text-text-primary">
        <MarketingHeader />
        <main>
          <Hero />
          <About />
          <WhyChooseUs />
          <Services />
          <Process />
          <Turnkey />
          <ClientWall />
          <Portfolio />
        </main>
        <ContactFooter />
      </div>
    </LenisProvider>
  );
}
