import type { MetadataRoute } from "next";

import { SITE_URL } from "@/lib/marketing/seo";

/**
 * Only the public marketing pages are crawlable. Everything else in this app
 * is the internal ERP (auth-gated, but we keep it out of the index too so a
 * stray link never surfaces a staff route in search results).
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/api/",
          "/auth/",
          "/login",
          "/forgot-password",
          "/reset-password",
          "/dashboard",
          "/projects",
          "/clients",
          "/contracts",
          "/boq",
          "/costs",
          "/disbursements",
          "/wages",
          "/workers",
          "/vat",
          "/wht",
          "/price-catalog",
          "/referrals",
          "/portal",
          "/my-projects",
          "/calendar",
        ],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
