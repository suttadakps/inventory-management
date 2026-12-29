"use client";

import { useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import type {
  BoqFlatDoc,
  BoqFlatLine,
  BoqMilestone,
} from "@/lib/boq/repository";
import type { PriceCatalogItem } from "@/lib/price-catalog/repository";
import { DEFAULT_SCHEDULE } from "@/lib/boq/payment-schedule";
import {
  addBoqLineAction,
  updateBoqLineAction,
  deleteBoqLineAction,
  applyBoqProfitAction,
  updateBoqHeaderAction,
  setBoqPaymentAction,
} from "@/lib/boq/actions";
import type { PaymentOptions } from "@/lib/payment-accounts";
import { formatBaht } from "@/lib/format";
import { Textarea } from "@/components/ui/Textarea";
import { DecimalInput } from "@/components/ui/DecimalInput";
import {
  clampProfitPct,
  computeQuote,
  impliedProfitPct,
  repriceLine,
  round2,
  summariseCost,
  type CostSummary,
} from "@/lib/boq/quote-math";
import { parseQuoteLang, type QuoteLang } from "@/lib/boq/quote-lang";

const cellInput =
  "w-full rounded-md border border-[#e2ddd0] bg-[#f6f3ec] px-3 py-2 text-body-sm text-text-primary focus:border-primary-600 focus:bg-white focus:outline-none";

/**
 * กำไร % for one line. With the price typed by hand it shows what that price
 * works out to; typing here puts the line back on a percentage.
 */
function ProfitCell({
  line,
  editable,
  onCommit,
}: {
  line: BoqFlatLine;
  editable: boolean;
  onCommit: (pct: number) => void;
}) {
  const implied = impliedProfitPct(
    line.unitPrice,
    line.materialCost + line.laborCost,
  );
  const shown = line.profitPct ?? implied;
  if (shown === null) {
    return (
      <span
        className="block px-3 text-right text-text-secondary"
        title="ใส่ต้นทุนก่อน"
      >
        –
      </span>
    );
  }
  return (
    <DecimalInput
      value={shown}
      disabled={!editable}
      onCommit={(n) => {
        const pct = clampProfitPct(n);
        if (pct !== shown) onCommit(pct);
      }}
      ariaLabel="กำไรเปอร์เซ็นต์"
      className={`${cellInput} text-right tabular-nums ${
        shown < 0 ? "!text-danger" : ""
      }`}
    />
  );
}

/** What the job costs against what it sells for. Internal, like the note
 * under the totals: the quotation prints none of it. */
function CostCard({
  costs,
  feeExcluded,
}: {
  costs: CostSummary;
  feeExcluded: number;
}) {
  const row = (label: string, value: number) => (
    <div className="flex justify-between text-body-sm text-text-secondary">
      <span>{label}</span>
      <span className="tabular-nums text-text-primary">
        {formatBaht(value, true)}
      </span>
    </div>
  );
  return (
    <div className="space-y-1.5 rounded-lg border border-[#ece7db] bg-white p-5 shadow-1">
      <h3 className="text-body font-semibold text-text-primary">ต้นทุนและกำไร</h3>
      <p className="pb-1 text-caption text-text-secondary">
        ข้อมูลภายใน ไม่แสดงในใบเสนอราคา
      </p>
      {row("ค่าวัสดุ", costs.material)}
      {row("ค่าแรง", costs.labor)}
      {row("รวมต้นทุน", costs.cost)}
      {row("ราคาขายก่อน VAT", costs.selling)}
      <div
        className={`flex justify-between border-t border-[#f0ece2] pt-2 text-body font-bold ${
          costs.profit < 0 ? "text-danger" : "text-text-primary"
        }`}
      >
        <span>{costs.profit < 0 ? "ขาดทุน" : "กำไร"}</span>
        <span className="tabular-nums">{formatBaht(costs.profit, true)}</span>
      </div>
      <p className="text-caption text-text-secondary">
        {costs.markupPct}% ของต้นทุน · {costs.marginPct}% ของราคาขาย
      </p>
      {feeExcluded > 0 && (
        <p className="text-caption text-text-secondary">
          ยังไม่รวมค่าดำเนินการ {formatBaht(feeExcluded, true)}
        </p>
      )}
      {costs.uncosted > 0 && (
        <p className="text-caption text-accent-600">
          ไม่นับ {costs.uncosted} รายการที่ยังไม่ได้ใส่ต้นทุน
        </p>
      )}
    </div>
  );
}

export function BoqFlatEditor({
  doc,
  editable,
  printHref,
  priceCatalog,
  payments,
  savedPaymentKey,
  canChoosePayment,
}: {
  doc: BoqFlatDoc;
  editable: boolean;
  printHref: string;
  priceCatalog: PriceCatalogItem[];
  /** Accounts the quotation can name, the company's own first. */
  payments: PaymentOptions;
  savedPaymentKey: string;
  canChoosePayment: boolean;
}) {
  const router = useRouter();
  const [, startTransition] = useTransition();

  // Language of the exported quotation; the editor itself stays as it is.
  const [printLang, setPrintLang] = useState<QuoteLang>("th");

  const [payKey, setPayKey] = useState(savedPaymentKey);
  const payment = payments.find((p) => p.key === payKey) ?? payments[0];
  const choosePayment = (next: string) => {
    const previous = payment.key;
    setPayKey(next);
    startTransition(async () => {
      const res = await setBoqPaymentAction(doc.id, next);
      if (!res.ok) {
        setPayKey(previous);
        window.alert(`บันทึกช่องทางชำระไม่สำเร็จ: ${res.error}`);
      }
    });
  };

  const [title, setTitle] = useState(doc.title ?? "");
  const [site, setSite] = useState(doc.site ?? "");
  const [clientName, setClientName] = useState(doc.clientName ?? "");
  const [docDate, setDocDate] = useState(doc.docDate ?? "");
  const [proposer, setProposer] = useState(doc.proposerName ?? "");
  // Buyer identity and เลขที่ — the ใบเสนอราคา form prints all three.
  const [docNo, setDocNo] = useState(doc.docNo ?? "");
  const [clientTaxId, setClientTaxId] = useState(doc.clientTaxId ?? "");
  const [clientAddress, setClientAddress] = useState(doc.clientAddress ?? "");
  const [vat, setVat] = useState(doc.vatEnabled);
  const [wht, setWht] = useState(doc.whtEnabled);
  const [fee, setFee] = useState(doc.feeEnabled);
  const [rows, setRows] = useState<BoqFlatLine[]>(doc.lines);
  const [terms, setTerms] = useState(doc.terms ?? "");
  const [milestones, setMilestones] = useState<BoqMilestone[]>(doc.milestones);

  const [defaultPct, setDefaultPct] = useState(doc.profitPct);

  const costs = summariseCost(rows);
  const costedRows = rows.filter((r) => r.materialCost + r.laborCost > 0);

  const totals = computeQuote(rows, {
    vatEnabled: vat,
    whtEnabled: wht,
    feeEnabled: fee,
  });

  const patchRow = (id: string, patch: Partial<BoqFlatLine>) =>
    setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch } : r)));

  const saveLine = (
    id: string,
    patch: Parameters<typeof updateBoqLineAction>[1],
  ) =>
    startTransition(() => {
      void updateBoqLineAction(id, patch);
    });

  const saveHeader = (patch: Parameters<typeof updateBoqHeaderAction>[1]) =>
    startTransition(() => {
      void updateBoqHeaderAction(doc.id, patch);
    });

  // Leaving a header field saves it only if it was changed. Saving an untouched
  // blank would pin it as blank, and the client's details could never fill it.
  const savedHeader = useRef({
    title,
    site,
    clientName,
    docNo,
    clientTaxId,
    clientAddress,
  });
  const saveHeaderText = (
    field: keyof typeof savedHeader.current,
    value: string,
  ) => {
    const next = value.trim();
    if (next === savedHeader.current[field]) return;
    savedHeader.current[field] = next;
    saveHeader({ [field]: next });
  };

  /** An edit to cost or กำไร %, carrying the price it works out to. */
  const reprice = (
    r: BoqFlatLine,
    patch: Parameters<typeof repriceLine>[1],
  ) => {
    const { materialCost, laborCost, profitPct, unitPrice } = repriceLine(
      r,
      patch,
      defaultPct,
    );
    const next = { materialCost, laborCost, profitPct, unitPrice };
    patchRow(r.id, next);
    saveLine(r.id, next);
  };

  const applyProfitToAll = () => {
    const pct = defaultPct ?? 0;
    const typed = costedRows.filter((r) => r.profitPct === null).length;
    if (
      typed > 0 &&
      !window.confirm(
        `มี ${typed} รายการที่พิมพ์ราคาขายไว้เอง ราคาจะถูกคำนวณใหม่ที่กำไร ${pct}% ดำเนินการต่อหรือไม่?`,
      )
    ) {
      return;
    }
    setRows((rs) =>
      rs.map((r) => ({ ...r, ...repriceLine(r, { profitPct: pct }, pct) })),
    );
    startTransition(async () => {
      const res = await applyBoqProfitAction(doc.id, pct);
      if (!res.ok) {
        window.alert(`บันทึกไม่สำเร็จ: ${res.error}`);
        router.refresh();
      }
    });
  };

  const addRow = () =>
    startTransition(async () => {
      await addBoqLineAction(doc.id);
      router.refresh();
    });

  const removeRow = (id: string) => {
    setRows((rs) => rs.filter((r) => r.id !== id));
    startTransition(async () => {
      await deleteBoqLineAction(id);
      router.refresh();
    });
  };

  const milestonePct = milestones.reduce((s, m) => s + (m.percent || 0), 0);

  // Milestones are auto-numbered "งวดที่ N"; the user enters the percent
  // and, if they want one, what the งวด is paid against.
  const saveMilestones = (next: BoqMilestone[]) => {
    const normalized = next.map((m, i) => ({
      label: `งวดที่ ${i + 1}`,
      percent: m.percent || 0,
      ...(m.note?.trim() ? { note: m.note.trim() } : {}),
    }));
    startTransition(() => {
      void updateBoqHeaderAction(doc.id, { milestones: normalized });
    });
  };

  const setMilestone = (idx: number, patch: Partial<BoqMilestone>) =>
    setMilestones((ms) =>
      ms.map((m, i) => (i === idx ? { ...m, ...patch } : m)),
    );

  const addMilestone = () => {
    const next = [
      ...milestones,
      { label: `งวดที่ ${milestones.length + 1}`, percent: 0 },
    ];
    setMilestones(next);
    saveMilestones(next);
  };

  const removeMilestone = (idx: number) => {
    const next = milestones.filter((_, i) => i !== idx);
    setMilestones(next);
    saveMilestones(next);
  };

  const seedDefaultMilestones = () => {
    setMilestones(DEFAULT_SCHEDULE);
    saveMilestones(DEFAULT_SCHEDULE);
  };

  return (
    <div className="space-y-5">
      {/* Top bar: document header (Project / Date / Site / Client) + export */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid w-full max-w-2xl grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="space-y-1">
            <span className="text-caption text-text-secondary">
              Project / ชื่อโปรเจค
            </span>
            <input
              value={title}
              disabled={!editable}
              onChange={(e) => setTitle(e.target.value)}
              onBlur={() => saveHeaderText("title", title)}
              placeholder="ชื่อโปรเจค"
              className="h-10 w-full rounded-md border border-[#e2ddd0] bg-white px-3 text-body-sm font-medium text-text-primary focus:border-primary-600 focus:outline-none"
            />
          </label>
          <label className="space-y-1">
            <span className="text-caption text-text-secondary">Date / วันที่</span>
            <input
              type="date"
              value={docDate}
              disabled={!editable}
              onChange={(e) => {
                setDocDate(e.target.value);
                saveHeader({ docDate: e.target.value || null });
              }}
              className="h-10 w-full rounded-md border border-[#e2ddd0] bg-white px-3 text-body-sm text-text-primary focus:border-primary-600 focus:outline-none"
            />
          </label>
          <label className="space-y-1">
            <span className="text-caption text-text-secondary">
              Site / สถานที่
            </span>
            <input
              value={site}
              disabled={!editable}
              onChange={(e) => setSite(e.target.value)}
              onBlur={() => saveHeaderText("site", site)}
              placeholder="สถานที่ก่อสร้าง"
              className="h-10 w-full rounded-md border border-[#e2ddd0] bg-white px-3 text-body-sm text-text-primary focus:border-primary-600 focus:outline-none"
            />
          </label>
          <label className="space-y-1">
            <span className="text-caption text-text-secondary">
              Client / ลูกค้า
            </span>
            <input
              value={clientName}
              disabled={!editable}
              onChange={(e) => setClientName(e.target.value)}
              onBlur={() => saveHeaderText("clientName", clientName)}
              placeholder="ชื่อลูกค้า"
              className="h-10 w-full rounded-md border border-[#e2ddd0] bg-white px-3 text-body-sm text-text-primary focus:border-primary-600 focus:outline-none"
            />
          </label>
          <label className="space-y-1">
            <span className="text-caption text-text-secondary">
              เลขที่ / Quotation No.
            </span>
            <input
              value={docNo}
              disabled={!editable}
              onChange={(e) => setDocNo(e.target.value)}
              onBlur={() => saveHeaderText("docNo", docNo)}
              placeholder={doc.nextDocNo}
              className="h-10 w-full rounded-md border border-[#e2ddd0] bg-white px-3 text-body-sm text-text-primary focus:border-primary-600 focus:outline-none"
            />
          </label>
          <label className="space-y-1">
            <span className="text-caption text-text-secondary">
              เลขประจำตัวผู้เสียภาษี
            </span>
            <input
              value={clientTaxId}
              disabled={!editable}
              onChange={(e) => setClientTaxId(e.target.value)}
              onBlur={() => saveHeaderText("clientTaxId", clientTaxId)}
              placeholder="ของลูกค้า"
              className="h-10 w-full rounded-md border border-[#e2ddd0] bg-white px-3 text-body-sm text-text-primary focus:border-primary-600 focus:outline-none"
            />
          </label>
          <label className="space-y-1">
            <span className="text-caption text-text-secondary">ที่อยู่ลูกค้า</span>
            <input
              value={clientAddress}
              disabled={!editable}
              onChange={(e) => setClientAddress(e.target.value)}
              onBlur={() => saveHeaderText("clientAddress", clientAddress)}
              placeholder="ที่อยู่สำหรับออกเอกสาร"
              className="h-10 w-full rounded-md border border-[#e2ddd0] bg-white px-3 text-body-sm text-text-primary focus:border-primary-600 focus:outline-none"
            />
          </label>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={printLang}
            onChange={(e) => setPrintLang(parseQuoteLang(e.target.value))}
            aria-label="ภาษาของใบเสนอราคา"
            className="h-10 rounded-md border border-[#e2ddd0] bg-white px-3 text-body-sm text-text-primary focus:border-primary-600 focus:outline-none"
          >
            <option value="th">ไทย</option>
            <option value="en">English</option>
          </select>
          <Link
            // Carries the account, so it is right even before the save lands.
            href={`${printHref}?${new URLSearchParams({ lang: printLang, pay: payment.key })}`}
            target="_blank"
            className="inline-flex h-10 items-center justify-center rounded-md bg-primary-700 px-4 text-body-sm font-medium text-white transition-colors hover:bg-primary-600"
          >
            Export PDF
          </Link>
        </div>
      </div>

      {/* กำไร % for the whole BOQ */}
      {editable && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-[#ece7db] bg-white px-4 py-3 shadow-1">
          <span className="text-body-sm font-medium text-text-primary">
            กำไร
          </span>
          <div className="flex w-24 items-center gap-1">
            <DecimalInput
              value={defaultPct ?? 0}
              onCommit={(n) => {
                const pct = clampProfitPct(n);
                if (pct === (defaultPct ?? 0)) return;
                setDefaultPct(pct);
                saveHeader({ profitPct: pct });
              }}
              ariaLabel="กำไรตั้งต้น เปอร์เซ็นต์"
              className={`${cellInput} text-right tabular-nums`}
            />
            <span className="text-body-sm text-text-secondary">%</span>
          </div>
          <button
            type="button"
            onClick={applyProfitToAll}
            disabled={costedRows.length === 0}
            className="inline-flex h-9 items-center rounded-md border border-[#e2ddd0] bg-white px-3 text-body-sm font-medium text-text-primary hover:bg-[#faf8f3] disabled:cursor-not-allowed disabled:opacity-50"
          >
            ใช้กับทุกรายการที่มีต้นทุน
          </button>
          <span className="text-caption text-text-secondary">
            ราคาขาย = (ค่าวัสดุ + ค่าแรง) + กำไร % ของต้นทุน ·
            ต้นทุนและกำไรไม่แสดงในใบเสนอราคา
          </span>
        </div>
      )}

      {/* Line-item table */}
      <div className="overflow-x-auto rounded-lg border border-[#ece7db] bg-white shadow-1">
        <table className="w-full min-w-[1180px] text-left text-body-sm">
          <thead className="border-b border-[#f0ece2] text-caption font-medium uppercase tracking-wide text-text-secondary">
            <tr>
              <th className="px-2 py-3 w-32">Section</th>
              <th className="px-2 py-3">Description</th>
              <th className="px-2 py-3 w-24">Size</th>
              <th className="px-2 py-3 w-20">Qty</th>
              <th className="px-2 py-3 w-20">Unit</th>
              <th className="px-2 py-3 w-28">ค่าวัสดุ/หน่วย</th>
              <th className="px-2 py-3 w-28">ค่าแรง/หน่วย</th>
              <th className="px-2 py-3 w-20">กำไร %</th>
              <th className="px-2 py-3 w-28">ราคาขาย/หน่วย</th>
              <th className="px-2 py-3 w-32 text-right">Total</th>
              {editable && <th className="px-2 py-3 w-8" />}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#f0ece2]">
            {rows.length === 0 ? (
              <tr>
                <td
                  colSpan={editable ? 11 : 10}
                  className="px-4 py-8 text-center text-text-secondary"
                >
                  ยังไม่มีรายการ — กด “+ เพิ่มรายการ” เพื่อเริ่ม
                </td>
              </tr>
            ) : (
              rows.map((r) => (
                <tr key={r.id}>
                  <td className="px-2 py-2">
                    <input
                      value={r.sectionLabel}
                      disabled={!editable}
                      onChange={(e) =>
                        patchRow(r.id, { sectionLabel: e.target.value })
                      }
                      onBlur={() =>
                        saveLine(r.id, { sectionLabel: r.sectionLabel })
                      }
                      className={cellInput}
                    />
                  </td>
                  <td className="px-2 py-2">
                    <div className="space-y-1">
                      {editable && priceCatalog.length > 0 && (
                        <select
                          value=""
                          onChange={(e) => {
                            const picked = priceCatalog.find(
                              (p) => p.id === e.target.value,
                            );
                            if (!picked) return;
                            // ราคากลาง is cost; the price follows from it.
                            const {
                              materialCost,
                              laborCost,
                              profitPct,
                              unitPrice,
                            } = repriceLine(
                              { ...r, unitPrice: 0 },
                              {
                                materialCost: picked.materialCost,
                                laborCost: picked.laborCost,
                              },
                              defaultPct,
                            );
                            const patch = {
                              description: picked.name,
                              unit: picked.unit ?? r.unit,
                              materialCost,
                              laborCost,
                              profitPct,
                              unitPrice,
                            };
                            patchRow(r.id, patch);
                            saveLine(r.id, patch);
                          }}
                          className="w-full rounded-md border border-[#e2ddd0] bg-white px-2 py-1 text-caption text-text-secondary focus:border-primary-600 focus:outline-none"
                        >
                          <option value="">— เลือกจากราคากลาง —</option>
                          {priceCatalog.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name} (
                              {formatBaht(p.materialCost + p.laborCost, true)})
                            </option>
                          ))}
                        </select>
                      )}
                      <input
                        value={r.description}
                        disabled={!editable}
                        onChange={(e) =>
                          patchRow(r.id, { description: e.target.value })
                        }
                        onBlur={() =>
                          saveLine(r.id, { description: r.description })
                        }
                        className={cellInput}
                      />
                    </div>
                  </td>
                  <td className="px-2 py-2">
                    <input
                      value={r.size}
                      disabled={!editable}
                      onChange={(e) => patchRow(r.id, { size: e.target.value })}
                      onBlur={() => saveLine(r.id, { size: r.size })}
                      className={cellInput}
                    />
                  </td>
                  <td className="px-2 py-2">
                    <DecimalInput
                      value={r.quantity}
                      disabled={!editable}
                      onCommit={(quantity) => {
                        patchRow(r.id, { quantity });
                        saveLine(r.id, { quantity });
                      }}
                      className={cellInput}
                    />
                  </td>
                  <td className="px-2 py-2">
                    <input
                      value={r.unit}
                      disabled={!editable}
                      onChange={(e) => patchRow(r.id, { unit: e.target.value })}
                      onBlur={() => saveLine(r.id, { unit: r.unit })}
                      className={cellInput}
                    />
                  </td>
                  <td className="px-2 py-2">
                    <DecimalInput
                      value={r.materialCost}
                      disabled={!editable}
                      onCommit={(n) => {
                        const materialCost = round2(Math.max(0, n));
                        if (materialCost !== r.materialCost) {
                          reprice(r, { materialCost });
                        }
                      }}
                      ariaLabel="ค่าวัสดุต่อหน่วย"
                      className={`${cellInput} text-right tabular-nums`}
                    />
                  </td>
                  <td className="px-2 py-2">
                    <DecimalInput
                      value={r.laborCost}
                      disabled={!editable}
                      onCommit={(n) => {
                        const laborCost = round2(Math.max(0, n));
                        if (laborCost !== r.laborCost) {
                          reprice(r, { laborCost });
                        }
                      }}
                      ariaLabel="ค่าแรงต่อหน่วย"
                      className={`${cellInput} text-right tabular-nums`}
                    />
                  </td>
                  <td className="px-2 py-2">
                    <ProfitCell
                      line={r}
                      editable={editable}
                      onCommit={(profitPct) => reprice(r, { profitPct })}
                    />
                  </td>
                  <td className="px-2 py-2">
                    <DecimalInput
                      value={r.unitPrice}
                      disabled={!editable}
                      onCommit={(n) => {
                        const unitPrice = round2(n);
                        // Blur fires on every visit; only a real change
                        // takes the line off its กำไร %.
                        if (unitPrice === r.unitPrice) return;
                        const patch = { unitPrice, profitPct: null };
                        patchRow(r.id, patch);
                        saveLine(r.id, patch);
                      }}
                      ariaLabel="ราคาขายต่อหน่วย"
                      className={`${cellInput} text-right tabular-nums`}
                    />
                  </td>
                  <td className="px-2 py-2 text-right font-semibold tabular-nums text-text-primary">
                    {formatBaht(round2(r.quantity * r.unitPrice), true)}
                  </td>
                  {editable && (
                    <td className="px-2 py-2 text-center">
                      <button
                        type="button"
                        onClick={() => removeRow(r.id)}
                        aria-label="ลบรายการ"
                        className="text-text-secondary hover:text-danger"
                      >
                        ×
                      </button>
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {editable && (
        <button
          type="button"
          onClick={addRow}
          className="inline-flex h-10 items-center justify-center rounded-md border border-[#e2ddd0] bg-white px-4 text-body-sm font-medium text-text-primary transition-colors hover:bg-[#faf8f3]"
        >
          + เพิ่มรายการ
        </button>
      )}

      {/* Left: payment milestones + conditions · Right: totals */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="space-y-4">
          {/* Payment milestones (งวดงาน) */}
          <div className="rounded-lg border border-[#ece7db] bg-white p-5 shadow-1">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-body font-semibold text-text-primary">
                งวดการชำระเงิน
              </h3>
              <span
                className={`text-caption tabular-nums ${
                  milestonePct === 100
                    ? "text-success"
                    : milestones.length
                      ? "text-accent-600"
                      : "text-text-secondary"
                }`}
              >
                รวม {milestonePct}%
              </span>
            </div>

            {milestones.length === 0 ? (
              <p className="text-caption text-text-secondary">ยังไม่มีงวดงาน</p>
            ) : (
              <div className="space-y-2">
                {milestones.map((m, idx) => (
                  <div key={idx} className="flex flex-wrap items-center gap-2">
                    <span className="w-16 shrink-0 text-body-sm text-text-primary">
                      งวดที่ {idx + 1}
                    </span>
                    <div className="flex items-center gap-1">
                      <input
                        inputMode="decimal"
                        value={m.percent}
                        disabled={!editable}
                        onChange={(e) =>
                          setMilestone(idx, {
                            percent: Number(e.target.value) || 0,
                          })
                        }
                        onBlur={() => saveMilestones(milestones)}
                        className="h-9 w-20 rounded-md border border-[#e2ddd0] bg-[#f6f3ec] px-2 text-right text-body-sm tabular-nums focus:border-primary-600 focus:bg-white focus:outline-none"
                      />
                      <span className="text-caption text-text-secondary">
                        %
                      </span>
                    </div>
                    <span className="flex-1 text-right text-body-sm tabular-nums text-text-primary">
                      {formatBaht(
                        round2((totals.grandTotal * (m.percent || 0)) / 100),
                        true,
                      )}
                    </span>
                    {totals.grandTotal * m.percent > 0 && (
                      <a
                        href={`${printHref}/invoice/${idx + 1}?${new URLSearchParams({ pay: payment.key })}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`โหลดใบแจ้งหนี้งวดที่ ${idx + 1}`}
                        className="inline-flex h-9 shrink-0 items-center rounded-md border border-primary-700 px-3 text-body-sm font-medium text-primary-700 hover:bg-primary-100"
                      >
                        ใบแจ้งหนี้
                      </a>
                    )}
                    {editable && (
                      <button
                        type="button"
                        onClick={() => removeMilestone(idx)}
                        aria-label="ลบงวด"
                        className="shrink-0 text-text-secondary hover:text-danger"
                      >
                        ×
                      </button>
                    )}
                    <input
                      value={m.note ?? ""}
                      disabled={!editable}
                      onChange={(e) =>
                        setMilestone(idx, { note: e.target.value })
                      }
                      onBlur={() => saveMilestones(milestones)}
                      aria-label={`เงื่อนไขงวดที่ ${idx + 1}`}
                      placeholder="เงื่อนไขการชำระ เช่น ชำระเมื่อส่งมอบงานแล้วเสร็จ 100%"
                      className="h-9 w-full rounded-md border border-[#e2ddd0] bg-[#f6f3ec] px-2 text-body-sm focus:border-primary-600 focus:bg-white focus:outline-none"
                    />
                  </div>
                ))}
              </div>
            )}

            {editable && (
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={addMilestone}
                  className="inline-flex h-9 items-center rounded-md border border-[#e2ddd0] bg-white px-3 text-body-sm font-medium text-text-primary hover:bg-[#faf8f3]"
                >
                  + เพิ่มงวด
                </button>
                {milestones.length === 0 && (
                  <button
                    type="button"
                    onClick={seedDefaultMilestones}
                    className="inline-flex h-9 items-center rounded-md px-3 text-body-sm font-medium text-primary-700 hover:underline"
                  >
                    ใช้ค่าเริ่มต้น 40/30/20/10
                  </button>
                )}
              </div>
            )}
          </div>

          {/* The account the quotation asks to be paid into */}
          <div className="rounded-lg border border-[#ece7db] bg-white p-5 shadow-1">
            <label
              htmlFor="payment"
              className="mb-2 block text-body font-semibold text-text-primary"
            >
              ช่องทางชำระ
            </label>
            <select
              id="payment"
              value={payment.key}
              disabled={!canChoosePayment}
              onChange={(e) => choosePayment(e.target.value)}
              className="h-10 w-full rounded-md border border-[#e2ddd0] bg-white px-3 text-body-sm text-text-primary focus:border-primary-600 focus:outline-none"
            >
              {payments.map((p) => (
                <option key={p.key} value={p.key}>
                  {p.label}
                </option>
              ))}
            </select>
            <p className="mt-2 text-caption text-text-secondary">
              {payment.line}
            </p>
          </div>

          {/* Additional conditions (เงื่อนไขเพิ่มเติม) */}
          <div className="rounded-lg border border-[#ece7db] bg-white p-5 shadow-1">
            <label
              htmlFor="terms"
              className="mb-2 block text-body font-semibold text-text-primary"
            >
              เงื่อนไขเพิ่มเติม
            </label>
            <Textarea
              id="terms"
              value={terms}
              disabled={!editable}
              onChange={(e) => setTerms(e.target.value)}
              onBlur={() => saveHeader({ terms: terms.trim() })}
              rows={4}
              placeholder="เช่น ราคานี้ยืนราคา 30 วัน / รวมค่าขนส่ง / ไม่รวมงานรื้อถอน …"
            />
          </div>
        </div>

        <div className="w-full space-y-4 lg:max-w-sm lg:justify-self-end">
          {costs.cost > 0 && (
            <CostCard costs={costs} feeExcluded={fee ? totals.fee : 0} />
          )}
          <div className="rounded-lg border border-[#ece7db] bg-white p-5 shadow-1">
            <label className="flex items-center justify-between py-1.5 text-body-sm text-text-primary">
              คิด VAT 7%
              <input
                type="checkbox"
                checked={vat}
                disabled={!editable}
                onChange={(e) => {
                  setVat(e.target.checked);
                  saveHeader({ vatEnabled: e.target.checked });
                }}
                className="h-4 w-4 rounded border-border text-primary-700"
              />
            </label>
            <label className="flex items-center justify-between py-1.5 text-body-sm text-text-primary">
              ค่าดำเนินการ 10%
              <input
                type="checkbox"
                checked={fee}
                disabled={!editable}
                onChange={(e) => {
                  setFee(e.target.checked);
                  saveHeader({ feeEnabled: e.target.checked });
                }}
                className="h-4 w-4 rounded border-border text-primary-700"
              />
            </label>
            <label className="flex items-start justify-between gap-3 py-1.5 text-body-sm text-text-primary">
              <span>
                หัก WHT 3%
                <span className="block text-caption text-text-secondary">
                  บวกราคาคุม 3% เฉลี่ยลงทุกรายการ ให้ได้ยอดเท่าเดิมหลังถูกหัก
                </span>
              </span>
              <input
                type="checkbox"
                checked={wht}
                disabled={!editable}
                onChange={(e) => {
                  setWht(e.target.checked);
                  saveHeader({ whtEnabled: e.target.checked });
                }}
                className="mt-0.5 h-4 w-4 shrink-0 rounded border-border text-primary-700"
              />
            </label>

            <div className="mt-3 space-y-1.5 border-t border-[#f0ece2] pt-3">
              <div className="flex justify-between text-body-sm text-text-secondary">
                <span>{wht ? "ราคาตามที่กรอก" : "Subtotal"}</span>
                <span className="tabular-nums text-text-primary">
                  {formatBaht(totals.baseSubtotal, true)}
                </span>
              </div>
              {wht && (
                <>
                  <div className="flex justify-between text-body-sm text-text-secondary">
                    <span>บวกราคาคุม 3%</span>
                    <span className="tabular-nums text-text-primary">
                      + {formatBaht(totals.grossUp, true)}
                    </span>
                  </div>
                  <div className="flex justify-between text-body-sm text-text-secondary">
                    <span>Subtotal (ราคาที่เสนอ)</span>
                    <span className="tabular-nums text-text-primary">
                      {formatBaht(totals.subtotal, true)}
                    </span>
                  </div>
                </>
              )}
              {fee && (
                <div className="flex justify-between text-body-sm text-text-secondary">
                  <span>ค่าดำเนินการ 10%</span>
                  <span className="tabular-nums text-text-primary">
                    {formatBaht(totals.fee, true)}
                  </span>
                </div>
              )}
              {fee && (
                <div className="flex justify-between text-body-sm text-text-secondary">
                  <span>ยอดก่อน VAT</span>
                  <span className="tabular-nums text-text-primary">
                    {formatBaht(totals.preVat, true)}
                  </span>
                </div>
              )}
              {vat && (
                <div className="flex justify-between text-body-sm text-text-secondary">
                  <span>VAT 7%</span>
                  <span className="tabular-nums text-text-primary">
                    {formatBaht(totals.vat, true)}
                  </span>
                </div>
              )}
              <div className="flex justify-between border-t border-[#f0ece2] pt-2 text-body font-bold text-text-primary">
                <span>Grand Total</span>
                <span className="tabular-nums">
                  {formatBaht(totals.grandTotal, true)}
                </span>
              </div>
              {wht && (
                <div className="mt-2 rounded-md bg-[#faf8f3] p-2.5 text-caption text-text-secondary">
                  <p className="mb-1 font-medium text-text-primary">
                    ไม่แสดงในใบเสนอราคา (ข้อมูลภายใน)
                  </p>
                  <div className="flex justify-between">
                    <span>ลูกค้าหัก ณ ที่จ่าย 3%</span>
                    <span className="tabular-nums">
                      - {formatBaht(totals.wht, true)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>ได้รับจริง</span>
                    <span className="tabular-nums text-text-primary">
                      {formatBaht(totals.netReceived, true)}
                    </span>
                  </div>
                  <p className="mt-1">
                    คิดเป็นค่างานก่อน VAT{" "}
                    {formatBaht(round2(totals.preVat - totals.wht), true)}{" "}
                    เท่ากับยอด
                    {fee ? "ค่างาน + ค่าดำเนินการ" : "ค่างาน"}ที่ตั้งไว้
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-md">
        <label
          htmlFor="proposer"
          className="mb-1.5 block text-body-sm font-medium text-text-primary"
        >
          ผู้เสนอราคา
        </label>
        <input
          id="proposer"
          value={proposer}
          disabled={!editable}
          onChange={(e) => setProposer(e.target.value)}
          onBlur={() => saveHeader({ proposerName: proposer.trim() })}
          placeholder="ชื่อผู้เสนอราคา"
          className="h-11 w-full rounded-md border border-[#e2ddd0] bg-white px-3 text-body text-text-primary focus:border-primary-600 focus:outline-none"
        />
      </div>
    </div>
  );
}
