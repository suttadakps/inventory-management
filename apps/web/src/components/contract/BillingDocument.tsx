import Image from "next/image";

import { bahtText } from "@/lib/wht/bahtText";
import { COMPANY_TAX_ID } from "@/lib/company";
import { PrintButton } from "@/components/boq/PrintButton";

export type BillingDocKind = "tax-invoice" | "receipt";

/**
 * Everything the form prints, flattened. Kept free of any one module's DTO so
 * both a contract milestone and a project payment can raise the same document.
 */
export type BillingDocData = {
  /** Issue date, ISO. */
  date: string;
  buyerName: string;
  buyerTaxId: string | null;
  buyerAddress: string | null;
  buyerContact: string | null;
  /** 1-based instalment number, printed as "เบิกงวดที่ N". */
  installment: number;
  /** The rest of the line description after the instalment number. */
  detail: string;
  /** What the client owes in total — VAT included. */
  gross: number;
  /** 7, or 0 when the amount carries no VAT. */
  vatRate: number;
};

const TITLE: Record<BillingDocKind, { th: string; en: string }> = {
  "tax-invoice": { th: "ใบกำกับภาษี", en: "TAX INVOICE" },
  receipt: { th: "ใบเสร็จรับเงิน", en: "RECEIPT" },
};

const COMPANY_TH = "บริษัท อาร์ติเวอร์จ เน๊กส์ จำกัด";
const COMPANY_ADDRESS_TH =
  "23/71 หมู่บ้าน บ้านพิศาล ประชาอุทิศ ถนนเลียบทางด่วน แขวงทุ่งครุ เขตทุ่งครุ กรุงเทพมหานคร 10140";
const COMPANY_PHONE = "0943419222";
const COMPANY_EMAIL = "Artivergesnext@gmail.com";

const money = (n: number) =>
  n.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

/** 25/9/26 — the short form the paper document uses. */
function shortDate(d: Date): string {
  return `${d.getDate()}/${d.getMonth() + 1}/${String(d.getFullYear()).slice(2)}`;
}

/**
 * The document number follows the house convention on the existing forms:
 * YYMMDD of the issue date. Two documents raised on one day share it, so the
 * milestone's position is appended to keep them apart on file.
 */
function docNumber(d: Date, index: number): string {
  const p = (n: number) => String(n).padStart(2, "0");
  const base = `${String(d.getFullYear()).slice(2)}${p(d.getMonth() + 1)}${p(
    d.getDate()
  )}`;
  return index > 0 ? `${base}-${index + 1}` : base;
}

/**
 * The company's tax invoice / receipt for one payment milestone.
 *
 * Both documents are the same form with a different title; the tax invoice
 * additionally names the seller, exactly as on the paper originals.
 *
 * The milestone amount is VAT-inclusive — the contract value comes from the
 * quotation total, which already carries its tax. The line is therefore shown
 * net and the VAT backed out of it, so GRAND TOTAL is the figure the client
 * actually owes rather than the milestone plus another 7%.
 */
