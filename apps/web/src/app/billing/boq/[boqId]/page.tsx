import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { getCompany } from "@/lib/company";
import { requireUser } from "@/lib/auth/session";
import { getBoqFlat } from "@/lib/boq/repository";
import { parseQuoteLang } from "@/lib/boq/quote-lang";
import { BoqPrintDocument } from "@/components/boq/BoqPrintDocument";

export const metadata: Metadata = {
  title: "ใบเสนอราคา · ARTIVERGES NEXT",
};

/**
 * The quotation as a document.
 *
 * It sits beside the receipt rather than under /boq: inside the back-office
 * shell the sheet carried the app's padding into the printable area, which
 * cost the A4 page its bottom margin.
 */
export default async function StandaloneBoqPrintPage({
  params,
  searchParams,
}: {
  params: Promise<{ boqId: string }>;
  searchParams: Promise<{ lang?: string | string[] }>;
}) {
  const user = await requireUser();
  const { boqId } = await params;
  const lang = parseQuoteLang((await searchParams).lang);

  const doc = await getBoqFlat(user, boqId);
  if (!doc) notFound();

  return (
    <BoqPrintDocument doc={doc} company={await getCompany()} lang={lang} />
  );
}
