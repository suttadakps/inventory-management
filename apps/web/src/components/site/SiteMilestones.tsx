"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import {
  addMilestoneAction,
  addMilestoneApprovalAction,
  deleteMilestoneAction,
  restoreMilestoneAction,
  setMilestoneInspectionAction,
  setMilestoneProgressAction,
  setMilestoneStatusAction,
  setSiteLogStatusAction,
} from "@/lib/site/actions";
import type {
  SiteDailyLog,
  SiteLogItem,
  SiteMilestone,
} from "@/lib/site/repository";
import { StatusBadge, type StatusTone } from "@/components/ui/StatusBadge";
import { SignaturePad } from "@/components/site/SignaturePad";
import { SiteLogFiles } from "@/components/site/SiteLogFiles";
import { UndoToast } from "@/components/site/UndoToast";
import { SiteDailyLogs } from "@/components/site/SiteDailyLogs";

const STATUS: Record<string, { label: string; tone: StatusTone }> = {
  todo: { label: "ยังไม่เริ่ม", tone: "gray" },
  in_progress: { label: "กำลังทำ", tone: "navy" },
  blocked: { label: "ติดปัญหา", tone: "red" },
  done: { label: "เสร็จแล้ว", tone: "green" },
};

const STATUS_OPTIONS: { value: "todo" | "in_progress" | "done"; label: string }[] =
  [
    { value: "todo", label: "ยังไม่เริ่ม" },
    { value: "in_progress", label: "กำลังทำ" },
    { value: "done", label: "เสร็จแล้ว" },
  ];

const INSPECTION: Record<string, { label: string; tone: StatusTone }> = {
  not_required: { label: "ไม่ต้องตรวจ", tone: "gray" },
  pending: { label: "รอตรวจ", tone: "amber" },
  passed: { label: "ตรวจผ่าน", tone: "green" },
  failed: { label: "ต้องแก้ไข", tone: "red" },
};

const INSPECTION_OPTIONS: {
  value: "not_required" | "pending" | "passed" | "failed";
  label: string;
}[] = [
  { value: "not_required", label: "ไม่ต้องตรวจ" },
  { value: "pending", label: "รอตรวจ" },
  { value: "passed", label: "ตรวจผ่าน" },
  { value: "failed", label: "ต้องแก้ไข" },
];

/** Tap targets stay at 44px on a phone and tighten slightly on a desktop. */
const field =
  "h-11 w-full rounded-lg border border-[#e2ddd0] bg-white px-3 text-body-sm text-text-primary focus:border-primary-600 focus:outline-none sm:h-10";

const pill =
  "inline-flex h-10 items-center rounded-full border border-[#e2ddd0] bg-white px-3.5 text-body-sm font-medium text-text-primary active:bg-[#f3efe6]";

const TONE_SELECT: Record<StatusTone, string> = {
  navy: "bg-[#e3ecf7] text-primary-700 border-[#cbddf1]",
  tan: "bg-[#efe9dc] text-[#8a7a55] border-[#e2d9c3]",
  green: "bg-[#dcefe4] text-success border-[#c2e2ce]",
  amber: "bg-[#fbe4cf] text-[#a9791b] border-[#f3d1ae]",
  red: "bg-[#f7e0dc] text-danger border-[#efc9c2]",
  gray: "bg-[#ece9e2] text-neutral border-[#ddd8cc]",
};

const dateFmt = new Intl.DateTimeFormat("th-TH", {
  day: "numeric",
  month: "short",
  year: "2-digit",
});
const fmt = (s: string | null) => (s ? dateFmt.format(new Date(s)) : null);

/** "9 พ.ย. 69 – 20 พ.ย. 69", or just the one date a single-day step has. */
function formatRange(start: string | null, end: string | null): string {
  const s = fmt(start);
  const e = fmt(end);
  if (s && e) return s === e ? s : `${s} – ${e}`;
  return s ?? (e ? `กำหนด ${e}` : "");
}

const APPROVAL_LABEL: Record<string, { label: string; tone: StatusTone }> = {
  open: { label: "รออนุมัติ", tone: "amber" },
  waiting: { label: "กำลังพิจารณา", tone: "navy" },
  resolved: { label: "อนุมัติแล้ว", tone: "green" },
  rejected: { label: "ไม่อนุมัติ", tone: "red" },
  cancelled: { label: "ยกเลิก", tone: "gray" },
};

const decided = (s: string) => s === "resolved" || s === "rejected";

