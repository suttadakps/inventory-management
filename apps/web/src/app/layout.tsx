import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { headers } from "next/headers";
import { Analytics } from "@vercel/analytics/next";
import { ServiceWorkerRegister } from "@/components/pwa/ServiceWorkerRegister";
import { SITE_URL } from "@/lib/marketing/seo";
import { HTML_LANG, isLocale } from "@/lib/marketing/locales";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "ARTIVERGES NEXT",
  description: "Internal ERP & Construction Management Platform",
  manifest: "/manifest.json",
  icons: {
    icon: "/favicon.ico",
    apple: "/apple-touch-icon.png",
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "ARTIVERGES NEXT",
  },
  // The ERP pages inherit this; the public marketing pages opt back in to
  // indexing with their own `robots` block.
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#123a6b",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Only the marketing pages are localised; the ERP stays Thai, as before.
  const pathname = (await headers()).get("x-pathname") ?? "";
  const segment = pathname.split("/")[1];
  const lang = isLocale(segment) ? HTML_LANG[segment] : "th";

  return (
    <html lang={lang} className={inter.variable}>
      <body className="min-h-screen bg-bg text-text-primary antialiased">
        <ServiceWorkerRegister />
        {children}
        {/* Visitor counts, including which social post (UTM) brought each visit. */}
        <Analytics />
      </body>
    </html>
  );
}
