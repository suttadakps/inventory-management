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
  /** 1-based instalment number, printed as "เบิกงวดที่ N". */
  installment: number;
  /** The rest of the line description after the instalment number. */
  detail: string;
  /** What the client owes in total — VAT included. */
  gross: number;
  /** 7, or 0 when the amount carries no VAT. */
  vatRate: number;
};

/** The sheet's palette, kept so a printed page matches the ones already filed. */
const INK = "#0b5394";
const FIELD = "#0070c0";
const HEAD_BG = "#cfe2f3";
const TEXT_BG = "#f2f2f2";

const COMPANY_ADDRESS_EN = [
  "23/71 Baan Phisan Pracha Uthit Village,",
  "Liap Thang Duan Road, Thung Khru Subdistrict,",
  "Thung Khru District, Bangkok 10140, Thailand.",
];
const COMPANY_PHONE = "0943419222";
const COMPANY_EMAIL = "Artivergesnext@gmail.com";

const money = (n: number) =>
  n.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

/** 15/10/26 — the short form the sheet uses in the Date box. */
const shortDate = (d: Date) =>
  `${d.getDate()}/${d.getMonth() + 1}/${String(d.getFullYear()).slice(2)}`;

const longDate = (d: Date) =>
  `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`;

/** A value on a dashed rule, as the sheet writes its fields. */
function Field({ children }: { children: React.ReactNode }) {
  return (
    <span
      className="inline-block min-w-[140px] border-b border-dashed border-[#d9d9d9] px-1"
      style={{ color: FIELD }}
    >
      {children}
    </span>
  );
}

const cell = "border border-black px-2 py-1";

/**
 * The company's receipt / tax invoice, laid out as the spreadsheet the office
 * already issues: one combined document, the same letterhead, field rules,
 * blue table head and two-line totals panel.
 *
 * The milestone or payment amount is VAT-inclusive — a contract's value comes
 * from the quotation total, which already carries its tax — so the line is
 * shown net and the VAT backed out of it. GRAND TOTAL is therefore what the
 * client actually owes rather than the amount plus another 7%.
 */
