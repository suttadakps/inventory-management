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

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * One งวด as the company's receipt / tax invoice.
 *
 * This lives outside /projects on purpose. A document is not a back-office
 * screen: inside that layout the A4 sheet was wider than the content column
 * and clipped on screen, and the shell's padding came off the printable area.
 * Here it inherits only the root layout, so the page is the page.
 */
export default async function BillingDocumentPage({
  params,
}: {
  params: Promise<{ projectId: string; paymentId: string }>;
}) {
  const user = await requireUser();
  const { projectId, paymentId } = await params;

  const r = await getProjectPaymentReceipt(user, paymentId, projectId);
  if (!r) notFound();

  // Whether the recorded amount already contains its VAT is a property of
  // the payment: their filed documents run both ways.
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
        detail: r.note ? `${r.projectName} · ${r.note}` : r.projectName,
        net,
        vat,
        vatRate: VAT_RATE,
      }}
    />
  );
}
