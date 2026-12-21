import Image from "next/image";
import Link from "next/link";

import type { BoqFlatDoc } from "@/lib/boq/repository";
import type { CompanyProfile } from "@/lib/company";
import { PrintButton } from "@/components/boq/PrintButton";
import { computeQuote, round2 } from "@/lib/boq/quote-math";
import {
  amountInWords,
  defaultSchedule,
  milestoneLabel,
  quoteLabels,
  signatoryTitle,
  type QuoteLang,
} from "@/lib/boq/quote-lang";

const INK = "#0b5394";
const RULE = "#c2cedd";
const MUTED = "#5b6775";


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

/** Month named in English, where 8/12/2026 can be read as August. */
const namedDateEn = (d: Date) =>
  d.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

/** ไทย / English, on screen only. */
function LangSwitch({ lang }: { lang: QuoteLang }) {
  const item = (value: QuoteLang, label: string) => (
    <Link
      href={`?lang=${value}`}
      replace
      aria-current={lang === value ? "true" : undefined}
      className={`inline-flex h-9 items-center px-3 text-body-sm font-medium ${
        lang === value
          ? "bg-primary-600 text-white"
          : "bg-white text-text-primary hover:bg-[#faf8f3]"
      }`}
    >
      {label}
    </Link>
  );
  return (
    <div className="flex overflow-hidden rounded-sm border border-[#e2ddd0]">
      {item("th", "ไทย")}
      {item("en", "English")}
    </div>
  );
}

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
export function BoqPrintDocument({
  doc,
  company,
  lang = "th",
}: {
  doc: BoqFlatDoc;
  company: CompanyProfile;
  lang?: QuoteLang;
}) {
  const t = quoteLabels(lang);
  const en = lang === "en";
  // The Thai record is the fallback: a blank letterhead is the worse failure.
  const companyName = (en && company.nameEn) || company.nameTh;
  const companyAddress =
    en && company.addressEn.length > 0 ? company.addressEn : company.addressTh;
  const issued = doc.docDate ? new Date(doc.docDate) : new Date();
  const client = doc.clientName ?? "";
  const schedule = doc.milestones.length > 0 ? doc.milestones : defaultSchedule(lang);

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
        <div className="quo-sheet" lang={lang}>
          <div className="mb-3 flex justify-end gap-2 print:hidden">
            <LangSwitch lang={lang} />
            <PrintButton />
          </div>

          {/* Letterhead */}
          <header
            className="flex items-start justify-between gap-6 border-b-2 pb-2.5"
            style={{ borderColor: INK }}
          >
            <Image
              src={company.logoUrl}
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
                {companyName}
              </div>
              <div>{company.taxId}</div>
              {companyAddress.map((line) => (
                <div key={line}>{line}</div>
              ))}
              <div>
                {company.phone} &nbsp;·&nbsp; {company.email}
              </div>
            </div>
          </header>

          {/* Title */}
          <div className="py-2.5 text-center">
            <h1
              className="text-[17pt] font-bold leading-tight"
              style={{ color: INK }}
            >
              {t.title}
            </h1>
            {t.titleSub && (
              <div
                className="mt-0.5 text-[8.5pt] font-semibold uppercase tracking-[0.3em]"
                style={{ color: MUTED }}
              >
                {t.titleSub}
              </div>
            )}
          </div>

          {/* Parties */}
          <section
            className="grid grid-cols-[minmax(0,1fr)_60mm] gap-x-7 gap-y-1.5 rounded border px-3.5 py-2.5"
            style={{ borderColor: RULE }}
          >
            <Field label={t.client} value={client || " "} />
            <Field label={t.docNo} value={doc.docNo ?? doc.nextDocNo} />
            <Field label={t.address} value={doc.clientAddress ?? " "} />
            <Field label={t.date} value={en ? namedDateEn(issued) : docDateDigits(issued)} />
            <Field label={t.taxId} value={doc.clientTaxId ?? " "} />
            <div className="flex min-w-0 items-center gap-3 whitespace-nowrap text-[8.5pt]">
              <span className="flex items-center gap-1.5">
                <span
                  className="flex h-[10px] w-[10px] items-center justify-center border text-[7pt] font-bold leading-none"
                  style={{ borderColor: INK, color: INK }}
                >
                  ✕
                </span>
                {t.headOffice}
              </span>
              <span className="flex items-center gap-1.5">
                <span
                  className="h-[10px] w-[10px] border"
                  style={{ borderColor: RULE }}
                />
                {t.branch}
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
                <th className="w-[11mm] px-1.5 py-1.5 text-center">{t.no}</th>
                <th className="w-[24mm] px-1.5 py-1.5 text-left">{t.itemCode}</th>
                <th className="px-2.5 py-1.5 text-left">{t.description}</th>
                <th className="w-[15mm] px-1.5 py-1.5 text-right">{t.quantity}</th>
                <th className="w-[15mm] px-1.5 py-1.5 text-center">{t.unit}</th>
                <th className="w-[24mm] px-1.5 py-1.5 text-right">{t.unitPrice}</th>
                <th className="w-[26mm] px-2.5 py-1.5 text-right">{t.amount}</th>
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
                {t.inWords}
              </div>
              <div
                className="mt-1 text-[10pt] font-semibold"
                style={{ color: INK }}
              >
                {amountInWords(quote.grandTotal, lang)}
              </div>
            </div>

            <table className="w-full border-collapse text-[9pt]">
              <tbody>
                <TotalRow
                  label={t.subtotal}
                  sub={t.subtotalSub}
                  value={money(quote.subtotal)}
                />
                {doc.feeEnabled && (
                  <TotalRow
                    label={t.fee}
                    sub={t.feeSub}
                    rate="10%"
                    value={money(quote.fee)}
                  />
                )}
                <TotalRow
                  label={t.vat}
                  sub={t.vatSub}
                  rate={doc.vatEnabled ? "7%" : "—"}
                  value={money(quote.vat)}
                />
                <tr className="border-t-2" style={{ borderColor: INK }}>
                  <td className="px-2.5 pt-2 font-bold" style={{ color: INK }}>
                    {t.grandTotal}
                    <span
                      className="ml-1.5 text-[7.5pt] font-normal"
                      style={{ color: MUTED }}
                    >
                      {t.grandTotalSub}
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
              {t.paymentChannel}
            </div>
            <div className="tabular-nums">{company.bankLine}</div>
          </div>

          {/* Instalments */}
          <div className="no-split mt-3">
            <div
              className="text-[8.5pt] font-semibold"
              style={{ color: INK }}
            >
              {t.schedule}
            </div>
            <table className="mt-1 w-full border-collapse text-[8.5pt]">
              <tbody>
                {schedule.map((s, i) => (
                  <tr key={i} className="border-b" style={{ borderColor: RULE }}>
                    <td className="w-[20mm] py-1 pr-2">
                      {milestoneLabel(s.label, lang)}
                    </td>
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
                {t.terms}
              </div>
              <p className="whitespace-pre-line" style={{ color: MUTED }}>
                {doc.terms}
              </p>
            </div>
          )}

          {/* Sign-off */}
          <div className="no-split mt-6 grid grid-cols-2 gap-14 text-[8.5pt]">
            <div>
              <div style={{ color: MUTED }}>{t.approvedBy}</div>
              <div className="h-[16mm]" />
              <div
                className="border-t pt-1.5 text-center"
                style={{ borderColor: RULE }}
              >
                <div style={{ color: MUTED }}>{t.customer}</div>
                <div className="mt-1" style={{ color: MUTED }}>
                  {t.date} ............................
                </div>
              </div>
            </div>
            <div>
              <div style={{ color: MUTED }}>{t.onBehalfOf} {companyName}</div>
              <div className="flex h-[16mm] items-end justify-center overflow-hidden">
                <Image
                  src={company.signatureUrl}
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
                  ( {doc.proposerName || company.authorisedName} )
                </div>
                <div className="mt-0.5" style={{ color: MUTED }}>
                  {signatoryTitle(company.authorisedTitle, lang)}
                </div>
                <div className="mt-1" style={{ color: MUTED }}>
                  {t.date} {en ? namedDateEn(issued) : slashDate(issued)}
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
