import type { BoqFlatDoc } from "./repository";
import { round2, VAT_RATE } from "./quote-math";

export type BoqInvoice = {
  docNo: string;
  /** The quotation's own number, or the one it would be given today. */
  quoteNo: string;
  installment: number;
  detail: string;
  /** What the งวด is paid against. */
  condition: string | null;
  net: number;
  vat: number;
  /** 7, or 0 when the quotation carries no VAT. */
  vatRate: number;
};

/**
 * One งวด of a quotation as a bill; null when the BOQ has no such งวด, or it
 * comes to nothing.
 *
 * The amount is worked out the way the quotation prints it, a share of the
 * ยอดเงินสุทธิ, so the two sheets agree. That share already contains its VAT,
 * which therefore comes back out of it rather than going on top.
 */
export function boqInvoice(
  doc: Pick<
    BoqFlatDoc,
    | "title"
    | "project"
    | "milestones"
    | "grandTotal"
    | "vatEnabled"
    | "docNo"
    | "nextDocNo"
  >,
  installment: number
): BoqInvoice | null {
  const milestone = doc.milestones[installment - 1];
  if (!milestone) return null;
  const amount = round2((doc.grandTotal * milestone.percent) / 100);
  if (amount <= 0) return null;

  const net = doc.vatEnabled ? round2(amount / (1 + VAT_RATE)) : amount;
  const quoteNo = doc.docNo || doc.nextDocNo;
  const title = doc.title?.trim() ?? "";
  // "BOQ v1" is a filing name, not a job.
  const job =
    title === "" || /^BOQ v\d+$/i.test(title) ? doc.project?.name : title;

  return {
    docNo: `INV-${quoteNo}-${installment}`,
    quoteNo,
    installment,
    detail: [job, `งวดที่ ${installment} (${milestone.percent}%)`]
      .filter(Boolean)
      .join(" "),
    condition: milestone.note?.trim() || null,
    net,
    vat: round2(amount - net),
    vatRate: doc.vatEnabled ? Math.round(VAT_RATE * 100) : 0,
  };
}

/** `?date=` when it names a real day, else today in Bangkok. YYYY-MM-DD. */
export function invoiceDate(param: unknown, now = new Date()): string {
  if (typeof param === "string" && /^\d{4}-\d{2}-\d{2}$/.test(param)) {
    const d = new Date(`${param}T00:00:00Z`);
    if (!Number.isNaN(d.getTime()) && d.toISOString().startsWith(param)) {
      return param;
    }
  }
  return new Date(now.getTime() + 7 * 3_600_000).toISOString().slice(0, 10);
}
