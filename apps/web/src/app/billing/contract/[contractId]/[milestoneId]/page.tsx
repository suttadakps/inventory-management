import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { getCompany } from "@/lib/company";
import { requireUser } from "@/lib/auth/session";
import { getContract } from "@/lib/contract/repository";
import { BillingDocument } from "@/components/contract/BillingDocument";

export const metadata: Metadata = {
  title: "ใบเสร็จรับเงิน / ใบกำกับภาษี · ARTIVERGES NEXT",
};

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * One payment milestone as the company's receipt / tax invoice, ready to
 * print or save as PDF. getContract applies the contract's own visibility
 * rules, so a role that may not open the contract cannot reach its billing
 * documents either.
 */
export default async function BillingDocPage({
  params,
}: {
  params: Promise<{ contractId: string; milestoneId: string }>;
}) {
  const user = await requireUser();
  const { contractId, milestoneId } = await params;

  const contract = await getContract(user, contractId);
  if (!contract) notFound();

  const index = contract.milestones.findIndex((m) => m.id === milestoneId);
  if (index === -1) notFound();
  const m = contract.milestones[index]!;

  return (
    <BillingDocument
      company={await getCompany()}
      data={{
        docNo: `${contract.contractNo}-${String(index + 1).padStart(3, "0")}`,
        date: m.dueDate ?? new Date().toISOString(),
        buyerName: contract.client.name,
        buyerTaxId: contract.client.taxId,
        buyerAddress: contract.client.billingAddress,
        installment: index + 1,
        detail: m.percentage > 0 ? `${m.title} ${m.percentage}%` : m.title,
        // A milestone is a share of the quotation total, which already
        // carries its tax, so the VAT comes back out of it.
        net: round2(m.amount / (1 + contract.quotation.taxPct / 100)),
        vat: round2(
          m.amount - m.amount / (1 + contract.quotation.taxPct / 100)
        ),
        vatRate: contract.quotation.taxPct,
      }}
    />
  );
}