export function BillingDocument({
  kind,
  data,
}: {
  kind: BillingDocKind;
  data: BillingDocData;
}) {
  const issued = new Date(data.date);
  const rate = data.vatRate || 0;
  const gross = data.gross;
  const net = rate > 0 ? Math.round((gross / (1 + rate / 100)) * 100) / 100 : gross;
  const vat = Math.round((gross - net) * 100) / 100;
  const index = Math.max(1, data.installment) - 1;

  const title = TITLE[kind];

  return (
    <div className="mx-auto max-w-[820px] bg-white p-8 text-[13px] leading-snug text-black print:p-0">
      <div className="mb-3 flex justify-end print:hidden">
        <PrintButton />
      </div>

      {/* Letterhead, as on the paper form, with the logo above the name */}
      <div className="flex items-start gap-4 border-b border-black pb-2">
        <Image
          src="/artiverges-next-logo.png"
          alt="ARTIVERGES NEXT"
          width={340}
          height={80}
          priority
          // Fixed width so the block prints the same size on every printer.
          style={{ width: "150px", height: "auto" }}
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-[17px] font-bold">
              ARTIVERGES NEXT Co., Ltd.
            </span>
            <span className="shrink-0 text-[12px]">
              TAX ID : {COMPANY_TAX_ID}
            </span>
          </div>
          <div className="text-[11px]">
            23/71 Baan Phisan Pracha Uthit Village, Liap Thang Duan Road, Thung
            Khru Subdistrict, Thung Khru District, Bangkok 10140, Thailand.
          </div>
          <div className="text-[11px]">
            Tel : {COMPANY_PHONE} &nbsp; E-mail : {COMPANY_EMAIL}
          </div>
        </div>
      </div>

      <h1 className="my-3 text-center text-[20px] font-bold">
        {title.th}
        <span className="ml-2 text-[15px] font-semibold">{title.en}</span>
      </h1>

      {/* The seller block appears on the tax invoice only. */}
      {kind === "tax-invoice" && (
        <table className="mb-2 w-full border border-black text-[12px]">
          <tbody>
            <tr>
              <td className="w-[88px] border-r border-black px-2 py-1 align-top">
                ชื่อผู้ขาย
              </td>
              <td className="px-2 py-1">
                {COMPANY_TH}
                <span className="ml-4">TAX ID {COMPANY_TAX_ID}</span>
              </td>
            </tr>
            <tr className="border-t border-black">
              <td className="border-r border-black px-2 py-1 align-top">
                ที่อยู่
              </td>
              <td className="px-2 py-1">
                {COMPANY_ADDRESS_TH}
                <span className="ml-4">เบอร์ {COMPANY_PHONE}</span>
              </td>
            </tr>
          </tbody>
        </table>
      )}

      {/* Buyer block */}
      <table className="w-full border border-black text-[12px]">
        <tbody>
          <tr>
            <td className="w-[88px] border-r border-black px-2 py-1 align-top">
              ชื่อผู้ซื้อ
            </td>
            <td className="border-r border-black px-2 py-1">
              {data.buyerName}
            </td>
            <td className="w-[150px] px-2 py-1">
              No. {docNumber(issued, index)}
            </td>
          </tr>
          <tr className="border-t border-black">
            <td className="border-r border-black px-2 py-1 align-top">
              Tax ID
            </td>
            <td className="border-r border-black px-2 py-1">
              {data.buyerTaxId ?? "—"}
            </td>
            <td className="px-2 py-1">Date {shortDate(issued)}</td>
          </tr>
          <tr className="border-t border-black">
            <td className="border-r border-black px-2 py-1 align-top">
              ที่อยู่
            </td>
            <td className="px-2 py-1" colSpan={2}>
              {data.buyerAddress ?? "—"}
            </td>
          </tr>
          <tr className="border-t border-black">
            <td className="border-r border-black px-2 py-1 align-top">
              ติดต่อ
            </td>
            <td className="border-r border-black px-2 py-1">
              {data.buyerContact ?? "—"}
            </td>
            <td className="px-2 py-1">☒ Head Office &nbsp; ☐ Branch</td>
          </tr>
        </tbody>
      </table>

      {/* Line items — one row: this milestone */}
      <table className="mt-3 w-full border border-black text-[12px]">
        <thead>
          <tr className="border-b border-black text-center">
            <th className="w-[40px] border-r border-black px-1 py-1">No.</th>
            <th className="w-[80px] border-r border-black px-1 py-1">
              Item Code
            </th>
            <th className="border-r border-black px-2 py-1 text-left">
              Description
            </th>
            <th className="w-[70px] border-r border-black px-1 py-1">
              Quantity
            </th>
            <th className="w-[55px] border-r border-black px-1 py-1">Unit</th>
            <th className="w-[90px] border-r border-black px-1 py-1">
              Unit Price
            </th>
            <th className="w-[100px] px-1 py-1">Amount</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td className="border-r border-black px-1 py-1 text-center">1</td>
            <td className="border-r border-black px-1 py-1 text-center">
              P{String(index + 1).padStart(2, "0")}
            </td>
            <td className="border-r border-black px-2 py-1">
              เบิกงวดที่ {index + 1}
              {data.detail ? ` ${data.detail}` : ""}
            </td>
            <td className="border-r border-black px-1 py-1 text-center">1</td>
            <td className="border-r border-black px-1 py-1 text-center">LS.</td>
            <td className="border-r border-black px-1 py-1 text-right">
              {money(net)}
            </td>
            <td className="px-1 py-1 text-right">{money(net)}</td>
          </tr>
          {/* Blank rows keep the form the height of the printed original. */}
          {Array.from({ length: 6 }).map((_, i) => (
            <tr key={i}>
              <td className="border-r border-black px-1 py-2">&nbsp;</td>
              <td className="border-r border-black px-1 py-2" />
              <td className="border-r border-black px-2 py-2" />
              <td className="border-r border-black px-1 py-2" />
              <td className="border-r border-black px-1 py-2" />
              <td className="border-r border-black px-1 py-2" />
              <td className="px-1 py-2" />
            </tr>
          ))}
        </tbody>
      </table>

      {/* Totals */}
      <table className="w-full border-x border-b border-black text-[12px]">
        <tbody>
          <tr>
            <td
              rowSpan={5}
              className="border-r border-black px-2 py-2 align-middle text-center"
            >
              {bahtText(gross)}
            </td>
            <td className="w-[220px] border-r border-black px-2 py-1">
              รวมเงิน <span className="text-[11px]">TOTAL AMOUNT</span>
            </td>
            <td className="w-[110px] px-2 py-1 text-right">{money(net)}</td>
          </tr>
          <tr className="border-t border-black">
            <td className="border-r border-black px-2 py-1">
              หัก เงินมัดจำ <span className="text-[11px]">DEPOSIT</span>
            </td>
            <td className="px-2 py-1 text-right">—</td>
          </tr>
          <tr className="border-t border-black">
            <td className="border-r border-black px-2 py-1">
              ค่าดำเนินการ{" "}
              <span className="text-[11px]">OPERATION FEE 10%</span>
            </td>
            <td className="px-2 py-1 text-right">0.00</td>
          </tr>
          <tr className="border-t border-black">
            <td className="border-r border-black px-2 py-1">
              ภาษีมูลค่าเพิ่ม{" "}
              <span className="text-[11px]">VAT {rate || 0}%</span>
            </td>
            <td className="px-2 py-1 text-right">{money(vat)}</td>
          </tr>
          <tr className="border-t border-black font-bold">
            <td className="border-r border-black px-2 py-1">
              ยอดเงินสุทธิ <span className="text-[11px]">GRAND TOTAL</span>
            </td>
            <td className="px-2 py-1 text-right">{money(gross)}</td>
          </tr>
        </tbody>
      </table>

      {/* Signature */}
      <div className="mt-10 flex justify-end">
        <div className="w-[320px] text-center text-[12px]">
          <div className="h-14" />
          <div className="border-t border-black pt-1">
            ผู้รับเงิน For and on behalf of ARTIVERGES NEXT Co., Ltd.
          </div>
          <div className="mt-2 flex justify-between px-2">
            <span>Date {shortDate(issued)}</span>
            <span>Authorized Signatory</span>
          </div>
        </div>
      </div>
    </div>
  );
}
