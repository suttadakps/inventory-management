/**
 * Shared SEO constants for the public marketing site.
 * Keep the contact details here in sync with ContactFooter.
 */

export const SITE_URL = "https://artivergesnext.com";

export const COMPANY = {
  name: "Artiverges Next",
  legalName: "Artiverges Next",
  tagline: "Building the Next Verge",
  email: "suttada@artivergesnext.com",
  /** E.164 for structured data; the footer shows the local format. */
  telephone: "+66943419222",
  telephoneDisplay: "094-341-9222",
  logo: `${SITE_URL}/artiverges-next-logo.png`,
  ogImage: `${SITE_URL}/marketing/og-image.jpg`,
} as const;

/**
 * Thai search terms matter most here — customers look for a contractor in Thai
 * ("รับเหมาก่อสร้าง", "รีโนเวทคอนโด") far more than in English.
 */
export const KEYWORDS = [
  "รับเหมาก่อสร้าง",
  "บริษัทรับเหมาก่อสร้าง",
  "รีโนเวทบ้าน",
  "รีโนเวทคอนโด",
  "ตกแต่งภายใน",
  "ออกแบบตกแต่งภายใน",
  "บิ้วท์อิน",
  "งานบิ้วท์อิน",
  "ออกแบบและก่อสร้าง",
  "รับเหมาก่อสร้าง กรุงเทพ",
  "construction company Bangkok",
  "renovation Bangkok",
  "interior fit-out Bangkok",
  "design and build Thailand",
  "turnkey construction Bangkok",
];

/**
 * Title and description per language. Each locale targets the words people
 * actually type in that language, rather than a translation of the English.
 */
export const PAGE_SEO = {
  home: {
    th: {
      title: "รับเหมาก่อสร้าง รีโนเวท ตกแต่งภายใน ครบวงจร | Artiverges Next",
      description:
        "บริษัทรับเหมาก่อสร้าง รีโนเวทบ้านและคอนโด ตกแต่งภายใน และงานบิ้วท์อิน ครบวงจรโดยทีมเดียว ประสบการณ์กว่า 40 ปี ดูแลตั้งแต่ออกแบบ ประเมินราคา จนส่งมอบงาน",
    },
    en: {
      title:
        "Construction, Renovation & Interior Fit-Out in Bangkok | Artiverges Next",
      description:
        "Design-and-build contractor in Bangkok for construction, renovation, and interior fit-out. Over 40 years of combined experience across residential, commercial, hospitality, and retail projects.",
    },
    zh: {
      title: "曼谷建筑施工 · 翻新改造 · 室内装修一站式服务 | Artiverges Next",
      description:
        "曼谷一站式设计施工承包商，提供建筑施工、翻新改造、室内装修与定制家具服务。超过40年综合经验，涵盖住宅、商业、酒店及零售项目。",
    },
  },
  refer: {
    th: {
      title: "แนะนำงาน — Artiverges Next",
      description:
        "แนะนำงานก่อสร้าง รีโนเวท หรือตกแต่งภายในให้ Artiverges Next ทีมงานจะติดต่อกลับโดยเร็วที่สุด",
    },
    en: {
      title: "Refer a Project — Artiverges Next",
      description:
        "Know someone looking for a construction, renovation, or interior fit-out contractor? Refer them to Artiverges Next and our team will follow up.",
    },
    zh: {
      title: "推荐项目 — Artiverges Next",
      description:
        "如果您认识正在寻找建筑施工、翻新改造或室内装修承包商的朋友，欢迎推荐给 Artiverges Next，我们的团队会尽快跟进。",
    },
  },
} as const;

/**
 * LocalBusiness/GeneralContractor markup. This is what lets Google show the
 * business card (phone, hours, area served) rather than a bare blue link.
 */
export function buildOrganizationJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "GeneralContractor",
    "@id": `${SITE_URL}/#organization`,
    name: COMPANY.name,
    legalName: COMPANY.legalName,
    slogan: COMPANY.tagline,
    url: SITE_URL,
    logo: COMPANY.logo,
    image: COMPANY.ogImage,
    email: COMPANY.email,
    telephone: COMPANY.telephone,
    priceRange: "$$-$$$",
    description:
      "Construction, renovation, interior fit-out, and design & build contractor in Bangkok with over 40 years of combined experience across residential, commercial, hospitality, and retail projects.",
    address: {
      "@type": "PostalAddress",
      addressLocality: "Bangkok",
      addressCountry: "TH",
    },
    areaServed: [
      { "@type": "City", name: "Bangkok" },
      { "@type": "Country", name: "Thailand" },
    ],
    knowsLanguage: ["th", "en", "zh"],
    contactPoint: [
      {
        "@type": "ContactPoint",
        contactType: "sales",
        telephone: COMPANY.telephone,
        email: COMPANY.email,
        availableLanguage: ["th", "en", "zh"],
        areaServed: "TH",
      },
    ],
    hasOfferCatalog: {
      "@type": "OfferCatalog",
      name: "Construction & Interior Services",
      itemListElement: [
        "Construction",
        "Renovation & Remodeling",
        "Interior Design & Fit-Out",
        "Design & Build",
        "Project Management",
        "Custom Built-In Solutions",
      ].map((service) => ({
        "@type": "Offer",
        itemOffered: { "@type": "Service", name: service },
      })),
    },
  };
}

/** WebSite node so Google can attribute the site to the business entity. */
export function buildWebSiteJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": `${SITE_URL}/#website`,
    url: SITE_URL,
    name: COMPANY.name,
    inLanguage: ["en", "th", "zh"],
    publisher: { "@id": `${SITE_URL}/#organization` },
  };
}
