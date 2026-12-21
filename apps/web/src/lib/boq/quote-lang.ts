import { bahtText } from "@/lib/wht/bahtText";
import { bahtTextEn } from "./baht-text-en";
import { DEFAULT_SCHEDULE } from "./payment-schedule";
import type { BoqMilestone } from "./repository";

/**
 * The language a ใบเสนอราคา is printed in, chosen at export (`?lang=en`).
 *
 * It covers the form's own wording. What someone typed into the BOQ — line
 * descriptions, units, terms, งวด conditions — prints as typed in either language.
 */
export type QuoteLang = "th" | "en";

export function parseQuoteLang(
  value: string | string[] | undefined
): QuoteLang {
  return value === "en" ? "en" : "th";
}

const TH = {
  title: "ใบเสนอราคา",
  /** Second line under the title; the English form does not repeat itself. */
  titleSub: "QUOTATION",
  client: "นามลูกค้า",
  docNo: "เลขที่",
  address: "ที่อยู่",
  date: "วันที่",
  taxId: "เลขประจำตัวผู้เสียภาษี",
  headOffice: "สำนักงานใหญ่",
  branch: "สาขาที่",
  no: "ลำดับ",
  itemCode: "รหัสรายการ",
  description: "รายละเอียด",
  quantity: "จำนวน",
  unit: "หน่วย",
  unitPrice: "ราคา/หน่วย",
  amount: "จำนวนเงิน",
  inWords: "ตัวอักษร.",
  fee: "ค่าดำเนินการ",
  feeUnit: "งาน",
  subtotal: "รวมก่อน VAT",
  subtotalSub: "SUBTOTAL",
  vat: "ภาษีมูลค่าเพิ่ม",
  vatSub: "VAT",
  grandTotal: "ยอดเงินสุทธิ",
  grandTotalSub: "GRAND TOTAL",
  paymentChannel: "ช่องทางชำระ",
  schedule: "งวดการชำระ",
  terms: "เงื่อนไขเพิ่มเติม",
  onBehalfOf: "ในนาม",
  signatory: "ผู้มีอำนาจลงนาม",
};

export type QuoteLabels = typeof TH;

const EN: QuoteLabels = {
  title: "QUOTATION",
  titleSub: "",
  client: "Client",
  docNo: "No.",
  address: "Address",
  date: "Date",
  taxId: "Tax ID",
  headOffice: "Head office",
  branch: "Branch no.",
  no: "No.",
  itemCode: "Item code",
  description: "Description",
  quantity: "Qty",
  unit: "Unit",
  unitPrice: "Unit price",
  amount: "Amount",
  inWords: "In words",
  fee: "Operation fee",
  feeUnit: "job",
  subtotal: "Subtotal before VAT",
  subtotalSub: "",
  vat: "VAT",
  vatSub: "",
  grandTotal: "Grand total (THB)",
  grandTotalSub: "",
  paymentChannel: "Payment details",
  schedule: "Payment schedule",
  terms: "Additional terms",
  onBehalfOf: "For and on behalf of",
  signatory: "Authorised signatory",
};

export const quoteLabels = (lang: QuoteLang): QuoteLabels =>
  lang === "en" ? EN : TH;

export const amountInWords = (amount: number, lang: QuoteLang): string =>
  lang === "en" ? bahtTextEn(amount) : bahtText(amount);

/** What each instalment of DEFAULT_SCHEDULE is paid against, in English. */
const DEFAULT_NOTES_EN = [
  "Payable before work starts, for main materials and site mobilisation",
  "Payable when 60% of the work is delivered and accepted",
  "Payable when 80% of the work is delivered and accepted",
  "Payable when 100% of the work is delivered and accepted",
];

/**
 * An instalment in the form's language. The editor numbers them "งวดที่ N" and
 * fills in the template's conditions itself, so those translate; a condition
 * someone wrote prints as written.
 */
export function milestoneIn(m: BoqMilestone, lang: QuoteLang): BoqMilestone {
  if (lang === "th") return m;
  const n = /^งวดที่\s*(\d+)$/.exec(m.label.trim())?.[1];
  const stock = DEFAULT_SCHEDULE.findIndex((d) => d.note === m.note?.trim());
  return {
    ...m,
    label: n ? `Instalment ${n}` : m.label,
    note: DEFAULT_NOTES_EN[stock] ?? m.note,
  };
}
