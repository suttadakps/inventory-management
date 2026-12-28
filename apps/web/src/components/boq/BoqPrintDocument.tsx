import Image from "next/image";
import Link from "next/link";

import type { BoqFlatDoc } from "@/lib/boq/repository";
import { DEFAULT_SCHEDULE } from "@/lib/boq/payment-schedule";
import type { CompanyProfile } from "@/lib/company";
import type { PaymentOption } from "@/lib/payment-accounts";
import { PrintButton } from "@/components/boq/PrintButton";
import { computeQuote, round2 } from "@/lib/boq/quote-math";
import {
  amountInWords,
  milestoneIn,
  quoteLabels,
  type QuoteLang,
} from "@/lib/boq/quote-lang";

const money = (n: number) =>
  n.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const two = (n: number) => String(n).padStart(2, "0");

/** 20/12/26, as the form's header writes it. */
const shortDate = (d: Date) =>
  `${two(d.getDate())}/${two(d.getMonth() + 1)}/${two(d.getFullYear() % 100)}`;

/** 20/12/2026, as it is written beside a signature. */
const longDate = (d: Date) =>
  `${two(d.getDate())}/${two(d.getMonth() + 1)}/${d.getFullYear()}`;

/** Month named in English, where 8/12/2026 can be read as August. */
const namedDate = (d: Date) =>
  d.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

const itemCode = (n: number) => `P-${String(n).padStart(3, "0")}`;

/** รหัสรายการ as typed; a bare number or a blank becomes P-001, P-002… */
function codeFor(label: string, position: number): string {
  const typed = label.trim();
  if (typed === "") return itemCode(position);
  return /^\d+$/.test(typed) ? itemCode(Number(typed)) : typed;
}

/** What the grey band names the work. "BOQ v1" is a filing name, not a job. */
function jobTitle(doc: BoqFlatDoc): string {
  const title = doc.title?.trim() ?? "";
  const placeholder = title === "" || /^BOQ v\d+$/i.test(title);
  return placeholder ? (doc.project?.name ?? "") : title;
}

/**
 * Whether the variable parts may outgrow one sheet, in mm against the room the
 * fixed parts leave. WebKit ignores break-inside within a flex column, so a
 * sheet that will break has to be laid out as plain blocks instead.
 */
function runsOver(
  rows: PrintRow[],
  instalments: number,
  terms: string | null,
): boolean {
  const wrapped = (text: string, perLine: number) =>
    Math.max(1, Math.ceil(text.length / perLine));
  const rowHeight = rows.length > TIGHT_AFTER ? 6.5 : 8;
  const items = rows.reduce(
    (mm, r) =>
      mm + Math.max(rowHeight, wrapped(r.description + r.size, 38) * 4.1 + 1.5),
    0,
  );
  const termLines = terms?.trim()
    ? terms.split("\n").reduce((n, l) => n + wrapped(l, 110), 2)
    : 0;
  return items + instalments * 5 + termLines * 4.1 > 132;
}

/** More items than this and the rows close up to stay on one sheet. */
const TIGHT_AFTER = 14;

type PrintRow = {
  key: string;
  code: string;
  description: string;
  size: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  amount: number;
};

/**
 * The company's ใบเสนอราคา / QUOTATION, laid out as the form they send out of
 * their own spreadsheet: ruled item grid, grey job band, boxed totals.
 *
 * The item grid stretches so that a short quotation still fills its sheet; a
 * long one runs on to further pages (Safari 17 does not repeat the head).
 *
 * Sizing: Safari before 18.2 ignores @page margins. It prints inside 18pt
 * (6.35mm) and scales the page so its content spans that box, so the sheet is
 * made exactly that wide and @page asks other browsers for the same margin.
 * Any other width comes out enlarged and spills on to a second page.
 */
