"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

import {
  addPaymentAction,
  deletePaymentAction,
  setPaymentDocNoAction,
  setPaymentVatInclusiveAction,
  setPaymentWhtAction,
} from "@/lib/projects/actions";
import type { ProjectPaymentItem } from "@/lib/projects/repository";
import { formatBaht } from "@/lib/format";
import { vatFromInclusiveAmount } from "@/lib/vat/calc";

const dateFmt = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
});

const METHOD_TH: Record<string, string> = {
  cash: "เงินสด",
  bank_transfer: "โอนเงิน",
  cheque: "เช็ค",
  card: "บัตร",
  upi: "UPI",
  other: "อื่นๆ",
};

const todayStr = () => new Date().toISOString().slice(0, 10);

/**
 * The 3% a client normally withholds, worked back from the cash received.
 *
 * On a VAT-inclusive bill the tax is 3% of the pre-VAT amount, so the cash
 * that lands is net × (1.07 − 0.03): 5,148 received means 4,950 of work and
 * 148.50 withheld. On a VAT-exclusive entry the recorded amount is already
 * the pre-VAT figure, so the tax is simply 3% of it.
 */
function suggestWht(p: ProjectPaymentItem): number {
  const base = p.vatInclusive ? p.amount / 1.04 : p.amount;
  return Math.round(base * 3) / 100;
}

