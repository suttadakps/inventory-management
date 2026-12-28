import { computeQuote, round2, type QuoteFlags } from "./quote-math";

/**
 * The BOQs a project's value is read from: every approved one, since a job is
 * often quoted in parts, or the newest of any kind while none is approved.
 */
export function pickQuotedBoqs<T extends { version: number; status: string }>(
  boqs: T[]
): T[] {
  const approved = boqs.filter((b) => b.status === "approved");
  if (approved.length > 0) return approved;
  return boqs
    .filter((b) => b.status !== "archived")
    .sort((a, b) => b.version - a.version)
    .slice(0, 1);
}

type Amount = { toNumber(): number };

/** ยอดเงินสุทธิ of several BOQs, each on its own ค่าดำเนินการ, VAT and 3%. */
export function sumGrandTotals(
  boqs: (QuoteFlags & {
    lineItems: { quantity: Amount; sellingPrice: Amount }[];
  })[]
): number {
  return round2(
    boqs.reduce(
      (sum, b) =>
        sum +
        computeQuote(
          b.lineItems.map((i) => ({
            quantity: i.quantity.toNumber(),
            unitPrice: i.sellingPrice.toNumber(),
          })),
          b
        ).grandTotal,
      0
    )
  );
}
