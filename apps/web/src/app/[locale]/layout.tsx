import { notFound } from "next/navigation";

import { MetaPixel } from "@/components/marketing/MetaPixel";
import { LanguageProvider } from "@/lib/marketing/language-context";
import { LOCALES, isLocale } from "@/lib/marketing/locales";

export function generateStaticParams() {
  return LOCALES.map((locale) => ({ locale }));
}

/**
 * Wraps the public marketing pages. Real ERP routes (/dashboard, /projects…)
 * are static segments, so Next matches those first and never lands here; any
 * other unknown path falls through to a 404.
 */
export default async function LocaleLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();

  return (
    <LanguageProvider locale={locale}>
      {children}
      <MetaPixel />
    </LanguageProvider>
  );
}