export function ProjectPayments({
  projectId,
  payments,
  canEdit,
}: {
  projectId: string;
  payments: ProjectPaymentItem[];
  canEdit: boolean;
}) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(todayStr());
  const [method, setMethod] = useState("bank_transfer");
  const [note, setNote] = useState("");
  const [hasVat, setHasVat] = useState(false);
  const [vatAmount, setVatAmount] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [editingNo, setEditingNo] = useState<string | null>(null);
  const [docNo, setDocNo] = useState("");
  const [editingWht, setEditingWht] = useState<string | null>(null);
  const [wht, setWht] = useState("");

  const total = payments.reduce((s, p) => s + p.amount, 0);

  const saveWht = (paymentId: string, value: number) =>
    startTransition(async () => {
      const res = await setPaymentWhtAction(projectId, paymentId, value);
      if (res.ok) {
        setEditingWht(null);
        router.refresh();
      } else setError(res.error);
    });

  const saveDocNo = (paymentId: string, value?: string) =>
    startTransition(async () => {
      const res = await setPaymentDocNoAction(
        projectId,
        paymentId,
        value ?? docNo
      );
      if (res.ok) {
        setEditingNo(null);
        router.refresh();
      } else setError(res.error);
    });

  const toggleVat = (checked: boolean) => {
    setHasVat(checked);
    if (checked) {
      const amt = Number(amount);
      setVatAmount(amt > 0 ? String(vatFromInclusiveAmount(amt)) : "");
    } else {
      setVatAmount("");
    }
  };

  const submit = () => {
    const amt = Number(amount);
    if (!(amt > 0)) {
      setError("กรุณากรอกจำนวนเงิน");
      return;
    }
    setError(null);
    startTransition(async () => {
      const res = await addPaymentAction(projectId, {
        amount: amt,
        method,
        date,
        note,
        vatAmount: hasVat ? Number(vatAmount) || 0 : undefined,
      });
      if (res.ok) {
        setAmount("");
        setNote("");
        setDate(todayStr());
        setHasVat(false);
        setVatAmount("");
        router.refresh();
      } else {
        setError(res.error);
      }
    });
  };

  const remove = (paymentId: string) =>
    startTransition(async () => {
      await deletePaymentAction(projectId, paymentId);
      router.refresh();
    });

  const inputCls =
    "h-10 rounded-md border border-[#e2ddd0] bg-white px-3 text-body-sm text-text-primary focus:border-primary-600 focus:outline-none";

  return (
    <div className="space-y-4">
      {canEdit && (
        <div className="space-y-2">
          <div className="flex flex-wrap gap-2">
            <input
              type="number"
              min={0}
              step="0.01"
              inputMode="decimal"
              value={amount}
              onChange={(e) => {
                setAmount(e.target.value);
                if (hasVat) {
                  const amt = Number(e.target.value);
                  setVatAmount(amt > 0 ? String(vatFromInclusiveAmount(amt)) : "");
                }
              }}
              placeholder="จำนวนเงิน (฿)"
              className={`${inputCls} w-36`}
            />
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className={inputCls}
            />
            <select
              value={method}
              onChange={(e) => setMethod(e.target.value)}
              className={inputCls}
            >
              {Object.entries(METHOD_TH).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="หมายเหตุ (เช่น งวดที่ 1)"
              className={`${inputCls} min-w-40 flex-1`}
            />
            <button
              type="button"
              onClick={submit}
              className="inline-flex h-10 items-center rounded-md bg-primary-700 px-4 text-body-sm font-medium text-white hover:bg-primary-600"
            >
              บันทึกรับเงิน
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex h-9 items-center gap-2 text-body-sm text-text-primary">
              <input
                type="checkbox"
                checked={hasVat}
                onChange={(e) => toggleVat(e.target.checked)}
              />
              มี VAT (7%)
            </label>
            {hasVat && (
              <input
                type="number"
                min={0}
                step="0.01"
                value={vatAmount}
                onChange={(e) => setVatAmount(e.target.value)}
                placeholder="จำนวน VAT (บาท)"
                className={`${inputCls} w-36`}
              />
            )}
          </div>
          {error && <p className="text-caption text-danger">{error}</p>}
        </div>
      )}

      {payments.length === 0 ? (
        <p className="text-body-sm text-text-secondary">ยังไม่มีการรับเงิน</p>
      ) : (
        <>
          <ul className="divide-y divide-[#f0ece2]">
            {payments.map((p) => (
              <li
                key={p.id}
                className="flex items-center justify-between gap-3 py-2.5"
              >
                <div className="min-w-0">
                  <span className="font-semibold tabular-nums text-text-primary">
                    {formatBaht(p.amount, true)}
                  </span>
                  <span className="ml-2 text-caption text-text-secondary">
                    {dateFmt.format(new Date(p.date))}
                    {p.method ? ` · ${METHOD_TH[p.method] ?? p.method}` : ""}
                    {p.note ? ` · ${p.note}` : ""}
                  </span>
                  {/* The number printed on this งวด's documents. */}
                  <div className="mt-0.5 text-caption text-text-secondary">
                    {editingNo === p.id ? (
                      <span className="flex flex-wrap items-center gap-1.5">
                        <input
                          value={docNo}
                          onChange={(e) => setDocNo(e.target.value)}
                          placeholder={p.nextDocNo}
                          autoFocus
                          className="h-8 w-32 rounded-md border border-[#e2ddd0] bg-white px-2 text-caption text-text-primary focus:border-primary-600 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => saveDocNo(p.id)}
                          className="rounded-md bg-primary-700 px-2.5 py-1 font-medium text-white"
                        >
                          บันทึก
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingNo(null)}
                          className="px-1 text-text-secondary"
                        >
                          ยกเลิก
                        </button>
                      </span>
                    ) : (
                      <>
                        {p.docNo ? (
                          <>
                            เลขที่{" "}
                            <span className="text-text-primary">
                              {p.docNo}
                            </span>
                          </>
                        ) : (
                          <span className="text-text-disabled">
                            ยังไม่ออกเลขที่
                          </span>
                        )}
                        {canEdit && (
                          <>
                            {!p.docNo && (
                              <button
                                type="button"
                                onClick={() => saveDocNo(p.id, p.nextDocNo)}
                                className="ml-2 font-medium text-primary-600 hover:underline"
                              >
                                ออกเลขที่ {p.nextDocNo}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setEditingNo(p.id);
                                setDocNo(p.docNo ?? p.nextDocNo);
                              }}
                              className="ml-2 font-medium text-primary-600 hover:underline"
                            >
                              แก้ไข
                            </button>
                          </>
                        )}
                        {/* What the document does with VAT. */}
                        <span className="ml-2 text-text-disabled">·</span>{" "}
                        <span>
                          {p.vatInclusive ? "ราคารวม VAT" : "ราคาไม่รวม VAT"}
                        </span>
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() =>
                              startTransition(async () => {
                                const res = await setPaymentVatInclusiveAction(
                                  projectId,
                                  p.id,
                                  !p.vatInclusive
                                );
                                if (res.ok) router.refresh();
                                else setError(res.error);
                              })
                            }
                            className="ml-1.5 font-medium text-primary-600 hover:underline"
                          >
                            สลับ
                          </button>
                        )}
                      </>
                    )}
                  </div>
                  {/* What the client withheld. The row above is the cash that
                      arrived; this is what makes it add up to the bill. */}
                  <div className="mt-0.5 text-caption text-text-secondary">
                    {editingWht === p.id ? (
                      <span className="flex flex-wrap items-center gap-1.5">
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          inputMode="decimal"
                          value={wht}
                          onChange={(e) => setWht(e.target.value)}
                          placeholder="ยอดหัก ณ ที่จ่าย"
                          autoFocus
                          className="h-8 w-32 rounded-md border border-[#e2ddd0] bg-white px-2 text-caption text-text-primary focus:border-primary-600 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setWht(String(suggestWht(p)))}
                          className="font-medium text-primary-600 hover:underline"
                        >
                          หัก 3%
                        </button>
                        <button
                          type="button"
                          onClick={() => saveWht(p.id, Number(wht) || 0)}
                          className="rounded-md bg-primary-700 px-2.5 py-1 font-medium text-white"
                        >
                          บันทึก
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingWht(null)}
                          className="px-1 text-text-secondary"
                        >
                          ยกเลิก
                        </button>
                      </span>
                    ) : (
                      <>
                        {p.whtAmount > 0 ? (
                          <>
                            หัก ณ ที่จ่าย{" "}
                            <span className="text-text-primary">
                              {formatBaht(p.whtAmount, true)}
                            </span>{" "}
                            · ยอดบิล{" "}
                            <span className="text-text-primary">
                              {formatBaht(p.amount + p.whtAmount, true)}
                            </span>
                          </>
                        ) : (
                          <span className="text-text-disabled">
                            ไม่ถูกหัก ณ ที่จ่าย
                          </span>
                        )}
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingWht(p.id);
                              setWht(
                                p.whtAmount > 0
                                  ? String(p.whtAmount)
                                  : String(suggestWht(p))
                              );
                            }}
                            className="ml-2 font-medium text-primary-600 hover:underline"
                          >
                            แก้ไข
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  <Link
                    href={`/billing/${projectId}/${p.id}`}
                    target="_blank"
                    className="whitespace-nowrap text-caption text-primary-600 hover:underline"
                  >
                    ใบเสร็จ/ใบกำกับภาษี
                  </Link>
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => remove(p.id)}
                      aria-label="ลบรายการรับเงิน"
                      className="text-text-secondary hover:text-danger"
                    >
                      ×
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
          <div className="flex justify-between border-t border-[#f0ece2] pt-3 text-body-sm">
            <span className="font-medium text-text-secondary">รวมรับแล้ว</span>
            <span className="font-bold tabular-nums text-success">
              {formatBaht(total, true)}
            </span>
          </div>
        </>
      )}
    </div>
  );
}
