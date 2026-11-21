"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import {
  addSiteLogAction,
  deleteSiteLogAction,
  restoreSiteLogAction,
  setSiteLogStatusAction,
  setSiteLogVisibilityAction,
  uploadSiteLogFileAction,
  type SiteLogFormInput,
} from "@/lib/site/actions";
import { downscale } from "@/lib/site/downscale";
import type {
  SiteDailyLog,
  SiteLogItem,
  SiteLogKind,
  SiteLogStatus,
  SiteMilestone,
} from "@/lib/site/repository";
import { StatusBadge, type StatusTone } from "@/components/ui/StatusBadge";
import { SignaturePad } from "@/components/site/SignaturePad";
import { SiteLogFiles } from "@/components/site/SiteLogFiles";
import { UndoToast } from "@/components/site/UndoToast";
import { SiteDailyLogs } from "@/components/site/SiteDailyLogs";
import { Linkify } from "@/components/site/Linkify";

/**
 * The six lists a site update has to carry besides the milestones. They share
 * a row shape, so they share one component and differ only in which extra
 * fields the form shows and what the status words mean.
 */
const KINDS: {
  key: SiteLogKind;
  label: string;
  blank: string;
  /** Which optional columns this kind actually uses. */
  fields: (
    | "days"
    | "cost"
    | "ref"
    | "revision"
    | "approved"
    | "ordered"
    | "eta"
    | "arrived"
    | "audience"
  )[];
  dueLabel: string;
  ownerLabel: string;
  /**
   * A drawing register is a record of what is current, not a task: it has no
   * state to move through, no date it is late against, and no day-by-day
   * work. These switch those three off for แบบ/เอกสาร.
   */
  hasStatus?: boolean;
  hasDue?: boolean;
  hasDaily?: boolean;
}[] = [
  {
    key: "issue",
    label: "ปัญหา/ติดขัด",
    blank: "ไม่มีปัญหาค้างอยู่",
    fields: [],
    dueLabel: "แก้ภายใน",
    ownerLabel: "ผู้รับผิดชอบ",
  },
  {
    key: "approval",
    label: "รออนุมัติ/รอคำตอบ",
    blank: "ไม่มีรายการรอคำตอบ",
    fields: [],
    dueLabel: "ต้องการคำตอบภายใน",
    ownerLabel: "ผู้ตัดสินใจ",
  },
  {
    key: "variation",
    label: "งานเปลี่ยนแปลง",
    blank: "ไม่มีงานเปลี่ยนแปลง",
    fields: ["days", "cost", "ref"],
    dueLabel: "ต้องการคำตอบภายใน",
    ownerLabel: "ผู้เสนอ",
  },
  {
    key: "material",
    label: "วัสดุ/อุปกรณ์",
    blank: "ไม่มีรายการวัสดุที่ติดตาม",
    fields: ["ordered", "eta", "arrived"],
    dueLabel: "ต้องใช้ภายใน",
    ownerLabel: "ผู้สั่งซื้อ",
  },
  {
    key: "document",
    label: "แบบ/เอกสาร",
    blank: "ยังไม่มีแบบที่บันทึกไว้",
    fields: ["revision", "approved", "ref", "audience"],
    dueLabel: "ต้องใช้ภายใน",
    ownerLabel: "ผู้จัดทำ",
    hasStatus: false,
    hasDue: false,
    hasDaily: false,
  },
  {
    key: "lookahead",
    label: "แผนช่วงถัดไป",
    blank: "ยังไม่มีแผนช่วงถัดไป",
    fields: [],
    dueLabel: "สัปดาห์/วันที่",
    ownerLabel: "ทีมที่รับผิดชอบ",
  },
];

const STATUS_LABEL: Record<
  SiteLogKind,
  Partial<Record<SiteLogStatus, string>>
