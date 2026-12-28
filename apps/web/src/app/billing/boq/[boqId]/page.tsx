import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { getCompany } from "@/lib/company";
import { requireUser } from "@/lib/auth/session";
import { canEditBoqContent } from "@/lib/boq/permissions";
import { getBoqFlat } from "@/lib/boq/repository";
import { parseQuoteLang } from "@/lib/boq/quote-lang";
import {
  companyPaymentOption,
  listPaymentOptions,
  type PaymentOption,
} from "@/lib/payment-accounts";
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

  const company = await getCompany();
  // Only staff who prepare quotations pick the account; a client opening the
  // same page sees the company's.
  const payments: [PaymentOption, ...PaymentOption[]] = [
    companyPaymentOption(company.bankLine),
    ...(canEditBoqContent(user.role) ? await listPaymentOptions() : []),
  ];

  return (
    <BoqPrintDocument
      doc={doc}
      company={company}
      lang={parseQuoteLang(lang)}
      payments={payments}
      payKey={typeof pay === "string" ? pay : undefined}
    />
  );
}
