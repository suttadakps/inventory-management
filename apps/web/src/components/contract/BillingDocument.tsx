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
  /** The line amount, before VAT. */
  net: number;
  /** The VAT on it; 0 when the work is not taxed. */
  vat: number;
  /** 7, or 0 when the amount carries no VAT. */
  vatRate: number;
};

const INK = "#0b5394";
const RULE = "#c2cedd";
const MUTED = "#5b6775";

const COMPANY_ADDRESS_EN = [
  "23/71 Baan Phisan Pracha Uthit Village, Liap Thang Duan Road,",
  "Thung Khru Subdistrict, Thung Khru District, Bangkok 10140, Thailand.",
];
const COMPANY_PHONE = "0943419222";
const COMPANY_EMAIL = "Artivergesnext@gmail.com";
/** Who signs for the company — printed under both sign-off rules. */
const AUTHORISED_NAME = "Suttada Keawchampasi";

const money = (n: number) =>
  n.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const shortDate = (d: Date) =>
  `${d.getDate()}/${d.getMonth() + 1}/${String(d.getFullYear()).slice(2)}`;

const longDate = (d: Date) =>
  `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`;

/**
 * A labelled value on a hairline rule.
 *
 * min-w-0 on the row matters: a grid item sizes to its content by default,
 * so a long client address would widen the left column and shove No. and
 * Date off the edge of the paper. The value wraps rather than truncating —
 * an address clipped mid-way is worse than one on two lines.
 */
function Field({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex min-w-0 items-baseline gap-2">
      <span
        className="w-[56px] shrink-0 text-[8pt] uppercase tracking-wide"
        style={{ color: MUTED }}
      >
        {label}
      </span>
      <span
        className="min-w-0 flex-1 break-words border-b border-dotted pb-[1px] font-medium"
        style={{ borderColor: RULE, color: INK }}
      >
        {value}
      </span>
    </div>
  );
}

/**
 * The company's ใบเสร็จรับเงิน / ใบกำกับภาษี on a single A4 page.
 *
 * Two constraints shape the layout. It must fit one page — the sheet is a
 * flex column of exactly the printable height, with the sign-off pushed to
 * the foot, so nothing can spill onto a second sheet. And it must survive
 * printing with backgrounds turned off, which is the default in Safari: the
 * emphasis is carried by rules and weight, never by a fill with light text
 * on it, so the page reads the same either way.
 */
