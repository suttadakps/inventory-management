import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { requireUser } from "@/lib/auth/session";
import { getContract } from "@/lib/contract/repository";
import {
  BillingDocument,
  type BillingDocKind,
} from "@/components/contract/BillingDocument";

export const metadata: Metadata = {
  title: "ใบกำกับภาษี / ใบเสร็จรับเงิน · ARTIVERGES NEXT",
};

/**
 * One payment milestone as a tax invoice or a receipt, ready to print or save
 * as PDF. getContract applies the contract's own visibility rules, so a role
 * that may not open the contract cannot reach its billing documents either.
 */
export default async function BillingDocPage({
  params,
  searchParams,
}: {
  params: Promise<{ contractId: string; milestoneId: string }>;
  searchParams: Promise<{ doc?: string }>;
}) {
  const user = await requireUser();
  const { contractId, milestoneId } = await params;
  const { doc } = await searchParams;

  const kind: BillingDocKind = doc === "receipt" ? "receipt" : "tax-invoice";

  const contract = await getContract(user, contractId);
  if (!contract) notFound();

  const index = contract.milestones.findIndex((m) => m.id === milestoneId);
  if (index === -1) notFound();

  return (
    <BillingDocument
      kind={kind}
      contract={contract}
      milestone={contract.milestones[index]!}
      index={index}
    />
  );
}
