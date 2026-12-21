import { redirect } from "next/navigation";

import { parseQuoteLang } from "@/lib/boq/quote-lang";

/**
 * The quotation prints from /billing/boq for every BOQ. Under /projects it sat
 * inside the app shell, whose padding and background printed with it.
 */
export default async function BoqPrintRedirect({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; boqId: string }>;
  searchParams: Promise<{ lang?: string | string[] }>;
}) {
  const { boqId } = await params;
  const lang = parseQuoteLang((await searchParams).lang);
  redirect(`/billing/boq/${boqId}?lang=${lang}`);
}