> = {
  issue: { open: "ยังไม่แก้", waiting: "กำลังแก้", resolved: "แก้แล้ว" },
  approval: { open: "รอคำตอบ", waiting: "กำลังพิจารณา", resolved: "อนุมัติแล้ว", rejected: "ไม่อนุมัติ" },
  variation: { open: "เสนอแล้ว", waiting: "รออนุมัติ", resolved: "อนุมัติแล้ว", rejected: "ไม่อนุมัติ" },
  material: { open: "ยังไม่สั่ง", waiting: "สั่งแล้ว รอของ", resolved: "ของถึงแล้ว" },
  document: { open: "ร่าง", waiting: "รออนุมัติ", resolved: "ใช้ฉบับนี้", rejected: "ยกเลิก" },
  lookahead: { open: "วางแผนไว้", waiting: "กำลังทำ", resolved: "เสร็จแล้ว" },
};

const STATUS_TONE: Record<SiteLogStatus, StatusTone> = {
  open: "amber",
  waiting: "navy",
  resolved: "green",
  rejected: "red",
  cancelled: "gray",
};

const dateFmt = new Intl.DateTimeFormat("th-TH", {
  day: "numeric",
  month: "short",
  year: "2-digit",
});
const fmt = (s: string | null) => (s ? dateFmt.format(new Date(s)) : null);

const inputCls =
  "h-10 w-full rounded-md border border-[#e2ddd0] bg-white px-3 text-body-sm text-text-primary focus:border-primary-600 focus:outline-none";

