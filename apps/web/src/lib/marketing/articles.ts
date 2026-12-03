import type { Locale } from "@/lib/marketing/locales";

/**
 * Articles on the public site, written from the company's social posts by
 * Content Studio and approved by the owner before they appear here.
 *
 * They live as JSON files in a public Supabase Storage bucket rather than in
 * the ERP database, so publishing an article never touches business data.
 * Thai is the original; English and Chinese translations travel with it.
 */

export const ARTICLES_BUCKET = "articles";
export const ARTICLES_TAG = "articles";

export type ArticleSection = {
  heading: string;
  paragraphs: string[];
  bullets?: string[];
  image?: string;
};

export type ArticleText = {
  title: string;
  excerpt: string;
  sections: Omit<ArticleSection, "image">[];
};

export type TranslatedLocale = Exclude<Locale, "th">;

export type Article = {
  slug: string;
  title: string;
  excerpt: string;
  cover: string;
  sections: ArticleSection[];
  translations?: Partial<Record<TranslatedLocale, ArticleText>>;
  /** Social posts the article came from, so readers can see the original. */
  links?: { label: string; url: string }[];
  publishedAt: string;
  updatedAt: string;
};

export type ArticleSummary = Pick<Article, "slug" | "title" | "excerpt" | "cover" | "publishedAt" | "updatedAt"> & {
  i18n?: Partial<Record<TranslatedLocale, { title: string; excerpt: string }>>;
};

export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function publicUrl(path: string) {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  return base ? `${base}/storage/v1/object/public/${ARTICLES_BUCKET}/${path}` : null;
}

async function readJson<T>(path: string): Promise<T | null> {
  const url = publicUrl(path);
  if (!url) return null;
  try {
    const response = await fetch(url, { next: { revalidate: 600, tags: [ARTICLES_TAG] } });
    if (!response.ok) return null;
    return (await response.json()) as T;
  } catch {
    // A missing bucket or a network blip shows an empty list rather than an error page.
    return null;
  }
}

export async function listArticles(): Promise<ArticleSummary[]> {
  const index = await readJson<ArticleSummary[]>("index.json");
  return (index ?? []).sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
}

export async function getArticle(slug: string): Promise<Article | null> {
  if (!SLUG_PATTERN.test(slug)) return null;
  return readJson<Article>(`posts/${slug}.json`);
}

/** Whether the article reads in this language (Thai always; others once translated). */
export function hasLocale(article: { translations?: Article["translations"]; i18n?: ArticleSummary["i18n"] }, locale: Locale) {
  if (locale === "th") return true;
  return Boolean(article.translations?.[locale] ?? article.i18n?.[locale]);
}

/** The article in the reader's language, keeping the pictures; Thai when no translation exists yet. */
export function localizeArticle(article: Article, locale: Locale): Article {
  const text = locale === "th" ? undefined : article.translations?.[locale];
  if (!text) return article;
  return {
    ...article,
    title: text.title,
    excerpt: text.excerpt,
    sections: article.sections.map((section, index) => ({
      ...section,
      heading: text.sections[index]?.heading ?? section.heading,
      paragraphs: text.sections[index]?.paragraphs ?? section.paragraphs,
      bullets: text.sections[index]?.bullets ?? section.bullets,
    })),
  };
}

export function localizeSummary(summary: ArticleSummary, locale: Locale): ArticleSummary {
  const text = locale === "th" ? undefined : summary.i18n?.[locale];
  return text ? { ...summary, ...text } : summary;
}

const DATE_LOCALE: Record<Locale, string> = { th: "th-TH", en: "en-GB", zh: "zh-CN" };

export function formatArticleDate(iso: string, locale: Locale) {
  return new Date(iso).toLocaleDateString(DATE_LOCALE[locale], { day: "numeric", month: "long", year: "numeric" });
}

/** The words around the articles, in each language the site offers. */
export const ARTICLE_UI: Record<
  Locale,
  {
    eyebrow: string;
    title: string;
    description: string;
    empty: string;
    back: string;
    ctaTitle: string;
    ctaBody: (phone: string) => string;
    call: string;
    refer: string;
    original: string;
  }
> = {
  th: {
    eyebrow: "Articles",
    title: "บทความรีโนเวท ออกแบบ และก่อสร้าง",
    description: "ความรู้เรื่องสร้างบ้าน รีโนเวท ตกแต่งภายใน และผลงานจริงจากทีมออกแบบและก่อสร้าง Artiverges Next",
    empty: "บทความแรกกำลังจะมาเร็วๆ นี้",
    back: "← บทความทั้งหมด",
    ctaTitle: "อยากให้ทีมช่วยดูบ้านหรือพื้นที่ของคุณ",
    ctaBody: (phone) => `ปรึกษางานออกแบบ รีโนเวท และก่อสร้างแบบครบวงจร โทร ${phone} หรือส่งข้อมูลโครงการให้เรา`,
    call: "โทรปรึกษา",
    refer: "ส่งข้อมูลโครงการ",
    original: "ดูโพสต์ต้นฉบับ",
  },
  en: {
    eyebrow: "Articles",
    title: "Renovation, Design and Construction Articles",
    description:
      "Practical guides on building, renovating and interior design, with real projects from the Artiverges Next design-and-build team.",
    empty: "Our first articles are on the way.",
    back: "← All articles",
    ctaTitle: "Want our team to look at your home or space?",
    ctaBody: (phone) => `Talk to us about design, renovation and turnkey construction. Call ${phone} or send us your project details.`,
    call: "Call us",
    refer: "Send project details",
    original: "Original post",
  },
  zh: {
    eyebrow: "文章",
    title: "装修、设计与施工文章",
    description: "关于建房、装修和室内设计的实用指南，以及 Artiverges Next 设计施工团队的真实案例。",
    empty: "首批文章即将上线。",
    back: "← 全部文章",
    ctaTitle: "想请我们的团队看看您的住宅或空间吗？",
    ctaBody: (phone) => `咨询设计、装修与一站式施工服务。请致电 ${phone}，或发送您的项目信息。`,
    call: "电话咨询",
    refer: "发送项目信息",
    original: "查看原帖",
  },
};