export function BillingDocument({ data }: { data: BillingDocData }) {
  const issued = new Date(data.date);
  const rate = data.vatRate || 0;
  const gross = data.gross;
  const net =
    rate > 0 ? Math.round((gross / (1 + rate / 100)) * 100) / 100 : gross;
  const vat = Math.round((gross - net) * 100) / 100;

  return (
    <div
      className="mx-auto max-w-[840px] bg-white p-8 text-[11pt] leading-snug text-black print:p-0"
      style={{ fontFamily: "Leelawadee, 'Leelawadee UI', Tahoma, sans-serif" }}
    >
      <div className="mb-3 flex justify-end print:hidden">
        <PrintButton />
      </div>

      {/* Letterhead */}
      <div className="flex items-start gap-5">
        <Image
          src="/artiverges-next-logo.png"
          alt="ARTIVERGES NEXT"
          width={620}
          height={154}
          priority
          style={{ width: "230px", height: "auto" }}
        />
      </div>
      <div className="mt-2 text-[11pt]">
        <div className="text-[13pt] font-bold" style={{ color: INK }}>
          ARTIVERGES NEXT Co., Ltd.
        </div>
        <div>TAX ID : {COMPANY_TAX_ID}</div>
        {COMPANY_ADDRESS_EN.map((line) => (
          <div key={line}>{line}</div>
        ))}
        <div>Tel : {COMPANY_PHONE}</div>
        <div>E-mail : {COMPANY_EMAIL}</div>
      </div>

      <h1
        className="mt-6 text-center text-[30pt] font-bold leading-tight"
        style={{ color: INK }}
      >
        ใบเสร็จรับเงิน / ใบกำกับภาษี
      </h1>
      <div
        className="mb-5 text-center text-[30pt] font-bold leading-tight"
        style={{ color: INK }}
      >
        RECEIPT / TAX INVOICE
      </div>

      {/* Buyer fields */}
      <div className="grid grid-cols-[1fr_200px] gap-x-6 gap-y-1.5">
        <div>
          <span className="inline-block w-[70px]">Name</span>
          <Field>{data.buyerName}</Field>
        </div>
        <div>
          <span className="inline-block w-[40px]">No.</span>
          <Field>{data.docNo}</Field>
        </div>

        <div>
          <span className="inline-block w-[70px]">Address</span>
          <Field>{data.buyerAddress ?? " "}</Field>
        </div>
        <div>
          <span className="inline-block w-[40px]">Date</span>
          <Field>{shortDate(issued)}</Field>
        </div>

        <div className="flex items-center gap-4">
          <span>
            <span className="inline-block w-[70px]">Tax ID</span>
            <Field>{data.buyerTaxId ?? " "}</Field>
          </span>
          <span className="whitespace-nowrap">
            <span className="border border-black px-1">X</span> Head Office
            <span className="ml-4 border border-black px-1">&nbsp;</span> Branch
            No.
          </span>
        </div>
        <div />
      </div>

      {/* Items */}
      <table className="mt-5 w-full border-collapse text-[11pt]">
        <thead>
          <tr style={{ backgroundColor: HEAD_BG }}>
            <th className={`${cell} w-[44px]`}>No.</th>
            <th className={`${cell} w-[90px]`}>Item Code</th>
            <th className={cell}>Description</th>
            <th className={`${cell} w-[80px]`}>Quantity</th>
            <th className={`${cell} w-[60px]`}>Unit</th>
            <th className={`${cell} w-[100px]`}>Unit Price</th>
            <th className={`${cell} w-[110px]`}>Amount</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td className={`${cell} text-center`}>1</td>
            <td className={`${cell} text-center`}>
              P{String(Math.max(1, data.installment)).padStart(2, "0")}
            </td>
            <td className={cell}>{data.detail}</td>
            <td className={`${cell} text-center`}>1</td>
            <td className={`${cell} text-center`}>LS.</td>
            <td className={`${cell} text-right`}>{money(net)}</td>
            <td className={`${cell} text-right`}>{money(net)}</td>
          </tr>
          {/* Blank rows, so the body keeps the height of the filed original. */}
          {Array.from({ length: 10 }).map((_, i) => (
            <tr key={i}>
              <td className={cell}>&nbsp;</td>
              <td className={cell} />
              <td className={cell} />
              <td className={cell} />
              <td className={cell} />
              <td className={cell} />
              <td className={cell} />
            </tr>
          ))}
        </tbody>
      </table>

      {/* Totals */}
      <table className="w-full border-collapse text-[11pt]">
        <tbody>
          <tr>
            <td
              rowSpan={5}
              className="border border-black px-3 py-2 text-center align-middle"
              style={{ backgroundColor: TEXT_BG }}
            >
              {bahtText(gross)}
            </td>
            <td className={`${cell} w-[230px]`}>
              รวมเงิน
              <br />
              TOTAL AMOUNT
            </td>
            <td className={`${cell} w-[60px] text-center`} />
            <td className={`${cell} w-[110px] text-right font-bold`}>
              {money(net)}
            </td>
          </tr>
          <tr>
            <td className={cell}>
              หัก เงินมัดจำ
              <br />
              DEPOSIT
            </td>
            <td className={`${cell} text-center`} />
            <td className={`${cell} text-right font-bold`} />
          </tr>
          <tr>
            <td className={cell}>
              ค่าดำเนินการ
              <br />
              OPERATION FEE
            </td>
            <td className={`${cell} text-center`}>10%</td>
            <td className={`${cell} text-right font-bold`}>0.00</td>
          </tr>
          <tr>
            <td className={cell}>
              ภาษีมูลค่าเพิ่ม
              <br />
              VAT
            </td>
            <td className={`${cell} text-center`}>{rate}%</td>
            <td className={`${cell} text-right font-bold`}>{money(vat)}</td>
          </tr>
          <tr>
            <td className={cell}>
              ยอดเงินสุทธิ
              <br />
              GRAND TOTAL
            </td>
            <td className={`${cell} text-center`} />
            <td className={`${cell} text-right font-bold`}>{money(gross)}</td>
          </tr>
        </tbody>
      </table>

      {/* Sign-off. The signature itself is left to be added by hand or stamp. */}
      <div className="mt-10 grid grid-cols-2 gap-10 text-[11pt]">
        <div>
          <div>ผู้รับเงิน</div>
          <div className="h-16 border-b border-dashed border-[#d9d9d9]" />
          <div className="mt-2">
            Date <span className="ml-1">{longDate(issued)}</span>
          </div>
        </div>
        <div>
          <div>For and on behalf of ARTIVERGES NEXT Co., Ltd.</div>
          <div className="h-16 border-b border-dashed border-[#d9d9d9]" />
          <div className="mt-2 text-center">Authorized Signatory</div>
        </div>
      </div>
    </div>
  );
}
