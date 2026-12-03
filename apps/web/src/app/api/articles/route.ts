import { timingSafeEqual } from "node:crypto";
import { revalidatePath, revalidateTag } from "next/cache";
import { NextResponse } from "next/server";

import { createSupabaseServiceRoleClient } from "@/lib/supabase/serviceRole";
import {
  ARTICLES_BUCKET,
  ARTICLES_TAG,
  SLUG_PATTERN,
  type Article,
  type ArticleSummary,
  type ArticleText,
  type TranslatedLocale,
} from "@/lib/marketing/articles";

/**
 * Content Studio publishes approved articles here. It holds only this one
 * secret, never the Supabase service key, and can do nothing but write and
 * remove articles in their own bucket.
 */

const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const NAME_PATTERN = /^[a-z0-9-]{1,40}\.(jpg|png|webp)$/;

function authorised(request: Request) {
  const secret = process.env.ARTICLES_PUBLISH_SECRET;
  const given = (request.headers.get("authorization") ?? "").replace(/^Bearer /, "");
  if (!secret || secret.length < 24 || given.length !== secret.length) return false;
  return timingSafeEqual(Buffer.from(given), Buffer.from(secret));
}

function bad(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

const isText = (value: unknown, max: number): value is string =>
  typeof value === "string" && value.trim().length > 0 && value.length <= max;

function validText(value: unknown): value is ArticleText {
  const a = value as ArticleText;
  return (
    !!a &&
    isText(a.title, 300) &&
    isText(a.excerpt, 600) &&
    Array.isArray(a.sections) &&
    a.sections.length > 0 &&
    a.sections.length <= 20 &&
    a.sections.every(
      (s) =>
        isText(s.heading, 300) &&
        Array.isArray(s.paragraphs) &&
        s.paragraphs.every((p) => isText(p, 5000)) &&
        (s.bullets === undefined || (Array.isArray(s.bullets) && s.bullets.every((b) => isText(b, 800)))),
    )
  );
}

const TRANSLATED: TranslatedLocale[] = ["en", "zh"];

function validArticle(value: unknown): value is Article {
  const a = value as Article;
  return (
    validText(a) &&
    typeof a.slug === "string" &&
    SLUG_PATTERN.test(a.slug) &&
    a.slug.length <= 80 &&
    isText(a.cover, 500) &&
    (a.translations === undefined ||
      (typeof a.translations === "object" &&
        Object.entries(a.translations).every(
          ([locale, text]) => TRANSLATED.includes(locale as TranslatedLocale) && validText(text),
        )))
  );
}

async function storage() {
  const supabase = createSupabaseServiceRoleClient();
  // The bucket is made on first use, public so the site and Google can read articles without a key.
  const { error } = await supabase.storage.getBucket(ARTICLES_BUCKET);
  if (error) await supabase.storage.createBucket(ARTICLES_BUCKET, { public: true });
  return supabase.storage.from(ARTICLES_BUCKET);
}

async function readIndex(bucket: Awaited<ReturnType<typeof storage>>): Promise<ArticleSummary[]> {
  const { data } = await bucket.download("index.json");
  if (!data) return [];
  try {
    return JSON.parse(await data.text()) as ArticleSummary[];
  } catch {
    return [];
  }
}

async function writeJson(bucket: Awaited<ReturnType<typeof storage>>, path: string, value: unknown) {
  const { error } = await bucket.upload(path, JSON.stringify(value), {
    contentType: "application/json",
    cacheControl: "60",
    upsert: true,
  });
  if (error) throw new Error(error.message);
}

function refresh(slug: string) {
  revalidateTag(ARTICLES_TAG);
  revalidatePath("/sitemap.xml");
  revalidatePath(`/[locale]/articles`, "page");
  revalidatePath(`/[locale]/articles/${slug}`, "page");
}

export async function POST(request: Request) {
  if (!authorised(request)) return bad("unauthorised", 401);
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return bad("invalid body");
  const bucket = await storage();

  if (body.action === "image") {
    const { slug, name, contentType, data } = body as Record<string, string>;
    if (!SLUG_PATTERN.test(slug ?? "") || !NAME_PATTERN.test(name ?? "") || !IMAGE_TYPES.has(contentType ?? "")) {
      return bad("invalid image");
    }
    const bytes = Buffer.from(data ?? "", "base64");
    if (!bytes.length || bytes.length > 3_000_000) return bad("image too large");
    const path = `images/${slug}/${name}`;
    const { error } = await bucket.upload(path, bytes, { contentType, cacheControl: "31536000", upsert: true });
    if (error) return bad(error.message, 502);
    return NextResponse.json({ url: bucket.getPublicUrl(path).data.publicUrl });
  }

  if (body.action === "publish") {
    const article = body.article;
    if (!validArticle(article)) return bad("invalid article");
    const all = await readIndex(bucket);
    const index = all.filter((item) => item.slug !== article.slug);
    const previous = all.find((item) => item.slug === article.slug);
    const saved: Article = {
      ...article,
      publishedAt: previous?.publishedAt ?? new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    await writeJson(bucket, `posts/${saved.slug}.json`, saved);
    const { slug, title, excerpt, cover, publishedAt, updatedAt } = saved;
    const i18n = Object.fromEntries(
      Object.entries(saved.translations ?? {}).map(([locale, text]) => [locale, { title: text.title, excerpt: text.excerpt }]),
    );
    await writeJson(bucket, "index.json", [{ slug, title, excerpt, cover, publishedAt, updatedAt, i18n }, ...index]);
    refresh(slug);
    return NextResponse.json({ slug, publishedAt });
  }

  if (body.action === "unpublish") {
    const slug = String(body.slug ?? "");
    if (!SLUG_PATTERN.test(slug)) return bad("invalid slug");
    await writeJson(bucket, "index.json", (await readIndex(bucket)).filter((item) => item.slug !== slug));
    const { data: images } = await bucket.list(`images/${slug}`);
    await bucket.remove([`posts/${slug}.json`, ...(images ?? []).map((file) => `images/${slug}/${file.name}`)]);
    refresh(slug);
    return NextResponse.json({ removed: slug });
  }

  return bad("unknown action");
}