export function BillingDocument({ data }: { data: BillingDocData }) {
  const issued = new Date(data.date);
  const rate = data.vatRate || 0;
  const net = data.net;
  const vat = data.vat;
  const gross = Math.round((net + vat) * 100) / 100;

  return (
    <>
      <style>{`
        @page { size: A4 portrait; margin: 12mm; }
        .billing-sheet { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        /* On a window too narrow for a full A4, shrink the sheet rather than
           let it run off the side. zoom reflows the box, so the grey margin
           around it stays correct — a transform would leave a gap. */
        @media screen and (max-width: 900px) { .billing-sheet { zoom: 0.8; } }
        @media screen and (max-width: 740px) { .billing-sheet { zoom: 0.62; } }
        @media screen and (max-width: 560px) { .billing-sheet { zoom: 0.46; } }
        @media print {
          html, body { background: #fff !important; margin: 0 !important; padding: 0 !important; }
          /* Nothing here may carry a height of its own. @page already fixes
             the paper; a sheet sized to the full printable area, a 100vh
             minimum or a stray padding each add up to a second sheet. Let
             the content set its own height and it cannot overflow — it runs
             to about two thirds of a page. */
          .billing-shell {
            display: block !important;
            min-height: 0 !important;
            height: auto !important;
            margin: 0 !important;
            padding: 0 !important;
            background: #fff !important;
            overflow: visible !important;
          }
          .billing-sheet {
            width: auto !important;
            min-height: 0 !important;
            height: auto !important;
            margin: 0 !important;
            padding: 0 !important;
            overflow: visible !important;
            box-shadow: none !important;
          }
        }
      `}</style>

      {/* overflow-auto rather than clipping: a window narrower than the
          sheet should scroll to the rest of it, not cut it off. */}
      <div className="billing-shell flex min-h-screen justify-center overflow-auto bg-[#eceae4] py-6">
        <div
          className="billing-sheet flex h-[297mm] w-[210mm] flex-col bg-white p-[12mm] text-[9.5pt] leading-normal text-[#1f2933]"
          style={{
            fontFamily: "Leelawadee, 'Leelawadee UI', Tahoma, sans-serif",
            boxShadow: "0 2px 12px rgba(0,0,0,.12)",
          }}
        >
          <div className="mb-3 flex justify-end print:hidden">
            <PrintButton />
          </div>

          {/* Letterhead */}
          <header
            className="flex items-start justify-between gap-6 border-b-2 pb-2.5"
            style={{ borderColor: INK }}
          >
            <Image
              src="/artiverges-next-logo.png"
              alt="ARTIVERGES NEXT"
              width={620}
              height={154}
              priority
              style={{ width: "50mm", height: "auto" }}
            />
            <div
              className="text-right text-[8pt] leading-[1.4]"
              style={{ color: MUTED }}
            >
              <div
                className="text-[10.5pt] font-bold leading-tight"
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
          <div className="py-3.5 text-center">
            <h1
              className="text-[17pt] font-bold leading-tight"
              style={{ color: INK }}
            >
              ใบเสร็จรับเงิน / ใบกำกับภาษี
            </h1>
            <div
              className="mt-0.5 text-[8.5pt] font-semibold uppercase tracking-[0.3em]"
              style={{ color: MUTED }}
            >
              Receipt / Tax Invoice
            </div>
          </div>

          {/* Parties */}
          <section
            className="grid grid-cols-[minmax(0,1fr)_56mm] gap-x-7 gap-y-1.5 rounded border px-3.5 py-2.5"
            style={{ borderColor: RULE }}
          >
            <Field label="Name" value={data.buyerName} />
            <Field label="No." value={data.docNo} />
            <Field label="Address" value={data.buyerAddress ?? " "} />
            <Field label="Date" value={shortDate(issued)} />
            <Field label="Tax ID" value={data.buyerTaxId ?? " "} />
            <div className="flex min-w-0 items-center gap-3 whitespace-nowrap text-[8.5pt]">
              <span className="flex items-center gap-1.5">
                <span
                  className="flex h-[10px] w-[10px] items-center justify-center border text-[7pt] font-bold leading-none"
                  style={{ borderColor: INK, color: INK }}
                >
                  ✕
                </span>
                Head Office
              </span>
              <span className="flex items-center gap-1.5">
                <span
                  className="h-[10px] w-[10px] border"
                  style={{ borderColor: RULE }}
                />
                Branch No.
              </span>
            </div>
          </section>

          {/* Items. Rules carry the structure, so nothing depends on a fill. */}
          <table className="mt-3.5 w-full border-collapse text-[9pt]">
            <thead>
              <tr
                className="border-y-2 text-[8.5pt] font-semibold uppercase tracking-wide"
                style={{ borderColor: INK, color: INK }}
              >
                <th className="w-[10mm] px-1.5 py-1.5 text-center">No.</th>
                <th className="w-[19mm] px-1.5 py-1.5 text-center">
                  Item Code
                </th>
                <th className="px-2.5 py-1.5 text-left">Description</th>
                <th className="w-[17mm] px-1.5 py-1.5 text-center">Quantity</th>
                <th className="w-[13mm] px-1.5 py-1.5 text-center">Unit</th>
                <th className="w-[25mm] px-1.5 py-1.5 text-right">
                  Unit Price
                </th>
                <th className="w-[27mm] px-2.5 py-1.5 text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-b" style={{ borderColor: RULE }}>
                <td className="px-1.5 py-1.5 text-center align-top">1</td>
                <td className="px-1.5 py-1.5 text-center align-top">
                  P{String(Math.max(1, data.installment)).padStart(2, "0")}
                </td>
                <td className="px-2.5 py-1.5 align-top">{data.detail}</td>
                <td className="px-1.5 py-1.5 text-center align-top">1</td>
                <td className="px-1.5 py-1.5 text-center align-top">LS.</td>
                <td className="px-1.5 py-1.5 text-right align-top tabular-nums">
                  {money(net)}
                </td>
                <td className="px-2.5 py-1.5 text-right align-top tabular-nums">
                  {money(net)}
                </td>
              </tr>
              {Array.from({ length: 5 }).map((_, i) => (
                <tr key={i} className="border-b" style={{ borderColor: RULE }}>
                  <td className="px-1.5 py-1.5">&nbsp;</td>
                  <td /> <td /> <td /> <td /> <td /> <td />
                </tr>
              ))}
            </tbody>
          </table>

          {/* Totals */}
          <div className="mt-3.5 grid grid-cols-[1fr_76mm] gap-4">
            <div
              className="rounded border px-3.5 py-2.5"
              style={{ borderColor: RULE }}
            >
              <div
                className="text-[8pt] uppercase tracking-wide"
                style={{ color: MUTED }}
              >
                จำนวนเงินเป็นตัวอักษร
              </div>
              <div
                className="mt-1 text-[10pt] font-semibold"
                style={{ color: INK }}
              >
                {bahtText(gross)}
              </div>
            </div>

            <table className="w-full border-collapse text-[9pt]">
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
                <tr className="border-t-2" style={{ borderColor: INK }}>
                  <td
                    className="px-2.5 pt-2 font-bold"
                    style={{ color: INK }}
                  >
                    ยอดเงินสุทธิ
                    <span
                      className="ml-1.5 text-[7.5pt] font-normal"
                      style={{ color: MUTED }}
                    >
                      GRAND TOTAL
                    </span>
                  </td>
                  <td className="px-1 pt-2" />
                  <td
                    className="px-2.5 pt-2 text-right text-[12pt] font-bold tabular-nums"
                    style={{ color: INK }}
                  >
                    {money(gross)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Sign-off, pinned to the foot of the page. */}
          {/* mt-auto pins this to the foot of the A4 preview on screen; in
              print the sheet has no fixed height, so a plain gap sets it. */}
          <div className="mt-auto grid grid-cols-2 gap-14 pt-6 text-[9pt] print:mt-0 print:pt-16">
            <SignOff heading="ผู้รับเงิน" caption={`Date ${longDate(issued)}`} />
            <SignOff
              heading="For and on behalf of ARTIVERGES NEXT Co., Ltd."
              caption="Authorized Signatory"
            />
          </div>
        </div>
      </div>
    </>
  );
}

