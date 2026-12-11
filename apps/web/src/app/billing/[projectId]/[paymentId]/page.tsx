import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { getCompany } from "@/lib/company";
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

  // The document bills what was invoiced, not what landed in the bank: a
  // client who withholds 3% pays less than the bill, and the receipt still
  // has to add up to the bill.
  const billed = round2(r.amount + r.whtAmount);

  // Whether that figure already contains its VAT is a property of the
  // payment: their filed documents run both ways.
  const net = r.vatInclusive ? round2(billed / (1 + VAT_RATE / 100)) : billed;
  const vat = r.vatInclusive
    ? round2(billed - net)
    : round2(net * (VAT_RATE / 100));

  return (
    <BillingDocument
      company={await getCompany()}
      data={{
        docNo: r.docNo,
        date: r.date,
        buyerName: r.clientName,
        buyerTaxId: r.clientTaxId,
        buyerAddress: r.clientBillingAddress ?? r.siteAddress,
        installment: r.installment,
        // The office writes the งวด on the line, not the project — "เบิกงวดที่
        // 1 ค่าดำเนินงานแล้วเสร็จ 30%" — so the note stands alone when there
        // is one, and the project name only fills in when there is not.
        detail: r.note?.trim() || r.projectName,
        net,
        vat,
        vatRate: VAT_RATE,
      }}
    />
  );
}
