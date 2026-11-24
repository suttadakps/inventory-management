import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { requireUser } from "@/lib/auth/session";
import { getProjectPaymentReceipt } from "@/lib/projects/repository";
import { BillingDocument } from "@/components/contract/BillingDocument";

export const metadata: Metadata = {
  title: "ใบเสร็จรับเงิน / ใบกำกับภาษี · ARTIVERGES NEXT",
};

/** VAT the company charges; a payment recorded without one prints 0%. */
const VAT_RATE = 7;

/**
 * One งวด as the company's tax invoice or receipt, ready to print or save as
 * PDF. The amount recorded is what the client paid, VAT included, so the form
 * shows the line net and backs the VAT out of it.
 */
export default async function PaymentDocumentPage({
  params,
}: {
  params: Promise<{ id: string; paymentId: string }>;
}) {
  const user = await requireUser();
  const { id, paymentId } = await params;

  const r = await getProjectPaymentReceipt(user, paymentId, id);
  if (!r) notFound();

  // A recorded VAT figure settles the rate; otherwise assume the company's
  // own rate, which is what every one of these documents has carried.
  const vatRate =
    r.vatAmount && r.vatAmount > 0
      ? Math.round((r.vatAmount / (r.amount - r.vatAmount)) * 100)
      : VAT_RATE;

  return (
    <BillingDocument
      data={{
        docNo: r.docNo,
        date: r.date,
        buyerName: r.clientName,
        buyerTaxId: r.clientTaxId,
        buyerAddress: r.clientBillingAddress ?? r.siteAddress,
        installment: r.installment,
        // The sheet describes the work, not the instalment number.
        detail: r.note ? `${r.projectName} · ${r.note}` : r.projectName,
        gross: r.amount,
        vatRate,
      }}
    />
  );
}
