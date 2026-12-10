import Image from "next/image";

import type { BoqFlatDoc, BoqMilestone } from "@/lib/boq/repository";
import { bahtText } from "@/lib/wht/bahtText";
import { COMPANY_TAX_ID } from "@/lib/company";
import { PrintButton } from "@/components/boq/PrintButton";
import { computeQuote, round2 } from "@/lib/boq/quote-math";

/** The schedule the template proposes when the BOQ names none of its own. */
const DEFAULT_SCHEDULE: BoqMilestone[] = [
  {
    label: "งวดที่ 1",
    percent: 40,
    note: "ชำระก่อนเริ่มงาน เพื่อจัดซื้อวัสดุหลักและเตรียมทีมงานเข้าดำเนินการ",
  },
  {
    label: "งวดที่ 2",
    percent: 30,
    note: "ชำระเมื่อส่งมอบงานแล้วเสร็จ 60% และตรวจรับงานเรียบร้อย",
  },
  {
    label: "งวดที่ 3",
    percent: 20,
    note: "ชำระเมื่อส่งมอบงานแล้วเสร็จ 80% และตรวจรับงานเรียบร้อย",
  },
  {
    label: "งวดที่ 4",
    percent: 10,
    note: "ชำระเมื่อส่งมอบงานแล้วเสร็จ 100% และตรวจรับงานเรียบร้อย",
  },
];

const INK = "#0b5394";
const RULE = "#c2cedd";
const MUTED = "#5b6775";

/** The letterhead, as the template's own header block spells it. */
const COMPANY_ADDRESS_TH = [
  "23/71 หมู่บ้าน บ้านพิศาล ประชาอุทิศ",
  "ถนนเลียบทางด่วน แขวงทุ่งครุ เขตทุ่งครุ",
  "กรุงเทพมหานคร 10140",
];
const COMPANY_PHONE = "0943419222";
const COMPANY_EMAIL = "Suttada@artivergesnext.com";
const BANK_LINE =
  "234-8-609389 ธนาคารกสิกรไทย บริษัทอาร์ติเวอร์จ เน๊กส์ จำกัด";
const COMPANY_NAME_TH = "บริษัท อาร์ติเวอร์จ เน๊กส์ จำกัด";

const money = (n: number) =>
  n.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

/** The template writes dates as one run of digits: 08122026. */
const docDateDigits = (d: Date) =>
  `${String(d.getDate()).padStart(2, "0")}${String(d.getMonth() + 1).padStart(
    2,
    "0"
  )}${d.getFullYear()}`;

const slashDate = (d: Date) =>
  `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`;

