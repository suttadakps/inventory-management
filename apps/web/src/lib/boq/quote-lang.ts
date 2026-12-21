import { bahtText } from "@/lib/wht/bahtText";
import { bahtTextEn } from "./baht-text-en";
import type { BoqMilestone } from "./repository";

/**
 * The language a ใบเสนอราคา is printed in, chosen at export (`?lang=en`).
 *
 * It covers the form's own wording. What someone typed into the BOQ — line
 * descriptions, units, terms, งวด notes — prints as typed in either language.
 */
export type QuoteLang = "th" | "en";

export function parseQuoteLang(
  value: string | string[] | undefined
): QuoteLang {
  return value === "en" ? "en" : "th";
}

const DEFAULT_TITLE_TH = "กรรมการผู้มีอำนาจลงนาม";

const TH = {
  title: "ใบเสนอราคา",
  /** Second line under the title; the English form does not repeat itself. */
  titleSub: "Quotation" as string | null,
  client: "ชื่อลูกค้า",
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
  inWords: "ตัวอักษร",
  subtotal: "รวมก่อน VAT",
  subtotalSub: "SUBTOTAL",
  fee: "ค่าดำเนินการ",
  feeSub: "OPERATION FEE",
  vat: "ภาษีมูลค่าเพิ่ม",
  vatSub: "VAT",
  grandTotal: "ยอดเงินสุทธิ",
  grandTotalSub: "GRAND TOTAL",
  paymentChannel: "ช่องทางชำระ",
  schedule: "งวดการชำระ",
  terms: "เงื่อนไขเพิ่มเติม",
  approvedBy: "APPROVED BY",
  customer: "ผู้ว่าจ้าง",
  onBehalfOf: "ในนาม",
};

export type QuoteLabels = typeof TH;

const EN: QuoteLabels = {
  title: "QUOTATION",
  titleSub: null,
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
  inWords: "Amount in words",
  subtotal: "Subtotal before VAT",
  subtotalSub: "",
  fee: "Operation fee",
  feeSub: "",
  vat: "VAT",
  vatSub: "",
  grandTotal: "Grand total",
  grandTotalSub: "THB",
  paymentChannel: "Payment details",
  schedule: "Payment schedule",
  terms: "Additional terms",
  approvedBy: "APPROVED BY",
  customer: "Client",
  onBehalfOf: "For and on behalf of",
};

export const quoteLabels = (lang: QuoteLang): QuoteLabels =>
  lang === "en" ? EN : TH;

export const amountInWords = (amount: number, lang: QuoteLang): string =>
  lang === "en" ? bahtTextEn(amount) : bahtText(amount);

/** The signatory's stock title has a translation; one they wrote does not. */
export const signatoryTitle = (title: string, lang: QuoteLang): string =>
  lang === "en" && title.trim() === DEFAULT_TITLE_TH
    ? "Authorised Director"
    : title;

/** The editor numbers instalments "งวดที่ N" itself, so those translate. */
export function milestoneLabel(label: string, lang: QuoteLang): string {
  if (lang === "th") return label;
  const n = /^งวดที่\s*(\d+)$/.exec(label.trim())?.[1];
  return n ? `Instalment ${n}` : label;
}

/** The schedule the template proposes when the BOQ names none of its own. */
export function defaultSchedule(lang: QuoteLang): BoqMilestone[] {
  const notes =
    lang === "en"
      ? [
          "Payable before work starts, for main materials and site mobilisation",
          "Payable when 60% of the work is delivered and accepted",
          "Payable when 80% of the work is delivered and accepted",
          "Payable when 100% of the work is delivered and accepted",
        ]
      : [
          "ชำระก่อนเริ่มงาน เพื่อจัดซื้อวัสดุหลักและเตรียมทีมงานเข้าดำเนินการ",
          "ชำระเมื่อส่งมอบงานแล้วเสร็จ 60% และตรวจรับงานเรียบร้อย",
          "ชำระเมื่อส่งมอบงานแล้วเสร็จ 80% และตรวจรับงานเรียบร้อย",
          "ชำระเมื่อส่งมอบงานแล้วเสร็จ 100% และตรวจรับงานเรียบร้อย",
        ];
  return [40, 30, 20, 10].map((percent, i) => ({
    label: milestoneLabel(`งวดที่ ${i + 1}`, lang),
    percent,
    note: notes[i],
  }));
}
