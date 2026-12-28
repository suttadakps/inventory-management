import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { getCompany } from "@/lib/company";
import { requireUser } from "@/lib/auth/session";
import { getBoqFlat } from "@/lib/boq/repository";
import { parseQuoteLang } from "@/lib/boq/quote-lang";
import { getPaymentChoice } from "@/lib/payment-accounts";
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
  searchParams: Promise<{
    lang?: string | string[];
    pay?: string | string[];
  }>;
}) {
  const user = await requireUser();
  const { boqId } = await params;
  const { lang, pay } = await searchParams;

  const doc = await getBoqFlat(user, boqId);
  if (!doc) notFound();

  const [company, { options, saved, canChoose }] = await Promise.all([
    getCompany(),
    getPaymentChoice(user.role, doc.paymentAccountId),
  ]);

  return (
    <BoqPrintDocument
      doc={doc}
      company={company}
      lang={parseQuoteLang(lang)}
      payments={options}
      payKey={canChoose && typeof pay === "string" ? pay : saved.key}
    />
  );
}