const todayStr = () => {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

export function SiteMilestones({
  projectId,
  milestones,
  log,
  dailyLogs,
  canEdit,
  canAnswer,
  myName,
  myId,
}: {
  projectId: string;
  milestones: SiteMilestone[];
  /** The whole site log; approvals are matched to their step from here. */
  log: SiteLogItem[];
  /** The project's daily notes, matched to their step the same way. */
  dailyLogs: SiteDailyLog[];
  canEdit: boolean;
  canAnswer: boolean;
  /** Prefilled as the approver so the common case is a single tap. */
  myName: string;
  /** Decides which attachments the viewer may remove. */
  myId: string;
}) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [items, setItems] = useState(milestones);
  const [name, setName] = useState("");
  const [due, setDue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [undo, setUndo] = useState<{ id: string; name: string } | null>(null);

  // The list is held locally so a tap feels instant, which means it has to be
  // re-synced whenever the server sends a new one — after an add, an undo or
  // any other refresh. Without this the optimistic copy quietly goes stale.
  const [seen, setSeen] = useState(milestones);
  if (seen !== milestones) {
    setSeen(milestones);
    setItems(milestones);
  }

  /** Which step has its detail panel open — one at a time keeps the list short. */
  const [openStep, setOpenStep] = useState<string | null>(null);
  const [prog, setProg] = useState({
    quantityDone: "",
    quantityTotal: "",
    quantityUnit: "",
    location: "",
    forecastEnd: "",
  });

  // Approval sub-state: which item is being answered, and the draft fields.
  const [answering, setAnswering] = useState<string | null>(null);
  const [approver, setApprover] = useState(myName);
  const [signedOn, setSignedOn] = useState(todayStr());
  const [signature, setSignature] = useState("");
  const [note, setNote] = useState("");
  const [askFor, setAskFor] = useState<string | null>(null);
  const [ask, setAsk] = useState({ title: "", ownerName: "", dueDate: "" });

  const approvalsByStep = useMemo(() => {
    const m = new Map<string, SiteLogItem[]>();
    for (const e of log) {
      if (e.kind !== "approval" || !e.milestoneId) continue;
      const list = m.get(e.milestoneId);
      if (list) list.push(e);
      else m.set(e.milestoneId, [e]);
    }
    return m;
  }, [log]);

  const notesByStep = useMemo(() => {
    const m = new Map<string, SiteDailyLog[]>();
    for (const n of dailyLogs) {
      const key = n.milestoneId;
      if (!key) continue;
      const list = m.get(key);
      if (list) list.push(n);
      else m.set(key, [n]);
    }
    return m;
  }, [dailyLogs]);

  const notesByEntry = useMemo(() => {
    const m = new Map<string, SiteDailyLog[]>();
    for (const n of dailyLogs) {
      const key = n.entryId;
      if (!key) continue;
      const list = m.get(key);
      if (list) list.push(n);
      else m.set(key, [n]);
    }
    return m;
  }, [dailyLogs]);

  const openProgress = (m: SiteMilestone) => {
    setOpenStep(m.id);
    setProg({
      quantityDone: m.quantityDone?.toString() ?? "",
      quantityTotal: m.quantityTotal?.toString() ?? "",
      quantityUnit: m.quantityUnit ?? "",
      location: m.location ?? "",
      forecastEnd: m.forecastEnd ?? "",
    });
  };

  const saveProgress = (id: string) =>
    startTransition(async () => {
      const res = await setMilestoneProgressAction(id, prog);
      if (res.ok) {
        setOpenStep(null);
        router.refresh();
      } else setError(res.error);
    });

  const setInspection = (
    m: SiteMilestone,
    value: "not_required" | "pending" | "passed" | "failed"
  ) =>
    startTransition(async () => {
      const res = await setMilestoneInspectionAction(m.id, value);
      if (!res.ok) setError(res.error);
      router.refresh();
    });

  const setStatus = (m: SiteMilestone, next: "todo" | "in_progress" | "done") => {
    // Optimistic: the tap should feel instant on a phone at the site.
    setItems((prev) =>
      prev.map((x) => (x.id === m.id ? { ...x, status: next } : x))
    );
    startTransition(async () => {
      const res = await setMilestoneStatusAction(projectId, m.id, next);
      if (!res.ok) setError(res.error);
      router.refresh();
    });
  };

  const remove = (m: SiteMilestone) => {
    setItems((prev) => prev.filter((x) => x.id !== m.id));
    setUndo({ id: m.id, name: m.name });
    startTransition(async () => {
      const res = await deleteMilestoneAction(projectId, m.id);
      if (!res.ok) {
        setError(res.error);
        setUndo(null);
      }
      router.refresh();
    });
  };

  const undoRemove = () => {
    if (!undo) return;
    const id = undo.id;
    setUndo(null);
    startTransition(async () => {
      const res = await restoreMilestoneAction(projectId, id);
      if (!res.ok) setError(res.error);
      router.refresh();
    });
  };

  const add = () => {
    const trimmed = name.trim();
    if (!trimmed) {
      setError("กรุณากรอกชื่อขั้นตอน");
      return;
    }
    setError(null);
    startTransition(async () => {
      const res = await addMilestoneAction(projectId, trimmed, due);
      if (res.ok) {
        setName("");
        setDue("");
        router.refresh();
      } else setError(res.error);
    });
  };

  const resetAnswer = () => {
    setAnswering(null);
    setNote("");
    setApprover(myName);
    setSignedOn(todayStr());
    setSignature("");
  };

  const answer = (id: string, status: "resolved" | "rejected") =>
    startTransition(async () => {
      const res = await setSiteLogStatusAction(id, status, {
        note,
        approverName: approver,
        decidedOn: signedOn,
        signature,
      });
      if (res.ok) {
        resetAnswer();
        router.refresh();
      } else setError(res.error);
    });

  const submitAsk = (milestoneId: string) =>
    startTransition(async () => {
      const res = await addMilestoneApprovalAction(
        projectId,
        milestoneId,
        ask.title,
        ask.ownerName,
        ask.dueDate
      );
      if (res.ok) {
        setAsk({ title: "", ownerName: "", dueDate: "" });
        setAskFor(null);
        router.refresh();
      } else setError(res.error);
    });

  return (
    <div className="space-y-3">
      {error && <p className="text-caption text-danger">{error}</p>}

      {items.length === 0 ? (
        <p className="text-body-sm text-text-secondary">
          ยังไม่มีการกำหนดขั้นตอน
        </p>
      ) : (
        <ol className="space-y-2">
          {items.map((m, i) => {
            const st = STATUS[m.status] ?? {
              label: m.status,
              tone: "gray" as StatusTone,
            };
            const insp = INSPECTION[m.inspection] ?? INSPECTION.not_required!;
            const approvals = approvalsByStep.get(m.id) ?? [];
            const waiting = approvals.filter((a) => !decided(a.status)).length;
            const isOpen = openStep === m.id;

            return (
              <li
                key={m.id}
                className="rounded-xl border border-[#ece7db] bg-white p-3"
              >
                {/* Header: number, name, status. Stacks rather than squeezes. */}
                <div className="flex items-start gap-2.5">
                  <span
                    className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-caption font-semibold ${
                      m.status === "done"
                        ? "bg-success text-white"
                        : "bg-[#ece9e2] text-text-secondary"
                    }`}
                  >
                    {m.status === "done" ? "✓" : i + 1}
                  </span>

                  <div className="min-w-0 flex-1">
                    <div
                      className={
                        m.status === "done"
                          ? "text-body-sm text-text-secondary line-through"
                          : "text-body-sm font-medium text-text-primary"
                      }
                    >
                      {m.name}
                    </div>

                    {(m.plannedStart || m.plannedEnd) && (
                      <div className="text-caption text-text-secondary">
                        {formatRange(m.plannedStart, m.plannedEnd)}
                      </div>
                    )}
                    {(m.location || m.forecastEnd) && (
                      <div className="text-caption text-text-secondary">
                        {m.location && <span>พื้นที่: {m.location}</span>}
                        {m.location && m.forecastEnd && " · "}
                        {m.forecastEnd && (
                          <span
                            className={
                              m.plannedEnd && m.forecastEnd > m.plannedEnd
                                ? "text-danger"
                                : undefined
                            }
                          >
                            คาดเสร็จ {fmt(m.forecastEnd)}
                          </span>
                        )}
                      </div>
                    )}
                    {m.description && (
                      <p className="mt-0.5 text-caption leading-snug text-text-secondary">
                        {m.description}
                      </p>
                    )}
                  </div>

                  <div className="shrink-0">
                    {canEdit ? (
                      <select
                        value={
                          m.status === "blocked" ? "in_progress" : m.status
                        }
                        onChange={(e) =>
                          setStatus(
                            m,
                            e.target.value as "todo" | "in_progress" | "done"
                          )
                        }
                        aria-label={`สถานะของ ${m.name}`}
                        className={`h-9 rounded-full border px-2.5 text-caption font-medium focus:outline-none ${
                          TONE_SELECT[st.tone]
                        }`}
                      >
                        {STATUS_OPTIONS.map((o) => (
                          <option key={o.value} value={o.value}>
                            {o.label}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <StatusBadge tone={st.tone}>{st.label}</StatusBadge>
                    )}
                  </div>
                </div>

                {m.quantityTotal !== null && m.quantityTotal > 0 && (
                  <div className="mt-2">
                    <div className="flex justify-between text-caption text-text-secondary">
                      <span>ทำได้</span>
                      <span className="tabular-nums text-text-primary">
                        {m.quantityDone ?? 0}/{m.quantityTotal} {m.quantityUnit}
                      </span>
                    </div>
                    <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-full bg-[#e7e1d5]">
                      <div
                        className="h-full rounded-full bg-primary-700"
                        style={{
                          width: `${Math.min(
                            100,
                            Math.round(
                              ((m.quantityDone ?? 0) / m.quantityTotal) * 100
                            )
                          )}%`,
                        }}
                      />
                    </div>
                  </div>
                )}

                <SiteDailyLogs
                  projectId={projectId}
                  target={{ milestoneId: m.id }}
                  logs={notesByStep.get(m.id) ?? []}
                  canEdit={canEdit}
                />

                {/* ---- Approvals recorded against this step ---------------- */}
                {(approvals.length > 0 || canEdit) && (
                  <div className="mt-2.5 rounded-lg bg-[#faf8f3] p-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-caption font-semibold text-text-primary">
                        รายการอนุมัติ
                      </span>
                      {waiting > 0 && (
                        <StatusBadge tone="amber">
                          รออนุมัติ {waiting}
                        </StatusBadge>
                      )}
                    </div>

                    {approvals.length === 0 ? (
                      <p className="mt-1 text-caption text-text-secondary">
                        ยังไม่มีรายการอนุมัติในขั้นตอนนี้
                      </p>
                    ) : (
                      <ul className="mt-1.5 space-y-2">
                        {approvals.map((a) => {
                          const lab =
                            APPROVAL_LABEL[a.status] ?? APPROVAL_LABEL.open!;
                          return (
                            <li
                              key={a.id}
                              className="rounded-md border border-[#ece7db] bg-white p-2.5"
                            >
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-body-sm font-medium text-text-primary">
                                  {a.title}
                                </span>
                                <StatusBadge tone={lab.tone}>
                                  {lab.label}
                                </StatusBadge>
                              </div>

                              <div className="mt-0.5 flex flex-wrap gap-x-3 text-caption text-text-secondary">
                                {a.ownerName && (
                                  <span>ผู้ตัดสินใจ: {a.ownerName}</span>
                                )}
                                {a.dueDate && (
                                  <span>ภายใน {fmt(a.dueDate)}</span>
                                )}
                              </div>

                              <SiteLogFiles
                                entryId={a.id}
                                files={a.files}
                                canAttach={canEdit || canAnswer}
                                canDeleteAny={canEdit}
                                myId={myId}
                              />

                              <SiteDailyLogs
                                projectId={projectId}
                                target={{ entryId: a.id }}
                                logs={notesByEntry.get(a.id) ?? []}
                                canEdit={canEdit}
                                compact
                              />

                              {decided(a.status) && (
                                <div className="mt-1.5 rounded-md bg-[#faf8f3] px-2.5 py-2">
                                  {a.signatureUrl && (
                                    /* Supabase Storage URLs vary per upload,
                                       so there is no remote pattern to set. */
                                    /* eslint-disable-next-line @next/next/no-img-element */
                                    <img
                                      src={a.signatureUrl}
                                      alt={`ลายเซ็น ${a.approverName ?? ""}`}
                                      className="mb-1 h-14 w-auto max-w-full object-contain"
                                    />
                                  )}
                                  <p className="text-caption text-text-primary">
                                    {a.status === "resolved"
                                      ? "อนุมัติโดย"
                                      : "ไม่อนุมัติโดย"}{" "}
                                    <span className="font-semibold">
                                      {a.approverName ??
                                        a.respondedByName ??
                                        "—"}
                                    </span>
                                    {a.respondedAt && (
                                      <span className="text-text-secondary">
                                        {" "}
                                        · {fmt(a.respondedAt)}
                                      </span>
                                    )}
                                  </p>
                                  {a.responseNote && (
                                    <p className="text-caption text-text-secondary">
                                      “{a.responseNote}”
                                    </p>
                                  )}
                                </div>
                              )}

                              {(canEdit || canAnswer) &&
                                !decided(a.status) &&
                                (answering === a.id ? (
                                  <div className="mt-2 space-y-2">
                                    <label className="block text-caption text-text-secondary">
                                      ชื่อผู้อนุมัติ
                                      <input
                                        value={approver}
                                        onChange={(e) =>
                                          setApprover(e.target.value)
                                        }
                                        placeholder="ชื่อ-นามสกุล"
                                        className={`mt-0.5 ${field}`}
                                      />
                                    </label>
                                    <label className="block text-caption text-text-secondary">
                                      วันที่อนุมัติ
                                      <input
                                        type="date"
                                        value={signedOn}
                                        onChange={(e) =>
                                          setSignedOn(e.target.value)
                                        }
                                        className={`mt-0.5 ${field}`}
                                      />
                                    </label>
                                    <SignaturePad
                                      value={signature}
                                      onChange={setSignature}
                                    />
                                    <input
                                      value={note}
                                      onChange={(e) => setNote(e.target.value)}
                                      placeholder="หมายเหตุ (ไม่บังคับ)"
                                      className={field}
                                    />
                                    <div className="flex flex-wrap gap-2">
                                      <button
                                        type="button"
                                        onClick={() => answer(a.id, "resolved")}
                                        className="inline-flex h-11 flex-1 items-center justify-center rounded-lg bg-success px-4 text-body-sm font-semibold text-white sm:h-10 sm:flex-none"
                                      >
                                        ยืนยันอนุมัติ
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => answer(a.id, "rejected")}
                                        className="inline-flex h-11 items-center justify-center rounded-lg border border-[#f0d4cf] px-4 text-body-sm font-medium text-danger sm:h-10"
                                      >
                                        ไม่อนุมัติ
                                      </button>
                                      <button
                                        type="button"
                                        onClick={resetAnswer}
                                        className="inline-flex h-11 items-center px-3 text-body-sm text-text-secondary sm:h-10"
                                      >
                                        ยกเลิก
                                      </button>
                                    </div>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setAnswering(a.id);
                                      setApprover(myName);
                                      setSignedOn(todayStr());
                                      setSignature("");
                                      setNote("");
                                    }}
                                    className="mt-2 inline-flex h-10 w-full items-center justify-center rounded-lg bg-primary-700 px-4 text-body-sm font-semibold text-white active:bg-primary-600 sm:w-auto"
                                  >
                                    Approve
                                  </button>
                                ))}
                            </li>
                          );
                        })}
                      </ul>
                    )}

                    {canEdit &&
                      (askFor === m.id ? (
                        <div className="mt-2 space-y-2">
                          <input
                            value={ask.title}
                            onChange={(e) =>
                              setAsk((f) => ({ ...f, title: e.target.value }))
                            }
                            placeholder="ขออนุมัติเรื่อง เช่น ตัวอย่างกระเบื้องห้องน้ำ"
                            className={field}
                          />
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                            <input
                              value={ask.ownerName}
                              onChange={(e) =>
                                setAsk((f) => ({
                                  ...f,
                                  ownerName: e.target.value,
                                }))
                              }
                              placeholder="ผู้ตัดสินใจ"
                              className={field}
                            />
                            <input
                              type="date"
                              value={ask.dueDate}
                              onChange={(e) =>
                                setAsk((f) => ({
                                  ...f,
                                  dueDate: e.target.value,
                                }))
                              }
                              className={field}
                            />
                          </div>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => submitAsk(m.id)}
                              className="inline-flex h-11 flex-1 items-center justify-center rounded-lg bg-primary-700 px-4 text-body-sm font-semibold text-white sm:h-10 sm:flex-none"
                            >
                              บันทึก
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setAskFor(null);
                                setAsk({
                                  title: "",
                                  ownerName: "",
                                  dueDate: "",
                                });
                              }}
                              className="inline-flex h-11 items-center px-3 text-body-sm text-text-secondary sm:h-10"
                            >
                              ยกเลิก
                            </button>
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setAskFor(m.id)}
                          className="mt-2 text-caption font-semibold text-primary-700"
                        >
                          + เพิ่มรายการขออนุมัติ
                        </button>
                      ))}
                  </div>
                )}

                {/* ---- Actions row ---------------------------------------- */}
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  {canEdit ? (
                    <select
                      value={m.inspection}
                      onChange={(e) =>
                        setInspection(
                          m,
                          e.target.value as
                            | "not_required"
                            | "pending"
                            | "passed"
                            | "failed"
                        )
                      }
                      aria-label={`สถานะตรวจของ ${m.name}`}
                      className={`h-10 rounded-full border px-3 text-caption font-medium focus:outline-none ${
                        TONE_SELECT[insp.tone]
                      }`}
                    >
                      {INSPECTION_OPTIONS.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  ) : (
                    m.inspection !== "not_required" && (
                      <StatusBadge tone={insp.tone}>{insp.label}</StatusBadge>
                    )
                  )}

                  {canEdit && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          isOpen ? setOpenStep(null) : openProgress(m)
                        }
                        className={pill}
                      >
                        {isOpen ? "ปิด" : "บันทึกผลงาน/พื้นที่"}
                      </button>
                      <button
                        type="button"
                        onClick={() => remove(m)}
                        aria-label={`ลบ ${m.name}`}
                        className="ml-auto inline-flex h-10 w-10 items-center justify-center rounded-full text-text-secondary active:bg-[#f7e0dc] active:text-danger"
                      >
                        ×
                      </button>
                    </>
                  )}
                </div>

                {isOpen && canEdit && (
                  <div className="mt-2.5 grid grid-cols-2 gap-2 rounded-lg bg-[#faf8f3] p-3 sm:grid-cols-5">
                    <label className="text-caption text-text-secondary">
                      ทำได้
                      <input
                        value={prog.quantityDone}
                        onChange={(e) =>
                          setProg((f) => ({
                            ...f,
                            quantityDone: e.target.value,
                          }))
                        }
                        inputMode="decimal"
                        className={`mt-0.5 ${field}`}
                      />
                    </label>
                    <label className="text-caption text-text-secondary">
                      ทั้งหมด
                      <input
                        value={prog.quantityTotal}
                        onChange={(e) =>
                          setProg((f) => ({
                            ...f,
                            quantityTotal: e.target.value,
                          }))
                        }
                        inputMode="decimal"
                        className={`mt-0.5 ${field}`}
                      />
                    </label>
                    <label className="text-caption text-text-secondary">
                      หน่วย
                      <input
                        value={prog.quantityUnit}
                        onChange={(e) =>
                          setProg((f) => ({
                            ...f,
                            quantityUnit: e.target.value,
                          }))
                        }
                        placeholder="ตร.ม."
                        className={`mt-0.5 ${field}`}
                      />
                    </label>
                    <label className="col-span-2 text-caption text-text-secondary sm:col-span-1">
                      พื้นที่/ชั้น/ห้อง
                      <input
                        value={prog.location}
                        onChange={(e) =>
                          setProg((f) => ({ ...f, location: e.target.value }))
                        }
                        placeholder="ชั้น 2 ห้องนอน 1"
                        className={`mt-0.5 ${field}`}
                      />
                    </label>
                    <label className="col-span-2 text-caption text-text-secondary sm:col-span-1">
                      คาดว่าจะเสร็จ
                      <input
                        type="date"
                        value={prog.forecastEnd}
                        onChange={(e) =>
                          setProg((f) => ({
                            ...f,
                            forecastEnd: e.target.value,
                          }))
                        }
                        className={`mt-0.5 ${field}`}
                      />
                    </label>
                    <div className="col-span-2 sm:col-span-5">
                      <button
                        type="button"
                        onClick={() => saveProgress(m.id)}
                        className="inline-flex h-11 w-full items-center justify-center rounded-lg bg-primary-700 px-4 text-body-sm font-semibold text-white sm:h-10 sm:w-auto"
                      >
                        บันทึก
                      </button>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}

      {canEdit && (
        <div className="space-y-2 border-t border-[#f0ece2] pt-3">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="เพิ่มขั้นตอน เช่น ติดตั้งฝ้า"
            className={field}
          />
          <div className="flex gap-2">
            <input
              type="date"
              value={due}
              onChange={(e) => setDue(e.target.value)}
              className={`${field} flex-1`}
            />
            <button
              type="button"
              onClick={add}
              className="inline-flex h-11 shrink-0 items-center rounded-lg bg-primary-700 px-5 text-body-sm font-semibold text-white sm:h-10"
            >
              เพิ่ม
            </button>
          </div>
        </div>
      )}

      {undo && (
        <UndoToast
          message={`ลบขั้นตอน "${undo.name}" แล้ว`}
          onUndo={undoRemove}
          onDismiss={() => setUndo(null)}
        />
      )}
    </div>
  );
}
