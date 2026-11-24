import Image from "next/image";

import { bahtText } from "@/lib/wht/bahtText";
import { COMPANY_TAX_ID } from "@/lib/company";
import { PrintButton } from "@/components/boq/PrintButton";

/**
 * Everything the form prints, flattened. Kept free of any one module's DTO so
 * both a contract milestone and a project payment can raise the same document.
 */
export type BillingDocData = {
  /** The number printed in the No. box. */
  docNo: string;
  /** Issue date, ISO. */
  date: string;
  buyerName: string;
  buyerTaxId: string | null;
  buyerAddress: string | null;
  /** 1-based instalment number, used for the item code. */
  installment: number;
  /** The line description. */
  detail: string;
  /** What the client owes in total — VAT included. */
  gross: number;
  /** 7, or 0 when the amount carries no VAT. */
  vatRate: number;
};

const INK = "#0b5394";
const RULE = "#c9d6e6";

const COMPANY_ADDRESS_EN = [
  "23/71 Baan Phisan Pracha Uthit Village, Liap Thang Duan Road,",
  "Thung Khru Subdistrict, Thung Khru District, Bangkok 10140, Thailand.",
];
const COMPANY_PHONE = "0943419222";
const COMPANY_EMAIL = "Artivergesnext@gmail.com";

const money = (n: number) =>
  n.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const shortDate = (d: Date) =>
  `${d.getDate()}/${d.getMonth() + 1}/${String(d.getFullYear()).slice(2)}`;

const longDate = (d: Date) =>
  `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`;

/** Label above a value on a hairline rule — the sheet's field, tidied up. */
function Field({
  label,
  value,
}: {
  label: string;
  value: React.ReactNode;
}) {
  return (
    <div className="flex items-baseline gap-2">
      <span className="w-[58px] shrink-0 text-[8.5pt] uppercase tracking-wide text-[#6b7785]">
        {label}
      </span>
      <span
        className="min-w-0 flex-1 border-b border-dotted pb-[1px] font-medium"
        style={{ borderColor: RULE, color: INK }}
      >
        {value}
      </span>
    </div>
  );
}

/**
 * The company's ใบเสร็จรับเงิน / ใบกำกับภาษี, sized for A4.
 *
 * Every field the office's spreadsheet carries is here — the letterhead, the
 * Name / Address / Tax ID block, Head Office / Branch, the item table, the
 * baht text, and the five-row totals panel down to OPERATION FEE — but set
 * on a proper A4 page rather than a screenshot of a grid.
 *
 * The amount is VAT-inclusive: a contract's value comes from the quotation
 * total, which already carries its tax. The line is therefore shown net and
 * the VAT backed out, so GRAND TOTAL is what the client actually owes.
 */
