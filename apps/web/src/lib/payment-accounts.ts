import type { Role } from "@/lib/auth/roles";
import { canEditBoqContent } from "@/lib/boq/permissions";
import { getCompany } from "@/lib/company";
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
export const COMPANY_PAYMENT_KEY = "company";

export type PaymentOptions = [PaymentOption, ...PaymentOption[]];

/**
 * The accounts a role may pick for a BOQ, and the one it is set to. Only staff
 * who prepare quotations choose; anyone else, a client included, is given just
 * the account on the quotation in front of them.
 */
export async function getPaymentChoice(
  role: Role,
  savedAccountId: string | null
): Promise<{ options: PaymentOptions; saved: PaymentOption; canChoose: boolean }> {
  const [company, rows] = await Promise.all([
    getCompany(),
    prisma.paymentAccount.findMany({
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    }),
  ]);
  const all: PaymentOptions = [
    {
      key: COMPANY_PAYMENT_KEY,
      label: "บัญชีบริษัท",
      line: company.bankLine,
    },
    ...rows.map((a) => ({
      key: a.id,
      label: a.label,
      line: [a.accountNo, a.bankName, a.accountName].join(" "),
    })),
  ];
  const saved = all.find((o) => o.key === savedAccountId) ?? all[0];
  const canChoose = canEditBoqContent(role);
  return { options: canChoose ? all : [saved], saved, canChoose };
}