const todayStr = () => {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

/**
 * Who a document may be shown to. Owner and admin are left out on purpose:
 * they always see, so offering them would be a tickbox that does nothing.
 */
const AUDIENCE: { value: string; label: string }[] = [
  { value: "ae", label: "AE / ผู้จัดการโปรเจค" },
  { value: "site_engineer", label: "วิศวกรหน้างาน" },
  { value: "worker", label: "ช่าง / คนงาน" },
  { value: "client", label: "ลูกค้า" },
];

const audienceLabel = (roles: string[]): string => {
  if (roles.length === 0) return "ทุกคนในโปรเจค";
  return AUDIENCE.filter((a) => roles.includes(a.value))
    .map((a) => a.label)
    .join(", ");
};

/** Chips for picking an audience, shared by the add form and the edit row. */
function AudiencePicker({
  value,
  onChange,
}: {
  value: string[];
  onChange: (next: string[]) => void;
}) {
  // An empty stored list means everyone, which is every chip ticked here.
  const on = (role: string) => value.length === 0 || value.includes(role);

  const toggle = (role: string) => {
    const current = value.length === 0 ? AUDIENCE.map((a) => a.value) : value;
    const next = current.includes(role)
      ? current.filter((r) => r !== role)
      : [...current, role];
    onChange(next);
  };

  return (
    <div>
      <p className="text-caption text-text-secondary">
        ผู้มีสิทธิ์มองเห็น{" "}
        <span className="text-text-disabled">
          (เจ้าของบริษัทและผู้ดูแลระบบเห็นเสมอ)
        </span>
      </p>
      <div className="mt-1 flex flex-wrap gap-1.5">
        {AUDIENCE.map((a) => (
          <button
            key={a.value}
            type="button"
            onClick={() => toggle(a.value)}
            aria-pressed={on(a.value)}
            className={`inline-flex h-9 items-center rounded-full border px-3 text-caption font-medium transition-colors ${
              on(a.value)
                ? "border-primary-700 bg-primary-700 text-white"
                : "border-[#e2ddd0] bg-white text-text-secondary"
            }`}
          >
            {on(a.value) ? "✓ " : ""}
            {a.label}
          </button>
        ))}
      </div>
      {value.length === 0 ? (
        <p className="mt-1 text-caption text-text-secondary">
          ตอนนี้: ทุกคนในโปรเจคเห็นได้
        </p>
      ) : (
        <p className="mt-1 text-caption text-text-secondary">
          ตอนนี้: {audienceLabel(value)} เท่านั้น
        </p>
      )}
    </div>
  );
}

const EMPTY: SiteLogFormInput = {
  kind: "issue",
  title: "",
  detail: "",
  ownerName: "",
  dueDate: "",
  milestoneId: "",
  daysImpact: "",
  costImpact: "",
  refDoc: "",
  revision: "",
  approvedAt: "",
  orderedAt: "",
  etaAt: "",
  arrivedAt: "",
  visibleRoles: [],
};

/** True once the due date has passed and the item is still unanswered. */
function isLate(item: SiteLogItem): boolean {
  if (!item.dueDate) return false;
  if (item.status === "resolved" || item.status === "rejected") return false;
  return new Date(item.dueDate) < new Date(new Date().toDateString());
}

export function SiteLog({
  projectId,
  log,
  dailyLogs,
  milestones,
  canEdit,
  canAnswer,
  canSeeCost,
  canSetAudience,
  myName,
  myId,
}: {
  projectId: string;
  log: SiteLogItem[];
  /** The project's daily notes; each entry picks out its own. */
  dailyLogs: SiteDailyLog[];
  milestones: SiteMilestone[];
  canEdit: boolean;
  canAnswer: boolean;
  canSeeCost: boolean;
  /**
   * Owner only. Gates the audience control *and* the line showing it — who
   * a document is kept from is itself not for everyone to read.
   */
  canSetAudience: boolean;
  /** Prefilled as the name credited with an approval. */
  myName: string;
  /** Decides which attachments the viewer may remove. */
  myId: string;
}) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [active, setActive] = useState<SiteLogKind>("issue");
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState<SiteLogFormInput>(EMPTY);
  const [answering, setAnswering] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [approver, setApprover] = useState(myName);
  const [signedOn, setSignedOn] = useState(todayStr());
  const [signature, setSignature] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [undo, setUndo] = useState<{ id: string; title: string } | null>(null);
  const [editingAudience, setEditingAudience] = useState<string | null>(null);
  const [audienceDraft, setAudienceDraft] = useState<string[]>([]);
  const [picked, setPicked] = useState<File[]>([]);
  const [saving, setSaving] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const found = KINDS.find((k) => k.key === active)!;
  const spec = {
    ...found,
    hasStatus: found.hasStatus !== false,
    hasDue: found.hasDue !== false,
    hasDaily: found.hasDaily !== false,
  };
  const items = useMemo(
    () => log.filter((e) => e.kind === active),
    [log, active]
  );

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

  /** Kinds without a status have nothing outstanding to count. */
  const openCount = (kind: SiteLogKind) => {
    const k = KINDS.find((x) => x.key === kind);
    if (k?.hasStatus === false) return 0;
    return log.filter(
      (e) =>
        e.kind === kind && e.status !== "resolved" && e.status !== "rejected"
    ).length;
  };

  const set = <K extends keyof SiteLogFormInput>(
    k: K,
    v: SiteLogFormInput[K]
  ) => setForm((f) => ({ ...f, [k]: v }));

  /**
   * Saves the entry, then pushes its files up one request at a time: a set
   * of them together would clear the serverless body limit, and the entry
   * itself should survive a file that fails.
   */
  const submit = async () => {
    if (!form.title.trim()) {
      setError("กรุณากรอกหัวข้อ");
      return;
    }
    setError(null);
    setSaving("กำลังบันทึก…");

    const res = await addSiteLogAction(projectId, { ...form, kind: active });
    if (!res.ok) {
      setError(res.error);
      setSaving(null);
      return;
    }

    let failed = 0;
    let why = "";
    for (let i = 0; i < picked.length; i++) {
      setSaving(`กำลังอัพโหลดไฟล์ ${i + 1}/${picked.length}…`);
      const small = await downscale(picked[i]!);
      const fd = new FormData();
      fd.set("entryId", res.entryId);
      fd.set("file", small);
      const up = await uploadSiteLogFileAction(fd);
      if (!up.ok) {
        failed += 1;
        if (!why) why = up.error;
      }
    }

    setSaving(null);
    setForm(EMPTY);
    setPicked([]);
    if (fileRef.current) fileRef.current.value = "";
    setAdding(false);
    // Keep the reason the first one failed; a bare count sends people back
    // round the same upload without knowing what to change.
    if (failed > 0)
      setError(`บันทึกรายการแล้ว แต่ไฟล์ไม่ขึ้น ${failed} ไฟล์ — ${why}`);
    router.refresh();
  };

  const resetAnswer = () => {
    setAnswering(null);
    setNote("");
    setApprover(myName);
    setSignedOn(todayStr());
    setSignature("");
  };

  const answer = (id: string, status: SiteLogStatus) =>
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

  const saveAudience = (id: string) =>
    startTransition(async () => {
      const res = await setSiteLogVisibilityAction(id, audienceDraft);
      if (res.ok) {
        setEditingAudience(null);
        router.refresh();
      } else setError(res.error);
    });

  const remove = (item: SiteLogItem) =>
    startTransition(async () => {
      const res = await deleteSiteLogAction(item.id);
      if (res.ok) setUndo({ id: item.id, title: item.title });
      else setError(res.error);
      router.refresh();
    });

  const undoRemove = () => {
    if (!undo) return;
    const id = undo.id;
    setUndo(null);
    startTransition(async () => {
      const res = await restoreSiteLogAction(id);
      if (!res.ok) setError(res.error);
      router.refresh();
    });
  };

  return (
    <div className="space-y-4">
      {/* Kind switcher, with a count of what is still outstanding. */}
      <div className="-mx-1 flex gap-1 overflow-x-auto pb-1">
        {KINDS.map((k) => {
          const n = openCount(k.key);
          const on = k.key === active;
          return (
            <button
              key={k.key}
              type="button"
              onClick={() => {
                setActive(k.key);
                setAdding(false);
                setError(null);
              }}
              className={`shrink-0 rounded-full px-3 py-1.5 text-body-sm font-medium transition-colors ${
                on
                  ? "bg-primary-700 text-white"
                  : "bg-[#f0ece2] text-text-secondary hover:bg-[#e7e1d5]"
              }`}
            >
              {k.label}
              {n > 0 && (
                <span
                  className={`ml-1.5 rounded-full px-1.5 text-caption tabular-nums ${
                    on ? "bg-white/25" : "bg-white text-text-primary"
                  }`}
                >
                  {n}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {error && <p className="text-caption text-danger">{error}</p>}

      {items.length === 0 ? (
        <p className="text-body-sm text-text-secondary">{spec.blank}</p>
      ) : (
        <ul className="divide-y divide-[#f0ece2]">
          {items.map((e) => {
            const late = spec.hasDue && isLate(e);
            const label =
              STATUS_LABEL[e.kind][e.status] ?? e.status;
            return (
              <li key={e.id} className="py-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-body-sm font-medium text-text-primary">
                        {e.title}
                      </span>
                      {spec.hasStatus && (
                        <StatusBadge tone={STATUS_TONE[e.status]}>
                          {label}
                        </StatusBadge>
                      )}
                      {late && <StatusBadge tone="red">เลยกำหนด</StatusBadge>}
                    </div>

                    {e.detail && (
                      <p className="mt-0.5 whitespace-pre-line text-caption leading-snug text-text-secondary">
                        <Linkify text={e.detail} />
                      </p>
                    )}

                    <div className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5 text-caption text-text-secondary">
                      {e.milestoneName && <span>งาน: {e.milestoneName}</span>}
                      {e.ownerName && (
                        <span>
                          {spec.ownerLabel}: {e.ownerName}
                        </span>
                      )}
                      {spec.hasDue && e.dueDate && (
                        <span className={late ? "text-danger" : undefined}>
                          {spec.dueLabel} {fmt(e.dueDate)}
                        </span>
                      )}
                      {e.daysImpact !== null && (
                        <span>กระทบเวลา +{e.daysImpact} วัน</span>
                      )}
                      {canSeeCost && e.costImpact !== null && (
                        <span>
                          กระทบราคา{" "}
                          {e.costImpact.toLocaleString("th-TH", {
                            minimumFractionDigits: 2,
                          })}{" "}
                          บาท
                        </span>
                      )}
                      {e.revision && <span>Revision {e.revision}</span>}
                      {e.approvedAt && <span>อนุมัติ {fmt(e.approvedAt)}</span>}
                      {e.orderedAt && <span>สั่ง {fmt(e.orderedAt)}</span>}
                      {e.etaAt && <span>กำหนดเข้า {fmt(e.etaAt)}</span>}
                      {e.arrivedAt && (
                        <span className="text-success">
                          เข้าจริง {fmt(e.arrivedAt)}
                        </span>
                      )}
                      {e.refDoc && (
                        <span className="min-w-0">
                          อ้างอิง: <Linkify text={e.refDoc} />
                        </span>
                      )}
                    </div>

                    <SiteLogFiles
                      entryId={e.id}
                      files={e.files}
                      canAttach={canEdit || canAnswer}
                      canDeleteAny={canEdit}
                      myId={myId}
                    />

                    {spec.fields.includes("audience") && canSetAudience && (
                      <div className="mt-1.5">
                        {editingAudience === e.id ? (
                          <div className="rounded-lg border border-[#ece7db] p-2.5">
                            <AudiencePicker
                              value={audienceDraft}
                              onChange={setAudienceDraft}
                            />
                            <div className="mt-2 flex gap-2">
                              <button
                                type="button"
                                onClick={() => saveAudience(e.id)}
                                className="inline-flex h-9 items-center rounded-lg bg-primary-700 px-4 text-body-sm font-semibold text-white"
                              >
                                บันทึก
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingAudience(null)}
                                className="inline-flex h-9 items-center px-3 text-body-sm text-text-secondary"
                              >
                                ยกเลิก
                              </button>
                            </div>
                          </div>
                        ) : (
                          <p className="text-caption text-text-secondary">
                            👁 เห็นได้:{" "}
                            <span className="text-text-primary">
                              {audienceLabel(e.visibleRoles)}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingAudience(e.id);
                                setAudienceDraft(e.visibleRoles);
                              }}
                              className="ml-2 font-semibold text-primary-700"
                            >
                              เปลี่ยน
                            </button>
                          </p>
                        )}
                      </div>
                    )}

                    {/* An approval is answered, not worked on day by day. */}
                    {spec.hasDaily && e.kind !== "approval" && (
                      <SiteDailyLogs
                        projectId={projectId}
                        target={{ entryId: e.id }}
                        logs={notesByEntry.get(e.id) ?? []}
                        canEdit={canEdit}
                        compact
                      />
                    )}

                    {(e.responseNote ||
                      e.approverName ||
                      e.respondedByName ||
                      e.signatureUrl) && (
                      <div className="mt-1 rounded-md bg-[#faf8f3] px-2 py-1.5 text-caption text-text-secondary">
                        {e.signatureUrl && (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img
                            src={e.signatureUrl}
                            alt={`ลายเซ็น ${e.approverName ?? ""}`}
                            className="mb-1 h-14 w-auto max-w-full object-contain"
                          />
                        )}
                        {e.responseNote}
                        {(e.approverName ?? e.respondedByName) && (
                          <span className="block text-text-primary">
                            — {e.approverName ?? e.respondedByName}
                            {e.respondedAt && (
                              <span className="text-text-secondary">
                                {" "}
                                · {fmt(e.respondedAt)}
                              </span>
                            )}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => remove(e)}
                      aria-label={`ลบ ${e.title}`}
                      className="shrink-0 text-text-secondary hover:text-danger"
                    >
                      ×
                    </button>
                  )}
                </div>

                {/* Answering: the one write a client role has. */}
                {spec.hasStatus &&
                  (canEdit || canAnswer) &&
                  e.status !== "resolved" &&
                  e.status !== "rejected" && (
                    <div className="mt-2">
                      {answering === e.id ? (
                        <div className="space-y-2">
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                            <label className="block text-caption text-text-secondary">
                              ชื่อผู้อนุมัติ / ผู้ตอบ
                              <input
                                value={approver}
                                onChange={(ev) => setApprover(ev.target.value)}
                                placeholder="ชื่อ-นามสกุล"
                                className={`mt-0.5 ${inputCls}`}
                              />
                            </label>
                            <label className="block text-caption text-text-secondary">
                              วันที่
                              <input
                                type="date"
                                value={signedOn}
                                onChange={(ev) => setSignedOn(ev.target.value)}
                                className={`mt-0.5 ${inputCls}`}
                              />
                            </label>
                          </div>
                          <SignaturePad
                            value={signature}
                            onChange={setSignature}
                          />
                          <input
                            value={note}
                            onChange={(ev) => setNote(ev.target.value)}
                            placeholder="คอมเมนต์ (ไม่บังคับ)"
                            className={inputCls}
                          />
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => answer(e.id, "resolved")}
                              className="inline-flex h-9 items-center rounded-md bg-success px-3 text-body-sm font-medium text-white"
                            >
                              {e.kind === "issue"
                                ? "แก้แล้ว"
                                : e.kind === "material"
                                  ? "ของถึงแล้ว"
                                  : "อนุมัติ"}
                            </button>
                            <button
                              type="button"
                              onClick={() => answer(e.id, "rejected")}
                              className="inline-flex h-9 items-center rounded-md border border-[#f0d4cf] px-3 text-body-sm font-medium text-danger"
                            >
                              ไม่อนุมัติ
                            </button>
                            {canEdit && (
                              <button
                                type="button"
                                onClick={() => answer(e.id, "waiting")}
                                className="inline-flex h-9 items-center rounded-md border border-[#e2ddd0] px-3 text-body-sm text-text-primary"
                              >
                                กำลังดำเนินการ
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={resetAnswer}
                              className="inline-flex h-9 items-center px-2 text-body-sm text-text-secondary"
                            >
                              ยกเลิก
                            </button>
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setAnswering(e.id);
                            setNote("");
                            setApprover(myName);
                            setSignedOn(todayStr());
                            setSignature("");
                          }}
                          className="text-body-sm font-medium text-primary-700 hover:underline"
                        >
                          ตอบรายการนี้
                        </button>
                      )}
                    </div>
                  )}
              </li>
            );
          })}
        </ul>
      )}

      {canEdit && (
        <div className="border-t border-[#f0ece2] pt-3">
          {!adding ? (
            <button
              type="button"
              onClick={() => setAdding(true)}
              className="inline-flex h-9 items-center rounded-md border border-[#e2ddd0] bg-white px-3 text-body-sm font-medium text-text-primary hover:bg-[#faf8f3]"
            >
              + เพิ่ม{spec.label}
            </button>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <input
                  value={form.title}
                  onChange={(e) => set("title", e.target.value)}
                  placeholder="หัวข้อ เช่น รอแบบห้องน้ำ ทำให้งานระบบเริ่มไม่ได้"
                  className={inputCls}
                />
              </div>
              <div className="sm:col-span-2">
                <textarea
                  value={form.detail}
                  onChange={(e) => set("detail", e.target.value)}
                  placeholder="รายละเอียด / สิ่งที่ต้องได้ก่อนเริ่ม"
                  rows={2}
                  className="w-full rounded-md border border-[#e2ddd0] bg-white px-3 py-2 text-body-sm text-text-primary focus:border-primary-600 focus:outline-none"
                />
              </div>
              <input
                value={form.ownerName}
                onChange={(e) => set("ownerName", e.target.value)}
                placeholder={spec.ownerLabel}
                className={inputCls}
              />
              {spec.hasDue && (
                <label className="flex items-center gap-2 text-caption text-text-secondary">
                  {spec.dueLabel}
                  <input
                    type="date"
                    value={form.dueDate}
                    onChange={(e) => set("dueDate", e.target.value)}
                    className={inputCls}
                  />
                </label>
              )}
              <select
                value={form.milestoneId}
                onChange={(e) => set("milestoneId", e.target.value)}
                className={`${inputCls} sm:col-span-2`}
              >
                <option value="">— ไม่ผูกกับขั้นตอนไหน —</option>
                {milestones.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>

              {spec.fields.includes("days") && (
                <input
                  value={form.daysImpact}
                  onChange={(e) => set("daysImpact", e.target.value)}
                  inputMode="numeric"
                  placeholder="กระทบเวลา (วัน)"
                  className={inputCls}
                />
              )}
              {spec.fields.includes("cost") && canSeeCost && (
                <input
                  value={form.costImpact}
                  onChange={(e) => set("costImpact", e.target.value)}
                  inputMode="decimal"
                  placeholder="กระทบราคา (บาท) — ไม่แสดงให้ลูกค้า"
                  className={inputCls}
                />
              )}
              {spec.fields.includes("revision") && (
                <input
                  value={form.revision}
                  onChange={(e) => set("revision", e.target.value)}
                  placeholder="Revision เช่น Rev.C"
                  className={inputCls}
                />
              )}
              {spec.fields.includes("approved") && (
                <label className="flex items-center gap-2 text-caption text-text-secondary">
                  อนุมัติเมื่อ
                  <input
                    type="date"
                    value={form.approvedAt}
                    onChange={(e) => set("approvedAt", e.target.value)}
                    className={inputCls}
                  />
                </label>
              )}
              {spec.fields.includes("ordered") && (
                <label className="flex items-center gap-2 text-caption text-text-secondary">
                  สั่งเมื่อ
                  <input
                    type="date"
                    value={form.orderedAt}
                    onChange={(e) => set("orderedAt", e.target.value)}
                    className={inputCls}
                  />
                </label>
              )}
              {spec.fields.includes("eta") && (
                <label className="flex items-center gap-2 text-caption text-text-secondary">
                  กำหนดเข้าไซต์
                  <input
                    type="date"
                    value={form.etaAt}
                    onChange={(e) => set("etaAt", e.target.value)}
                    className={inputCls}
                  />
                </label>
              )}
              {spec.fields.includes("arrived") && (
                <label className="flex items-center gap-2 text-caption text-text-secondary">
                  เข้าจริง
                  <input
                    type="date"
                    value={form.arrivedAt}
                    onChange={(e) => set("arrivedAt", e.target.value)}
                    className={inputCls}
                  />
                </label>
              )}
              {spec.fields.includes("ref") && (
                <input
                  value={form.refDoc}
                  onChange={(e) => set("refDoc", e.target.value)}
                  placeholder="เอกสารอ้างอิง / ลิงก์"
                  className={`${inputCls} sm:col-span-2`}
                />
              )}
              {spec.fields.includes("audience") && canSetAudience && (
                <div className="sm:col-span-2">
                  <AudiencePicker
                    value={form.visibleRoles}
                    onChange={(next) => set("visibleRoles", next)}
                  />
                </div>
              )}

              <div className="sm:col-span-2">
                <p className="text-caption text-text-secondary">
                  แนบไฟล์ (เลือกได้หลายไฟล์ — รูป, PDF, Word, Excel)
                </p>
                <input
                  ref={fileRef}
                  type="file"
                  multiple
                  accept="image/*,application/pdf,.doc,.docx,.xls,.xlsx"
                  disabled={saving !== null}
                  onChange={(e) => setPicked(Array.from(e.target.files ?? []))}
                  className="mt-1 block w-full text-body-sm text-text-secondary file:mr-3 file:rounded-md file:border-0 file:bg-[#ece9e2] file:px-3 file:py-2 file:text-body-sm file:font-medium file:text-text-primary"
                />
                {picked.length > 0 && (
                  <p className="mt-1 text-caption text-text-secondary">
                    เลือกไว้ {picked.length} ไฟล์
                  </p>
                )}
              </div>

              <div className="flex gap-2 sm:col-span-2">
                <button
                  type="button"
                  onClick={submit}
                  disabled={saving !== null}
                  className="inline-flex h-10 items-center rounded-md bg-primary-700 px-4 text-body-sm font-medium text-white hover:bg-primary-600 disabled:opacity-60"
                >
                  {saving ?? "บันทึก"}
                </button>
                <button
                  type="button"
                  disabled={saving !== null}
                  onClick={() => {
                    setAdding(false);
                    setForm(EMPTY);
                    setPicked([]);
                    if (fileRef.current) fileRef.current.value = "";
                    setError(null);
                  }}
                  className="inline-flex h-10 items-center px-3 text-body-sm text-text-secondary"
                >
                  ยกเลิก
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {undo && (
        <UndoToast
          message={`ลบ "${undo.title}" แล้ว`}
          onUndo={undoRemove}
          onDismiss={() => setUndo(null)}
        />
      )}
    </div>
  );
}
