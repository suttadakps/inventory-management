import Image from "next/image";

import type { WhtCertificateItem } from "@/lib/wht/repository";
import { formatBaht } from "@/lib/format";
import { bahtText } from "@/lib/wht/bahtText";
import { PrintButton } from "@/components/boq/PrintButton";
import { TaxIdBoxes } from "@/components/wht/TaxIdBoxes";
import type { CompanyProfile } from "@/lib/company";

const dateFmt = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

const WITHHOLDING_LABELS: Record<string, string> = {
  "1": "หัก ณ ที่จ่าย",
  "2": "ออกให้ตลอดไป",
  "3": "ออกให้ครั้งเดียว",
  "4": "อื่นๆ",
};

function Checkbox({ checked }: { checked: boolean }) {
  return <span className="cbox">{checked ? "✓" : ""}</span>;
}

function fmtDate(iso: string | null): string {
  return iso ? dateFmt.format(new Date(iso)) : "";
}

/** Row 5/6 dynamic cell content — blank unless this row matches the
 * certificate's incomeCategory. */
function IncomeRowValues({
  cert,
  category,
}: {
  cert: WhtCertificateItem;
  category: string;
}) {
  if (cert.incomeCategory !== category) {
    return (
      <>
        <td />
        <td />
        <td />
      </>
    );
  }
  return (
    <>
      <td className="ctr num">{fmtDate(cert.paymentDate)}</td>
      <td className="rgt num">{formatBaht(cert.amountPaid, true)}</td>
      <td className="rgt num">{formatBaht(cert.taxWithheld, true)}</td>
    </>
  );
}

/**
 * The Revenue Department's หนังสือรับรองการหักภาษี ณ ที่จ่าย (มาตรา 50 ทวิ),
 * on exactly one A4 page.
 *
 * The print geometry is the base case and the on-screen A4 preview is the
 * @media screen override, not the other way round: when the screen rules were
 * the base, the printed sheet kept the preview's height and the shell's
 * padding and the sign-off fell onto a second page. The form is fixed by the
 * Revenue Department, so nothing here is dropped to make it fit — the type is
 * set small and tight instead, which is how the printed form reads anyway.
 */