export function BoqPrintDocument({
  doc,
  company,
  lang = "th",
  payments,
  payKey,
}: {
  doc: BoqFlatDoc;
  company: CompanyProfile;
  lang?: QuoteLang;
  /** Accounts to choose from, the company's own first. */
  payments: [PaymentOption, ...PaymentOption[]];
  /** The one picked; anything unknown falls back to the company's. */
  payKey?: string;
}) {
  const t = quoteLabels(lang);
  const en = lang === "en";
  const payment = payments.find((p) => p.key === payKey) ?? payments[0];
  const hrefFor = (l: QuoteLang, pay: string) =>
    `?${new URLSearchParams({ lang: l, pay })}`;
  // The Thai record is the fallback: a blank letterhead is the worse failure.
  const companyName = (en && company.nameEn) || company.nameTh;
  const companyAddress =
    en && company.addressEn.length > 0 ? company.addressEn : company.addressTh;
  const issued = doc.docDate ? new Date(doc.docDate) : new Date();
  const schedule = (
    doc.milestones.length > 0 ? doc.milestones : DEFAULT_SCHEDULE
  ).map((m) => milestoneIn(m, lang));
  const band = jobTitle(doc);

  // When the 3% is being covered, the client sees it folded into each line
  // price rather than added at the bottom — so quote the effective prices.
  const quote = computeQuote(doc.lines, {
    vatEnabled: doc.vatEnabled,
    whtEnabled: doc.whtEnabled,
    feeEnabled: doc.feeEnabled,
  });
  const rows: PrintRow[] = doc.lines
    .map((l, i) => ({
      line: l,
      unitPrice: quote.lines[i]?.unitPrice ?? l.unitPrice,
      amount: quote.lines[i]?.amount ?? round2(l.quantity * l.unitPrice),
    }))
    // A row added in the editor and never filled in is not an item.
    .filter(
      ({ line, amount }) => line.description.trim() !== "" || amount !== 0,
    )
    .map(({ line, unitPrice, amount }, i) => ({
      key: line.id,
      code: codeFor(line.sectionLabel, i + 1),
      description: line.description,
      size: line.size,
      quantity: line.quantity,
      unit: line.unit,
      unitPrice,
      amount,
    }));
  // The form lists ค่าดำเนินการ as the last item, inside the pre-VAT total.
  if (doc.feeEnabled && quote.fee > 0) {
    rows.push({
      key: "fee",
      code: itemCode(rows.length + 1),
      description: t.fee,
      size: "",
      quantity: 1,
      unit: t.feeUnit,
      unitPrice: quote.fee,
      amount: quote.fee,
    });
  }

  const flows = runsOver(rows, schedule.length, doc.terms);

  return (
    <>
      <style>{`
        @page { size: A4 portrait; margin: 18pt; }
        @media print {
          html, body { background: #fff !important; min-height: 0 !important; }
        }
        .quo-shell { display: block; background: #fff; }
        .quo-sheet {
          box-sizing: border-box;
          width: 197.2mm;
          /* The printable box is 284.3mm tall. No bottom padding: on a sheet
             that only just fits, it would be pushed on to a blank page. */
          min-height: 279mm;
          margin: 0 auto;
          padding: 5mm 6mm 0;
          display: flex;
          flex-direction: column;
          background: #fff;
          color: #111;
          font-family: Leelawadee, 'Leelawadee UI', Tahoma, sans-serif;
          font-size: 8.5pt;
          line-height: 1.35;
          -webkit-print-color-adjust: exact;
          print-color-adjust: exact;
        }
        .quo-sheet.flows { display: block; }
        .quo-sheet .no-split, .quo-sheet tr {
          break-inside: avoid;
          page-break-inside: avoid;
        }
        .quo-sheet .ink { color: #0b5394; }
        .quo-sheet .num { text-align: right; font-variant-numeric: tabular-nums; }
        .quo-sheet .ctr { text-align: center; }

        /* No CSS grid on this sheet: WebKit misplaces grid rows when it
           paginates, dropping them half-way down the page. */
        .quo-sheet .party, .quo-sheet .split {
          width: 100%;
          table-layout: fixed;
          border-collapse: separate;
          border-spacing: 0;
        }
        .quo-sheet .party td { padding: 0 2mm 1mm 0; vertical-align: top; }
        .quo-sheet .party td:last-child { padding-right: 0; }
        .quo-sheet .split > tbody > tr > td { padding: 0; vertical-align: top; }
        .quo-sheet .val {
          min-height: 1.35em;
          border-bottom: 1px dotted #999;
          color: #0b5394;
          overflow-wrap: anywhere;
        }
        .quo-sheet div.val { width: 100%; }
        .quo-sheet .taxline {
          display: flex;
          align-items: center;
          gap: 2mm;
          margin: 2mm 0 2.5mm;
        }
        .quo-sheet .tick {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          height: 4.6mm;
          border: 1px solid #000;
        }

        /* Cells carry their right and bottom rule and the grid its left and
           top, so the empty run below the items lines up with the table. */
        .quo-sheet .items, .quo-sheet .totals {
          width: 100%;
          table-layout: fixed;
          border-collapse: separate;
          border-spacing: 0;
          border-left: 1px solid #000;
        }
        .quo-sheet .items thead {
          display: table-header-group;
          break-inside: avoid;
        }
        .quo-sheet .items th, .quo-sheet .items td,
        .quo-sheet .totals td {
          border-right: 1px solid #000;
          border-bottom: 1px solid #000;
          padding: 0.6mm 1mm;
          vertical-align: middle;
          overflow-wrap: anywhere;
        }
        .quo-sheet .items th {
          border-top: 1px solid #000;
          background: #cfe2f3;
          font-weight: 400;
          text-align: center;
        }
        .quo-sheet .items .band {
          background: #cccccc;
          font-weight: 700;
        }
        .quo-sheet .items .item td { height: 8mm; }
        .quo-sheet .items.tight .item td { height: 6.5mm; }
        .quo-sheet .slack {
          flex: 1 0 auto;
          position: relative;
          /* Over the last row's rule, so a full page ends in one line. */
          margin-top: -1px;
          border: 1px solid #000;
          border-top: 0;
        }
        .quo-sheet .slack > div {
          position: absolute;
          top: 0;
          bottom: 0;
          width: 0;
          border-left: 1px solid #000;
        }
        .quo-sheet .totals { border-top: 1px solid #000; }
        .quo-sheet .totals td { height: 8mm; line-height: 1.2; }

        .quo-sheet .sign {
          border: 1px solid #000;
          padding: 1mm 1.5mm;
        }
        .quo-sheet .sign .mark {
          height: 13mm;
          width: 34mm;
          margin: 0 auto;
          display: flex;
          align-items: flex-end;
          justify-content: center;
          border-bottom: 1px dotted #999;
        }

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
            padding: 11.35mm 12.4mm 9.35mm;
            box-shadow: 0 2px 12px rgba(0,0,0,.12);
          }
          @media (max-width: 900px) { .quo-sheet { zoom: 0.8; } }
          @media (max-width: 740px) { .quo-sheet { zoom: 0.62; } }
          @media (max-width: 560px) { .quo-sheet { zoom: 0.46; } }
        }
      `}</style>

      <div className="quo-shell">
        <div className="mx-auto mb-3 flex max-w-[210mm] flex-wrap justify-end gap-2 print:hidden">
          {payments.length > 1 && (
            <Switch
              label="ช่องทางชำระ"
              options={payments.map((p) => ({
                key: p.key,
                label: p.label,
                href: hrefFor(lang, p.key),
                active: p.key === payment.key,
              }))}
            />
          )}
          <Switch
            label="ภาษา"
            options={(["th", "en"] as const).map((l) => ({
              key: l,
              label: l === "th" ? "ไทย" : "English",
              href: hrefFor(l, payment.key),
              active: l === lang,
            }))}
          />
          <PrintButton />
        </div>

        <div className={flows ? "quo-sheet flows" : "quo-sheet"} lang={lang}>
          <header className="flex items-start justify-between">
            <Image
              src={company.logoUrl}
              alt="ARTIVERGES NEXT"
              width={620}
              height={154}
              priority
              style={{ width: "44mm", height: "auto" }}
            />
            <div className="num text-[8pt] leading-[1.4]">
              <div className="ink text-[10pt] font-bold leading-tight">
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

          <div className="ink ctr mb-3 mt-1 text-[16pt] leading-[1.3]">
            <h1 className="font-bold">{t.title}</h1>
            {t.titleSub && <div className="font-semibold">{t.titleSub}</div>}
          </div>

          <table className="party">
            <colgroup>
              <col style={{ width: "19mm" }} />
              <col />
              <col style={{ width: "16mm" }} />
              <col style={{ width: "34mm" }} />
            </colgroup>
            <tbody>
              <tr>
                <td>{t.client}</td>
                <td>
                  <div className="val">{doc.clientName ?? ""}</div>
                </td>
                <td className="num">{t.docNo}</td>
                <td>
                  <div className="val ctr font-bold">
                    {doc.docNo || doc.nextDocNo}
                  </div>
                </td>
              </tr>
              <tr>
                <td>{t.address}</td>
                <td>
                  <div className="val">{doc.clientAddress ?? ""}</div>
                </td>
                <td className="num">{t.date}</td>
                <td>
                  <div className="val ctr font-bold">
                    {en ? namedDate(issued) : shortDate(issued)}
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
          <div className="taxline">
            <span>{t.taxId}</span>
            <span className="val ctr w-[40mm]">{doc.clientTaxId ?? ""}</span>
            <span className="tick ml-[6mm] w-[17mm]">X</span>
            <span>{t.headOffice}</span>
            <span className="tick ml-[12mm] w-[9mm]" />
            <span>{t.branch}</span>
          </div>

          <table
            className={rows.length > TIGHT_AFTER ? "items tight" : "items"}
          >
            <colgroup>
              <col style={{ width: "12mm" }} />
              <col style={{ width: "25mm" }} />
              <col />
              <col style={{ width: "17mm" }} />
              <col style={{ width: "19mm" }} />
              <col style={{ width: "23mm" }} />
              <col style={{ width: "25mm" }} />
            </colgroup>
            <thead>
              <tr>
                <th>{t.no}</th>
                <th>{t.itemCode}</th>
                <th>{t.description}</th>
                <th>{t.quantity}</th>
                <th>{t.unit}</th>
                <th>{t.unitPrice}</th>
                <th>{t.amount}</th>
              </tr>
            </thead>
            <tbody>
              {band !== "" && (
                <tr>
                  <td className="band" colSpan={7}>
                    {band}
                  </td>
                </tr>
              )}
              {rows.map((r, i) => (
                <tr key={r.key} className="item">
                  <td className="ctr">{i + 1}</td>
                  <td className="ctr">{r.code}</td>
                  <td>
                    {r.description}
                    {r.size ? ` (${r.size})` : ""}
                  </td>
                  <td className="ctr">{r.quantity.toLocaleString("en-US")}</td>
                  <td className="ctr">{r.unit}</td>
                  <td className="num">{money(r.unitPrice)}</td>
                  <td className="num">{money(r.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="slack" aria-hidden>
            {/* Column rules, carried on from the item table above. */}
            <div style={{ left: "calc(12mm - 1px)" }} />
            <div style={{ left: "calc(37mm - 1px)" }} />
            <div style={{ right: "calc(84mm - 1px)" }} />
            <div style={{ right: "calc(67mm - 1px)" }} />
            <div style={{ right: "calc(48mm - 1px)" }} />
            <div style={{ right: "calc(25mm - 1px)" }} />
          </div>

          <table className="split no-split mt-[2mm]">
            <colgroup>
              <col />
              <col style={{ width: "6mm" }} />
              <col style={{ width: "67mm" }} />
            </colgroup>
            <tbody>
              <tr>
                <td>
                  <div className="flex min-h-[8mm] items-center gap-[4mm] border border-black bg-[#f2f2f2] px-[1mm] py-[1mm]">
                    <span className="shrink-0">{t.inWords}</span>
                    <span>{amountInWords(quote.grandTotal, lang)}</span>
                  </div>
                </td>
                <td />
                <td>
                  <table className="totals">
                    <colgroup>
                      <col />
                      <col style={{ width: "12mm" }} />
                      <col style={{ width: "25mm" }} />
                    </colgroup>
                    <tbody>
                      <tr>
                        <td>
                          <TwoLine text={t.subtotal} sub={t.subtotalSub} />
                        </td>
                        <td />
                        <td className="num">{money(quote.preVat)}</td>
                      </tr>
                      <tr>
                        <td>
                          <TwoLine text={t.vat} sub={t.vatSub} />
                        </td>
                        <td className="ctr">{doc.vatEnabled ? "7%" : "—"}</td>
                        <td className="num">{money(quote.vat)}</td>
                      </tr>
                      <tr>
                        <td colSpan={2}>
                          <TwoLine text={t.grandTotal} sub={t.grandTotalSub} />
                        </td>
                        <td className="num font-bold">
                          {money(quote.grandTotal)}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </td>
              </tr>
            </tbody>
          </table>

          <div className="no-split mt-[3mm]">
            <div>{t.paymentChannel}</div>
            <div>{payment.line}</div>
          </div>

          <div className="no-split mt-[3mm]">
            <div className="mb-[1mm]">{t.schedule}</div>
            <table className="w-full border-collapse">
              <tbody>
                {schedule.map((s, i) => (
                  <tr key={i} className="align-top">
                    <td className="w-[20mm] py-[0.4mm]">{s.label}</td>
                    <td className="num w-[14mm] py-[0.4mm]">{s.percent}%</td>
                    <td className="num w-[26mm] py-[0.4mm]">
                      {money(round2((quote.grandTotal * s.percent) / 100))}
                    </td>
                    <td className="py-[0.4mm] pl-[6mm]">{s.note ?? ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {doc.terms && doc.terms.trim() !== "" && (
            <div className="no-split mt-[3mm]">
              <div>{t.terms}</div>
              <p className="whitespace-pre-line">{doc.terms}</p>
            </div>
          )}

          <div className="no-split mt-[4mm] flex justify-center">
            <div className="sign mr-[6mm] w-[56mm]">
              <div className="ctr">APPROVED BY</div>
              <Signature src={company.signatureUrl} />
              <div className="mt-[1mm] flex justify-between">
                <span>{t.date}</span>
                <span>{en ? namedDate(issued) : longDate(issued)}</span>
              </div>
            </div>
            <div className="sign ctr w-[66mm]">
              <div>
                {t.onBehalfOf} {companyName}
              </div>
              <Signature src={company.signatureUrl} />
              <div className="mt-[1mm]">
                {doc.proposerName?.trim()
                  ? `( ${doc.proposerName.trim()} ) `
                  : ""}
                {t.signatory}
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

/** A totals label, with its English line under it on the Thai form. */
function TwoLine({ text, sub }: { text: string; sub: string }) {
  return (
    <>
      {text}
      {sub && (
        <>
          <br />
          {sub}
        </>
      )}
    </>
  );
}

/** A choice about how the form prints, on screen only. */
function Switch({
  label,
  options,
}: {
  label: string;
  options: { key: string; label: string; href: string; active: boolean }[];
}) {
  return (
    <nav
      aria-label={label}
      className="flex overflow-hidden rounded-sm border border-[#e2ddd0]"
    >
      {options.map((o) => (
        <Link
          key={o.key}
          href={o.href}
          replace
          scroll={false}
          aria-current={o.active ? "true" : undefined}
          className={`inline-flex h-9 items-center whitespace-nowrap px-3 text-body-sm font-medium ${
            o.active
              ? "bg-primary-600 text-white"
              : "bg-white text-text-primary hover:bg-[#faf8f3]"
          }`}
        >
          {o.label}
        </Link>
      ))}
    </nav>
  );
}

function Signature({ src }: { src: string }) {
  return (
    <div className="mark">
      <Image
        src={src}
        alt=""
        width={655}
        height={425}
        // Lazy-loaded, it is missing from any page not yet scrolled to.
        priority
        className="mix-blend-multiply"
        style={{ height: "12mm", width: "auto" }}
      />
    </div>
  );
}