/** A labelled value on a hairline rule. */
function Field({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex min-w-0 items-baseline gap-2">
      {/* 32mm because the longest label on this form is the full
          เลขประจำตัวผู้เสียภาษี; anything narrower wraps it. */}
      <span
        className="w-[32mm] shrink-0 text-[7.5pt]"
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
 * The company's ใบเสนอราคา / QUOTATION, following their own ARN BOQ template.
 *
 * Built like the receipt it sits beside: print geometry is the base case and
 * the on-screen A4 sheet is the @media screen override, so what the printer
 * gets never depends on a screen rule being beaten. Unlike the receipt this
 * one may legitimately run to several pages — a BOQ can carry a hundred
 * lines — so the table head repeats and the blocks that must not be split
 * are marked rather than the page being forced to one sheet.
 */
export function BoqPrintDocument({ doc }: { doc: BoqFlatDoc }) {
  const issued = doc.docDate ? new Date(doc.docDate) : new Date();
  const client = doc.clientName || doc.project?.clientName || "";
  const schedule = doc.milestones.length > 0 ? doc.milestones : DEFAULT_SCHEDULE;

  // When the 3% is being covered, the client sees it folded into each line
  // price rather than added at the bottom — so quote the effective prices.
  const quote = computeQuote(doc.lines, {
    vatEnabled: doc.vatEnabled,
    whtEnabled: doc.whtEnabled,
    feeEnabled: doc.feeEnabled,
  });
  const rows = doc.lines.map((l, i) => ({
    ...l,
    unitPrice: quote.lines[i]?.unitPrice ?? l.unitPrice,
    amount: quote.lines[i]?.amount ?? round2(l.quantity * l.unitPrice),
  }));

  return (
    <>
      <style>{`
        @page { size: A4 portrait; margin: 12mm; }
        .quo-shell { display: block; background: #fff; }
        .quo-sheet {
          width: 186mm;
          margin: 0 auto;
          padding: 0;
          background: #fff;
          color: #1f2933;
          font-family: Leelawadee, 'Leelawadee UI', Tahoma, sans-serif;
          font-size: 9pt;
          line-height: 1.35;
          -webkit-print-color-adjust: exact;
          print-color-adjust: exact;
        }
        .quo-sheet .no-split {
          break-inside: avoid;
          page-break-inside: avoid;
        }
        .quo-sheet thead { display: table-header-group; }
        .quo-sheet tr { break-inside: avoid; page-break-inside: avoid; }
        @media screen {
          .quo-shell {
            background: #eceae4;
            padding: 24px 16px;
            min-height: 100vh;
            overflow: auto;
          }
          .quo-sheet {
            width: 210mm;
            min-height: 297mm;
            padding: 12mm;
            box-shadow: 0 2px 12px rgba(0,0,0,.12);
          }
          @media (max-width: 900px) { .quo-sheet { zoom: 0.8; } }
          @media (max-width: 740px) { .quo-sheet { zoom: 0.62; } }
          @media (max-width: 560px) { .quo-sheet { zoom: 0.46; } }
        }
      `}</style>

      <div className="quo-shell">
        <div className="quo-sheet">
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
                {COMPANY_NAME_TH}
              </div>
              <div>{COMPANY_TAX_ID}</div>
              {COMPANY_ADDRESS_TH.map((line) => (
                <div key={line}>{line}</div>
              ))}
              <div>
                {COMPANY_PHONE} &nbsp;·&nbsp; {COMPANY_EMAIL}
              </div>
            </div>
          </header>

          {/* Title */}
          <div className="py-2.5 text-center">
            <h1
              className="text-[17pt] font-bold leading-tight"
              style={{ color: INK }}
            >
              ใบเสนอราคา
            </h1>
            <div
              className="mt-0.5 text-[8.5pt] font-semibold uppercase tracking-[0.3em]"
              style={{ color: MUTED }}
            >
              Quotation
            </div>
          </div>

          {/* Parties */}
          <section
            className="grid grid-cols-[minmax(0,1fr)_60mm] gap-x-7 gap-y-1.5 rounded border px-3.5 py-2.5"
            style={{ borderColor: RULE }}
          >
            <Field label="ชื่อลูกค้า" value={client || " "} />
            <Field label="เลขที่" value={doc.docNo ?? doc.nextDocNo} />
            <Field label="ที่อยู่" value={doc.clientAddress ?? " "} />
            <Field label="วันที่" value={docDateDigits(issued)} />
            <Field label="เลขประจำตัวผู้เสียภาษี" value={doc.clientTaxId ?? " "} />
            <div className="flex min-w-0 items-center gap-3 whitespace-nowrap text-[8.5pt]">
              <span className="flex items-center gap-1.5">
                <span
                  className="flex h-[10px] w-[10px] items-center justify-center border text-[7pt] font-bold leading-none"
                  style={{ borderColor: INK, color: INK }}
                >
                  ✕
                </span>
                สำนักงานใหญ่
              </span>
              <span className="flex items-center gap-1.5">
                <span
                  className="h-[10px] w-[10px] border"
                  style={{ borderColor: RULE }}
                />
                สาขาที่
              </span>
            </div>
          </section>

          {/* Items. Rules carry the structure, so nothing depends on a fill
              surviving a printer with backgrounds switched off. */}
          <table className="mt-3.5 w-full border-collapse text-[8.5pt]">
            <thead>
              <tr
                className="border-y-2 text-[8.5pt] font-semibold"
                style={{ borderColor: INK, color: INK }}
              >
                <th className="w-[11mm] px-1.5 py-1.5 text-center">ลำดับ</th>
                <th className="w-[24mm] px-1.5 py-1.5 text-left">รหัสรายการ</th>
                <th className="px-2.5 py-1.5 text-left">รายละเอียด</th>
                <th className="w-[15mm] px-1.5 py-1.5 text-right">จำนวน</th>
                <th className="w-[15mm] px-1.5 py-1.5 text-center">หน่วย</th>
                <th className="w-[24mm] px-1.5 py-1.5 text-right">ราคา/หน่วย</th>
                <th className="w-[26mm] px-2.5 py-1.5 text-right">จำนวนเงิน</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && (
                <tr className="border-b" style={{ borderColor: RULE }}>
                  <td className="px-1.5 py-2 text-center" colSpan={7}>
                    &nbsp;
                  </td>
                </tr>
              )}
              {rows.map((l, idx) => (
                <tr key={l.id} className="border-b" style={{ borderColor: RULE }}>
                  <td className="px-1.5 py-1.5 text-center align-top">
                    {idx + 1}
                  </td>
                  <td className="px-1.5 py-1.5 align-top">
                    {l.sectionLabel || ""}
                  </td>
                  <td className="px-2.5 py-1.5 align-top">
                    {l.description || ""}
                    {l.size ? (
                      <span style={{ color: MUTED }}> ({l.size})</span>
                    ) : null}
                  </td>
                  <td className="px-1.5 py-1.5 text-right align-top tabular-nums">
                    {l.quantity}
                  </td>
                  <td className="px-1.5 py-1.5 text-center align-top">
                    {l.unit || ""}
                  </td>
                  <td className="px-1.5 py-1.5 text-right align-top tabular-nums">
                    {money(l.unitPrice)}
                  </td>
                  <td className="px-2.5 py-1.5 text-right align-top tabular-nums">
                    {money(l.amount)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Totals */}
          <div className="no-split mt-3.5 grid grid-cols-[1fr_76mm] gap-4">
            <div
              className="rounded border px-3.5 py-2.5"
              style={{ borderColor: RULE }}
            >
              <div className="text-[8pt]" style={{ color: MUTED }}>
                ตัวอักษร
              </div>
              <div
                className="mt-1 text-[10pt] font-semibold"
                style={{ color: INK }}
              >
                {bahtText(quote.grandTotal)}
              </div>
            </div>

            <table className="w-full border-collapse text-[9pt]">
              <tbody>
                <TotalRow
                  label="รวมก่อน VAT"
                  sub="SUBTOTAL"
                  value={money(quote.subtotal)}
                />
                {doc.feeEnabled && (
                  <TotalRow
                    label="ค่าดำเนินการ"
                    sub="OPERATION FEE"
                    rate="10%"
                    value={money(quote.fee)}
                  />
                )}
                <TotalRow
                  label="ภาษีมูลค่าเพิ่ม"
                  sub="VAT"
                  rate={doc.vatEnabled ? "7%" : "—"}
                  value={money(quote.vat)}
                />
                <tr className="border-t-2" style={{ borderColor: INK }}>
                  <td className="px-2.5 pt-2 font-bold" style={{ color: INK }}>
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
                    {money(quote.grandTotal)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Payment channel */}
          <div className="no-split mt-4 text-[8.5pt]">
            <div className="font-semibold" style={{ color: INK }}>
              ช่องทางชำระ
            </div>
            <div className="tabular-nums">{BANK_LINE}</div>
          </div>

          {/* Instalments */}
          <div className="no-split mt-3">
            <div
              className="text-[8.5pt] font-semibold"
              style={{ color: INK }}
            >
              งวดการชำระ
            </div>
            <table className="mt-1 w-full border-collapse text-[8.5pt]">
              <tbody>
                {schedule.map((s, i) => (
                  <tr key={i} className="border-b" style={{ borderColor: RULE }}>
                    <td className="w-[20mm] py-1 pr-2">{s.label}</td>
                    <td className="w-[14mm] py-1 pr-2 text-right tabular-nums">
                      {s.percent}%
                    </td>
                    <td className="w-[26mm] py-1 pr-3 text-right tabular-nums">
                      {money(round2((quote.grandTotal * s.percent) / 100))}
                    </td>
                    <td className="py-1" style={{ color: MUTED }}>
                      {s.note ?? ""}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {doc.terms && doc.terms.trim() !== "" && (
            <div className="no-split mt-3 text-[8.5pt]">
              <div className="font-semibold" style={{ color: INK }}>
                เงื่อนไขเพิ่มเติม
              </div>
              <p className="whitespace-pre-line" style={{ color: MUTED }}>
                {doc.terms}
              </p>
            </div>
          )}

          {/* Sign-off */}
          <div className="no-split mt-6 grid grid-cols-2 gap-14 text-[8.5pt]">
            <div>
              <div style={{ color: MUTED }}>APPROVED BY</div>
              <div className="h-[16mm]" />
              <div
                className="border-t pt-1.5 text-center"
                style={{ borderColor: RULE }}
              >
                <div style={{ color: MUTED }}>ผู้ว่าจ้าง</div>
                <div className="mt-1" style={{ color: MUTED }}>
                  วันที่ ............................
                </div>
              </div>
            </div>
            <div>
              <div style={{ color: MUTED }}>ในนาม {COMPANY_NAME_TH}</div>
              <div className="flex h-[16mm] items-end justify-center overflow-hidden">
                <Image
                  src="/authorized-signature.jpg"
                  alt=""
                  width={655}
                  height={425}
                  className="mix-blend-multiply"
                  style={{ height: "14mm", width: "auto" }}
                />
              </div>
              <div
                className="border-t pt-1.5 text-center"
                style={{ borderColor: RULE }}
              >
                <div className="font-medium">
                  ( {doc.proposerName || "Suttada Keawchampasi"} )
                </div>
                <div className="mt-0.5" style={{ color: MUTED }}>
                  ผู้มีอำนาจลงนาม
                </div>
                <div className="mt-1" style={{ color: MUTED }}>
                  วันที่ {slashDate(issued)}
                </div>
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