export function BillingDocument({ data }: { data: BillingDocData }) {
  const issued = new Date(data.date);
  const rate = data.vatRate || 0;
  const gross = data.gross;
  const net =
    rate > 0 ? Math.round((gross / (1 + rate / 100)) * 100) / 100 : gross;
  const vat = Math.round((gross - net) * 100) / 100;

  return (
    <>
      <style>{`
        @page { size: A4 portrait; margin: 12mm; }
        @media print {
          html, body { background: #fff; }
          .billing-sheet { width: auto; min-height: 0; box-shadow: none; margin: 0; padding: 0; }
        }
      `}</style>

      <div className="flex justify-center bg-[#f1efe9] py-6 print:bg-white print:py-0">
        <div
          /* A full A4 on screen; in print the @page margin supplies the
             padding instead, so the content box is 186mm either way. */
          className="billing-sheet min-h-[297mm] w-[210mm] bg-white p-[12mm] text-[10pt] leading-relaxed text-[#1f2933] shadow-2 print:shadow-none"
          style={{
            fontFamily: "Leelawadee, 'Leelawadee UI', Tahoma, sans-serif",
          }}
        >
          <div className="mb-4 flex justify-end print:hidden">
            <PrintButton />
          </div>

          {/* Letterhead */}
          <header
            className="flex items-start justify-between gap-6 border-b-2 pb-3"
            style={{ borderColor: INK }}
          >
            <Image
              src="/artiverges-next-logo.png"
              alt="ARTIVERGES NEXT"
              width={620}
              height={154}
              priority
              style={{ width: "54mm", height: "auto" }}
            />
            <div className="text-right text-[8.5pt] leading-[1.45] text-[#4a5560]">
              <div
                className="text-[11pt] font-bold leading-tight"
                style={{ color: INK }}
              >
                ARTIVERGES NEXT Co., Ltd.
              </div>
              <div>TAX ID : {COMPANY_TAX_ID}</div>
              {COMPANY_ADDRESS_EN.map((line) => (
                <div key={line}>{line}</div>
              ))}
              <div>
                Tel : {COMPANY_PHONE} &nbsp;·&nbsp; {COMPANY_EMAIL}
              </div>
            </div>
          </header>

          {/* Title */}
          <div className="py-5 text-center">
            <h1
              className="text-[19pt] font-bold leading-tight"
              style={{ color: INK }}
            >
              ใบเสร็จรับเงิน / ใบกำกับภาษี
            </h1>
            <div className="mt-0.5 text-[9.5pt] font-semibold uppercase tracking-[0.28em] text-[#6b7785]">
              Receipt / Tax Invoice
            </div>
          </div>

          {/* Parties */}
          <section
            className="grid grid-cols-[1fr_62mm] gap-x-8 gap-y-2 rounded border px-4 py-3"
            style={{ borderColor: RULE }}
          >
            <Field label="Name" value={data.buyerName} />
            <Field label="No." value={data.docNo} />
            <Field label="Address" value={data.buyerAddress ?? " "} />
            <Field label="Date" value={shortDate(issued)} />
            <Field label="Tax ID" value={data.buyerTaxId ?? " "} />
            <div className="flex items-baseline gap-4 text-[9pt]">
              <span className="flex items-center gap-1.5">
                <span
                  className="flex h-[11px] w-[11px] items-center justify-center border text-[8pt] font-bold leading-none"
                  style={{ borderColor: INK, color: INK }}
                >
                  ✕
                </span>
                Head Office
              </span>
              <span className="flex items-center gap-1.5">
                <span
                  className="h-[11px] w-[11px] border"
                  style={{ borderColor: RULE }}
                />
                Branch No.
              </span>
            </div>
          </section>

          {/* Items */}
          <table className="mt-4 w-full border-collapse text-[9.5pt]">
            <thead>
              <tr style={{ backgroundColor: INK, color: "#fff" }}>
                <th className="w-[11mm] px-2 py-2 text-center font-semibold">
                  No.
                </th>
                <th className="w-[20mm] px-2 py-2 text-center font-semibold">
                  Item Code
                </th>
                <th className="px-3 py-2 text-left font-semibold">
                  Description
                </th>
                <th className="w-[18mm] px-2 py-2 text-center font-semibold">
                  Quantity
                </th>
                <th className="w-[14mm] px-2 py-2 text-center font-semibold">
                  Unit
                </th>
                <th className="w-[26mm] px-2 py-2 text-right font-semibold">
                  Unit Price
                </th>
                <th className="w-[28mm] px-3 py-2 text-right font-semibold">
                  Amount
                </th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-b" style={{ borderColor: RULE }}>
                <td className="px-2 py-2 text-center align-top">1</td>
                <td className="px-2 py-2 text-center align-top">
                  P{String(Math.max(1, data.installment)).padStart(2, "0")}
                </td>
                <td className="px-3 py-2 align-top">{data.detail}</td>
                <td className="px-2 py-2 text-center align-top">1</td>
                <td className="px-2 py-2 text-center align-top">LS.</td>
                <td className="px-2 py-2 text-right align-top tabular-nums">
                  {money(net)}
                </td>
                <td className="px-3 py-2 text-right align-top tabular-nums">
                  {money(net)}
                </td>
              </tr>
              {/* Keeps the body the height of the filed original. */}
              {Array.from({ length: 8 }).map((_, i) => (
                <tr key={i} className="border-b" style={{ borderColor: RULE }}>
                  <td className="px-2 py-2">&nbsp;</td>
                  <td /> <td /> <td /> <td /> <td /> <td />
                </tr>
              ))}
            </tbody>
          </table>

          {/* Totals */}
          <div className="mt-4 grid grid-cols-[1fr_78mm] gap-4">
            <div
              className="rounded border px-4 py-3"
              style={{ borderColor: RULE, backgroundColor: "#f7f8fa" }}
            >
              <div className="text-[8.5pt] uppercase tracking-wide text-[#6b7785]">
                จำนวนเงินเป็นตัวอักษร
              </div>
              <div className="mt-1 font-semibold" style={{ color: INK }}>
                {bahtText(gross)}
              </div>
            </div>

            <table className="w-full border-collapse text-[9.5pt]">
              <tbody>
                <TotalRow label="รวมเงิน" sub="TOTAL AMOUNT" value={money(net)} />
                <TotalRow label="หัก เงินมัดจำ" sub="DEPOSIT" value="—" />
                <TotalRow
                  label="ค่าดำเนินการ"
                  sub="OPERATION FEE"
                  rate="10%"
                  value="0.00"
                />
                <TotalRow
                  label="ภาษีมูลค่าเพิ่ม"
                  sub="VAT"
                  rate={`${rate}%`}
                  value={money(vat)}
                />
                <tr style={{ backgroundColor: INK, color: "#fff" }}>
                  <td className="px-3 py-2 font-semibold">
                    ยอดเงินสุทธิ
                    <span className="ml-1.5 text-[8pt] font-normal opacity-80">
                      GRAND TOTAL
                    </span>
                  </td>
                  <td className="px-1 py-2 text-center text-[8.5pt]" />
                  <td className="px-3 py-2 text-right text-[11pt] font-bold tabular-nums">
                    {money(gross)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Sign-off */}
          <div className="mt-10 grid grid-cols-2 gap-12 text-[9.5pt]">
            <div>
              <div className="text-[#4a5560]">ผู้รับเงิน</div>
              <div className="h-[22mm]" />
              <div
                className="border-t pt-1.5 text-center text-[#4a5560]"
                style={{ borderColor: RULE }}
              >
                Date {longDate(issued)}
              </div>
            </div>
            <div>
              <div className="text-[#4a5560]">
                For and on behalf of ARTIVERGES NEXT Co., Ltd.
              </div>
              <div className="flex h-[22mm] items-end justify-center">
                <Image
                  src="/authorized-signature.jpg"
                  alt="Authorized signature"
                  width={655}
                  height={425}
                  // multiply drops the scan's white card onto the paper.
                  className="mix-blend-multiply"
                  style={{ width: "48mm", height: "auto" }}
                />
              </div>
              <div
                className="border-t pt-1.5 text-center text-[#4a5560]"
                style={{ borderColor: RULE }}
              >
                Authorized Signatory
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

function TotalRow({
  label,
  sub,
  rate,
  value,
}: {
  label: string;
  sub: string;
  rate?: string;
  value: string;
}) {
  return (
    <tr className="border-b" style={{ borderColor: RULE }}>
      <td className="px-3 py-1.5">
        {label}
        <span className="ml-1.5 text-[8pt] text-[#6b7785]">{sub}</span>
      </td>
      <td className="px-1 py-1.5 text-center text-[8.5pt] text-[#6b7785]">
        {rate ?? ""}
      </td>
      <td className="px-3 py-1.5 text-right tabular-nums">{value}</td>
    </tr>
  );
}