/**
 * One signature column. The same signature serves both rules — the person
 * receiving the money and the one signing for the company are the same, as
 * they are on the sheets the office already issues.
 */
function SignOff({
  heading,
  caption,
}: {
  heading: string;
  caption: string;
}) {
  return (
    <div>
      <div style={{ color: MUTED }}>{heading}</div>
      {/* Height-constrained so the scan can never run over the rule. */}
      <div className="flex h-[20mm] items-end justify-center overflow-hidden">
        <Image
          src="/authorized-signature.jpg"
          alt=""
          width={655}
          height={425}
          className="mix-blend-multiply"
          style={{ height: "17mm", width: "auto" }}
        />
      </div>
      <div
        className="border-t pt-1.5 text-center"
        style={{ borderColor: RULE }}
      >
        <div className="font-medium text-[#1f2933]">
          ( {AUTHORISED_NAME} )
        </div>
        <div className="mt-0.5 text-[8.5pt]" style={{ color: MUTED }}>
          {caption}
        </div>
      </div>
    </div>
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
      <td className="px-2.5 py-1.5">
        {label}
        <span className="ml-1.5 text-[7.5pt]" style={{ color: MUTED }}>
          {sub}
        </span>
      </td>
      <td
        className="px-1 py-1.5 text-center text-[8pt]"
        style={{ color: MUTED }}
      >
        {rate ?? ""}
      </td>
      <td className="px-2.5 py-1.5 text-right tabular-nums">{value}</td>
    </tr>
  );
}
