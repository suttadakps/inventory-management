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

  // Whether the recorded amount already contains its VAT is a property of
  // the payment: their filed documents run both ways.
  const round2 = (n: number) => Math.round(n * 100) / 100;
  const net = r.vatInclusive ? round2(r.amount / (1 + VAT_RATE / 100)) : r.amount;
  const vat = r.vatInclusive
    ? round2(r.amount - net)
    : round2(net * (VAT_RATE / 100));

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
        net,
        vat,
        vatRate: VAT_RATE,
      }}
    />
  );
}