export function WhtCertificateDocument({
  cert,
  company,
}: {
  cert: WhtCertificateItem;
  company: CompanyProfile;
}) {
  const signer = cert.signerName?.trim() || company.authorisedName;

  return (
    <>
      <style>{`
        @page { size: A4 portrait; margin: 10mm; }
        .wht-shell { display: block; background: #fff; }
        .wht-sheet {
          width: 190mm;
          margin: 0 auto;
          padding: 0;
          /* The page is taller than the form, so the slack is split above
             and below it rather than all falling under the signature.
             Auto margins collapse to zero once the form is taller than the
             page, so a long certificate can never be pushed off the top. */
          min-height: 277mm;
          display: flex;
          flex-direction: column;
          background: #fff;
          color: #111;
          font-family: Leelawadee, 'Leelawadee UI', Tahoma, sans-serif;
          /* Measured against the 277mm the page has once @page takes its
             10mm margins, with the longest payee address and row-6
             description the form has to survive: 10pt left 29mm of the
             sheet empty under the signature. */
          font-size: 10.6pt;
          line-height: 1.28;
          -webkit-print-color-adjust: exact;
          print-color-adjust: exact;
        }
        .wht-sheet > .fill-above { margin-top: auto; }
        .wht-sheet > .fill-below { margin-bottom: auto; }
        .wht-sheet p { margin: 0; }
        .wht-sheet table { width: 100%; border-collapse: collapse; }
        .wht-sheet th, .wht-sheet td {
          border: 0.5pt solid #555;
          padding: 1.2pt 3pt;
          vertical-align: top;
        }
        .wht-sheet th { font-weight: 600; text-align: center; }
        .wht-sheet .ctr { text-align: center; }
        .wht-sheet .rgt { text-align: right; }
        .wht-sheet .num { font-variant-numeric: tabular-nums; }
        .wht-sheet .box { border: 0.5pt solid #555; padding: 3pt 5pt; }
        .wht-sheet .cbox {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          width: 3.8mm;
          height: 3.8mm;
          border: 0.5pt solid #555;
          line-height: 1;
          font-size: 8.5pt;
        }
        /* The shared tax-ID grid is sized for a screen form; bring it down to
           the scale of the printed sheet without touching ภ.พ.30. */
        .wht-sheet .taxid span {
          width: 4mm;
          height: 5mm;
          font-size: 9pt;
        }
        .wht-sheet .ind1 { padding-left: 4mm; }
        .wht-sheet .ind2 { padding-left: 8mm; }
        .wht-sheet .muted { color: #444; }
        /* Should the form ever outgrow a page, break between blocks — never
           through the signature or a table row. */
        .wht-sheet tr, .wht-sheet .no-split {
          break-inside: avoid;
          page-break-inside: avoid;
        }
        .wht-sheet .sigline {
          flex: 0 0 72mm;
          height: 15mm;
          display: flex;
          align-items: flex-end;
          justify-content: center;
          border-bottom: 0.5pt dotted #555;
        }
        @media screen {
          .wht-shell {
            background: #eceae4;
            padding: 24px 16px;
            min-height: 100vh;
            overflow: auto;
          }
          .wht-sheet {
            width: 210mm;
            min-height: 297mm;
            padding: 10mm;
            box-shadow: 0 2px 12px rgba(0,0,0,.12);
          }
          /* Narrower than a sheet of A4: shrink rather than run off the side.
             zoom reflows the box, so the grey margin stays correct. */
          @media (max-width: 900px) { .wht-sheet { zoom: 0.8; } }
          @media (max-width: 740px) { .wht-sheet { zoom: 0.62; } }
          @media (max-width: 560px) { .wht-sheet { zoom: 0.46; } }
        }
      `}</style>

      <div className="wht-shell">
        <div className="wht-sheet">
          <div className="mb-2 flex justify-end print:hidden">
            <PrintButton />
          </div>

          <div className="fill-above flex items-start justify-between gap-4">
            <div className="flex-1 text-center">
              <h1 className="text-[13pt] font-bold leading-tight">
                หนังสือรับรองการหักภาษี ณ ที่จ่าย
              </h1>
              <p>ตามมาตรา 50 ทวิแห่งประมวลรัษฎากร</p>
            </div>
            <div className="w-[30mm] shrink-0 text-right">
              <div>เล่มที่ {cert.bookNo || "......."}</div>
              <div>เลขที่ {cert.docNo || "......."}</div>
            </div>
          </div>
          <p className="mb-1.5">
            แบบยื่น {cert.filingForm === "pnd53" ? "ภ.ง.ด.53" : "ภ.ง.ด.3"}
          </p>

          <div className="box mb-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold">
                ผู้มีหน้าที่หักภาษี ณ ที่จ่าย : -
              </span>
              <span>เลขประจำตัวผู้เสียภาษี</span>
              <span className="taxid">
                <TaxIdBoxes value={cert.payerTaxId} />
              </span>
            </div>
            <div>ชื่อ {company.nameTh}</div>
            <div>ที่อยู่ {company.addressTh.join(" ")}</div>
          </div>

          <div className="box mb-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold">ผู้ถูกหักภาษี ณ ที่จ่าย : -</span>
              <span>เลขประจำตัวผู้เสียภาษี</span>
              <span className="taxid">
                <TaxIdBoxes value={cert.payeeTaxId} />
              </span>
            </div>
            <div>ชื่อ {cert.payeeName}</div>
            <div>ที่อยู่ {cert.payeeAddress || ""}</div>
          </div>

          <table>
            <thead>
              <tr>
                <th className="text-left">ประเภทเงินได้พึงประเมินที่จ่าย</th>
                <th className="w-[22mm]">วันเดือนหรือปีภาษีที่จ่าย</th>
                <th className="w-[26mm]">จำนวนเงินที่จ่าย</th>
                <th className="w-[26mm]">ภาษีที่หักและนำส่งไว้</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>
                  1. เงินเดือน ค่าจ้าง เบี้ยเลี้ยง โบนัส ฯลฯ ตามมาตรา 40 (1)
                </td>
                <td />
                <td />
                <td />
              </tr>
              <tr>
                <td>2. ค่าธรรมเนียม ค่านายหน้า ฯลฯ ตามมาตรา 40 (2)</td>
                <td />
                <td />
                <td />
              </tr>
              <tr>
                <td>3. ค่าแห่งลิขสิทธิ์ฯลฯ ตามมาตรา 40 (3)</td>
                <td />
                <td />
                <td />
              </tr>
              <tr>
                <td>
                  <p>4. (ก) ดอกเบี้ย ฯลฯ ตามมาตรา 40 (4) (ก)</p>
                  <p>
                    (ข) เงินปันผล เงินส่วนแบ่งกำไร ฯลฯ ตามมาตรา 40 (4) (ข)
                  </p>
                  <p className="ind1">
                    (1)
                    กรณีผู้ได้รับเงินปันผลได้รับเครดิตภาษี
                    โดยจ่ายจากกำไรสุทธิของกิจการที่ต้องเสียภาษีเงินได้นิติบุคคลในอัตราดังนี้
                  </p>
                  <p className="ind2">(1.1) อัตราร้อยละ 30 ของกำไรสุทธิ</p>
                  <p className="ind2">(1.2) อัตราร้อยละ 25 ของกำไรสุทธิ</p>
                  <p className="ind2">(1.3) อัตราร้อยละ 20 ของกำไรสุทธิ</p>
                  <p className="ind2">
                    (1.4) อัตราอื่นๆ (ระบุ)....................ของกำไรสุทธิ
                  </p>
                  <p className="ind1">
                    (2) กรณีผู้ได้รับเงินปันผลไม่ได้รับเครดิตภาษี
                    เนื่องจากจ่ายจาก
                  </p>
                  <p className="ind2">
                    (2.1) กำไรสุทธิของกิจการที่ได้รับยกเว้นภาษีเงินได้นิติบุคคล
                  </p>
                  <p className="ind2">
                    (2.2)
                    เงินปันผลหรือส่วนแบ่งของกำไรที่ได้รับยกเว้นไม่ต้องนำมารวมคำนวณเป็นรายได้เพื่อเสียภาษีเงินได้นิติบุคคล
                  </p>
                  <p className="ind2">
                    (2.3)
                    กำไรสุทธิส่วนที่ได้หักผลขาดทุนสุทธิยกมาไม่เกิน 5
                    ปีก่อนรอบระยะเวลาบัญชีปีปัจจุบัน
                  </p>
                  <p className="ind2">
                    (2.4) กำไรที่รับรู้ทางบัญชีโดยวิธีส่วนได้ส่วนเสีย (equity
                    method)
                  </p>
                  <p className="ind2">
                    (2.5) อื่นๆ (ระบุ) ..................................
                  </p>
                </td>
                <td />
                <td />
                <td />
              </tr>
              <tr>
                <td>
                  <p>
                    5. การจ่ายเงินได้ที่ต้องหักภาษี ณ ที่จ่าย
                    ตามคำสั่งกรมสรรพากรที่ออกตามมาตรา 3 เตรส (ระบุ){" "}
                    {cert.incomeCategory === "5" ? cert.incomeDescription : "...."}
                  </p>
                  <p className="muted">
                    ( เช่น รางวัล ส่วนลดหรือประโยชน์ใดๆ
                    เนื่องจากการส่งเสริมการขาย รางวัลในการประกวด การแข่งขัน
                    การชิงโชค ค่าแสดงของนักแสดงสาธารณะ ค่าจ้างทำของ ค่าโฆษณา
                    ค่าเช่า ค่าขนส่ง ค่าบริการ ค่าเบี้ยประกันวินาศภัย ฯลฯ )
                  </p>
                </td>
                <IncomeRowValues cert={cert} category="5" />
              </tr>
              <tr>
                <td>
                  6. อื่นๆ{" "}
                  {cert.incomeCategory === "6" ? cert.incomeDescription : "..."}
                </td>
                <IncomeRowValues cert={cert} category="6" />
              </tr>
              <tr>
                <td className="ctr font-semibold">
                  รวมเงินที่จ่ายและภาษีที่หักนำส่ง
                </td>
                <td />
                <td className="rgt num font-semibold">
                  {formatBaht(cert.amountPaid, true)}
                </td>
                <td className="rgt num font-semibold">
                  {formatBaht(cert.taxWithheld, true)}
                </td>
              </tr>
            </tbody>
          </table>

          <div className="box mt-1.5 flex flex-wrap items-center gap-2">
            <span className="font-semibold">
              รวมเงินภาษีที่หักนำส่ง (ตัวอักษร)
            </span>
            <span>{bahtText(cert.taxWithheld)}</span>
          </div>

          <div className="mt-1.5 flex flex-wrap items-center gap-x-5 gap-y-1">
            <span className="font-semibold">ผู้จ่ายเงิน</span>
            {(["1", "2", "3", "4"] as const).map((k) => (
              <span key={k} className="inline-flex items-center gap-1">
                <Checkbox checked={cert.withholdingType === k} />({k}){" "}
                {WITHHOLDING_LABELS[k]}
                {k === "4" && cert.withholdingType === "4" && cert.withholdingOther
                  ? ` (${cert.withholdingOther})`
                  : k === "4"
                    ? " (ระบุ)........."
                    : ""}
              </span>
            ))}
          </div>

          {/* Sign-off. The scan sits on the rule rather than over the text:
              the box is a fixed height and the image is sized by height, so a
              wide signature can never run into the line below it. */}
          <div className="fill-below no-split mt-3 text-center">
            <p>
              ขอรับรองว่าข้อความและตัวเลขดังกล่าวข้างต้นถูกต้องตรงกับความจริงทุกประการ
            </p>
            <div className="mt-1 flex items-end justify-center gap-2">
              <span className="pb-1">ลงชื่อ</span>
              <span className="sigline">
                <Image
                  src={company.signatureUrl}
                  alt=""
                  width={655}
                  height={425}
                  priority
                  className="mix-blend-multiply"
                  style={{ height: "13mm", width: "auto" }}
                />
              </span>
              <span className="pb-1">ผู้จ่ายเงิน</span>
            </div>
            <p className="mt-1 font-medium">( {signer} )</p>
            <p>กรรมการผู้มีอำนาจลงนาม</p>
            <p>
              วันที่ {fmtDate(cert.signedDate) || "..............................."}
            </p>
          </div>
        </div>
      </div>
    </>
  );
}
