import { prisma } from "@/lib/db";

/** An account a quotation can ask to be paid into. */
export type PaymentOption = {
  /** Travels in the URL as `?pay=`. */
  key: string;
  label: string;
  /** What the form prints: account number, bank, account name. */
  line: string;
};

/** The company's own account, used unless another one is picked. */
export const companyPaymentOption = (bankLine: string): PaymentOption => ({
  key: "company",
  label: "บัญชีบริษัท",
  line: bankLine,
});

export async function listPaymentOptions(): Promise<PaymentOption[]> {
  const rows = await prisma.paymentAccount.findMany({
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
  });
  return rows.map((a) => ({
    key: a.id,
    label: a.label,
    line: [a.accountNo, a.bankName, a.accountName].join(" "),
  }));
}
