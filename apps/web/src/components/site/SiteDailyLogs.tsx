"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";

import {
  addDailyLogAction,
  deleteDailyLogAction,
  deleteSitePhotoAction,
  restoreDailyLogAction,
  updateDailyLogAction,
  uploadDailyLogPhotoAction,
} from "@/lib/site/actions";
import { downscale } from "@/lib/site/downscale";
import type { DailyLogTarget, SiteDailyLog } from "@/lib/site/repository";
import { UndoToast } from "@/components/site/UndoToast";
import { Linkify } from "@/components/site/Linkify";

const dayFmt = new Intl.DateTimeFormat("th-TH", {
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "2-digit",
});

const todayStr = () => {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

const field =
  "h-11 w-full rounded-lg border border-[#e2ddd0] bg-white px-3 text-body-sm text-text-primary focus:border-primary-600 focus:outline-none sm:h-10";

/**
 * The day-by-day diary for one step or one log entry: what was done on a
 * date, and the photos of it. The step or entry says what is being tracked;
 * this says what happened to it. Every list on the page uses this same block
 * so a day is recorded the same way wherever you are.
 *
 * Photos land in the project's own photo table with the note's date as their
 * taken-at, so they appear both here and in the gallery rather than being
 * buried inside the note.
 */
export function SiteDailyLogs({
  projectId,
  target,
  logs,
  canEdit,
  compact = false,
}: {
  projectId: string;
  target: DailyLogTarget;
  logs: SiteDailyLog[];
  canEdit: boolean;
  /** Tighter styling for the nested use inside a log entry's card. */
  compact?: boolean;
}) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  /** null = closed, "new" = adding, otherwise the id being edited. */
  const [open, setOpen] = useState<string | null>(null);
  const [workDate, setWorkDate] = useState(todayStr());
  const [note, setNote] = useState("");
  const [picked, setPicked] = useState<File[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [undo, setUndo] = useState<{ id: string; date: string } | null>(null);
  const [zoom, setZoom] = useState<string | null>(null);

  const reset = () => {
    setOpen(null);
    setNote("");
    setPicked([]);
    setWorkDate(todayStr());
    if (fileRef.current) fileRef.current.value = "";
  };

  const startEdit = (log: SiteDailyLog) => {
    setOpen(log.id);
    setWorkDate(log.workDate);
    setNote(log.note ?? "");
    setPicked([]);
    setError(null);
    if (fileRef.current) fileRef.current.value = "";
  };

  /** Adds a note, or saves the one being edited; either way photos follow. */
  const save = async () => {
    const editing = open !== "new" ? open : null;
    if (!editing && !note.trim() && picked.length === 0) {
      setError("ใส่คำอธิบายงาน หรือเลือกรูปอย่างน้อย 1 รูป");
      return;
    }
    setError(null);
    setBusy("กำลังบันทึก…");

    let logId = editing;
    if (editing) {
      const saved = await updateDailyLogAction(editing, workDate, note);
      if (!saved.ok) {
        setError(saved.error);
        setBusy(null);
        return;
      }
    } else {
      const created = await addDailyLogAction(
        projectId,
        target,
        workDate,
        note
      );
      if (!created.ok) {
        setError(created.error);
        setBusy(null);
        return;
      }
      logId = created.logId;
    }

    let failed = 0;
    for (let i = 0; i < picked.length; i++) {
      setBusy(`กำลังอัพโหลดรูป ${i + 1}/${picked.length}…`);
      const small = await downscale(picked[i]!);
      const fd = new FormData();
      fd.set("logId", logId!);
      fd.set("photo", small);
      const res = await uploadDailyLogPhotoAction(fd);
      if (!res.ok) {
        failed += 1;
        setError(res.error);
      }
    }

    setBusy(null);
    reset();
    if (failed > 0)
      setError(
        `บันทึกแล้ว แต่อัพโหลดรูปไม่สำเร็จ ${failed} รูป — เพิ่มรูปใหม่ได้ในบันทึกนี้`
      );
    router.refresh();
  };

  const removePhoto = async (photoId: string) => {
    const res = await deleteSitePhotoAction(projectId, photoId);
    if (res.ok) router.refresh();
    else setError(res.error);
  };

  const remove = async (log: SiteDailyLog) => {
    const res = await deleteDailyLogAction(log.id);
    if (res.ok) {
      setUndo({ id: log.id, date: dayFmt.format(new Date(log.workDate)) });
      router.refresh();
    } else setError(res.error);
  };

  const undoRemove = async () => {
    if (!undo) return;
    const id = undo.id;
    setUndo(null);
    const res = await restoreDailyLogAction(id);
    if (res.ok) router.refresh();
    else setError(res.error);
  };

  if (!canEdit && logs.length === 0) return null;

  // One form, rendered either at the foot of the list when adding or under
  // the note being edited. Only one can be open at a time, so the shared
  // draft state below it cannot be claimed by two of them at once.
  const noteForm = (
    <div className="mt-2 space-y-2">
      <label className="block text-caption text-text-secondary">
        วันที่ทำงาน
        <input
          type="date"
          value={workDate}
          onChange={(e) => setWorkDate(e.target.value)}
          disabled={busy !== null}
          className={`mt-0.5 ${field}`}
        />
      </label>
      <textarea
        value={note}
        onChange={(e) => setNote(e.target.value)}
        disabled={busy !== null}
        rows={3}
        placeholder="วันนี้ทำอะไรไปบ้าง เช่น เทลีนฐานราก F1–F6 ผูกเหล็กตอม่อ 4 ต้น"
        className="w-full rounded-lg border border-[#e2ddd0] bg-white px-3 py-2 text-body-sm text-text-primary focus:border-primary-600 focus:outline-none"
      />
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        multiple
        disabled={busy !== null}
        onChange={(e) => setPicked(Array.from(e.target.files ?? []))}
        className="block w-full text-body-sm text-text-secondary file:mr-3 file:rounded-md file:border-0 file:bg-[#ece9e2] file:px-3 file:py-2 file:text-body-sm file:font-medium file:text-text-primary"
      />
      {picked.length > 0 && (
        <p className="text-caption text-text-secondary">
          {open === "new"
            ? `เลือกไว้ ${picked.length} รูป`
            : `จะเพิ่มอีก ${picked.length} รูป`}
        </p>
      )}
      <div className="flex gap-2">
        <button
          type="button"
          onClick={save}
          disabled={busy !== null}
          className="inline-flex h-11 flex-1 items-center justify-center rounded-lg bg-primary-700 px-4 text-body-sm font-semibold text-white disabled:opacity-60 sm:h-10 sm:flex-none"
        >
          {busy ?? "บันทึก"}
        </button>
        <button
          type="button"
          onClick={reset}
          disabled={busy !== null}
          className="inline-flex h-11 items-center px-3 text-body-sm text-text-secondary sm:h-10"
        >
          ยกเลิก
        </button>
      </div>
    </div>
  );

  return (
    <div
      className={
        compact
          ? "mt-2 rounded-lg border border-[#ece7db] p-2"
          : "mt-2.5 rounded-lg bg-[#faf8f3] p-2.5"
      }
    >
      <div className="flex items-center justify-between">
        <span className="text-caption font-semibold text-text-primary">
          บันทึกงานประจำวัน
        </span>
        {logs.length > 0 && (
          <span className="text-caption text-text-secondary">
            {logs.length} วัน
          </span>
        )}
      </div>

      {logs.length === 0 ? (
        <p className="mt-1 text-caption text-text-secondary">
          ยังไม่มีบันทึกงานในขั้นตอนนี้
        </p>
      ) : (
        <ul className="mt-1.5 space-y-2">
          {logs.map((log) => (
            <li
              key={log.id}
              className="rounded-md border border-[#ece7db] bg-white p-2.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-body-sm font-semibold text-text-primary">
                    {dayFmt.format(new Date(`${log.workDate}T00:00:00`))}
                  </div>
                  {log.note && (
                    <p className="mt-0.5 whitespace-pre-line text-caption leading-snug text-text-secondary">
                      <Linkify text={log.note} />
                    </p>
                  )}
                  {log.authorName && (
                    <p className="mt-0.5 text-caption text-text-secondary">
                      บันทึกโดย {log.authorName}
                    </p>
                  )}
                </div>
                {canEdit && (
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        open === log.id ? reset() : startEdit(log)
                      }
                      className="rounded-full px-2 py-1 text-caption font-semibold text-primary-700 active:bg-[#ece9e2]"
                    >
                      {open === log.id ? "ปิด" : "แก้ไข"}
                    </button>
                    <button
                      type="button"
                      onClick={() => remove(log)}
                      aria-label="ลบบันทึกวันนี้"
                      className="flex h-8 w-8 items-center justify-center rounded-full text-text-secondary active:bg-[#f7e0dc] active:text-danger"
                    >
                      ×
                    </button>
                  </div>
                )}
              </div>

              {log.photos.length > 0 && (
                <div className="mt-2 grid grid-cols-3 gap-1.5 sm:grid-cols-5">
                  {log.photos.map((p) => (
                    <div key={p.id} className="group relative">
                      <button
                        type="button"
                        onClick={() => setZoom(p.url)}
                        className="block w-full overflow-hidden rounded-md border border-[#ece7db]"
                      >
                        {/* Supabase Storage URLs vary per upload, so there is
                            no fixed remote pattern to configure. */}
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={p.url}
                          alt="รูปงานประจำวัน"
                          loading="lazy"
                          className="aspect-square w-full object-cover"
                        />
                      </button>
                      {/* Only while editing: a delete cross on every photo
                          is one mis-tap away from losing one. */}
                      {open === log.id && (
                        <button
                          type="button"
                          onClick={() => removePhoto(p.id)}
                          aria-label="ลบรูปนี้"
                          className="absolute right-1 top-1 flex h-7 w-7 items-center justify-center rounded-full bg-black/55 text-white"
                        >
                          ×
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {open === log.id && canEdit && noteForm}
            </li>
          ))}
        </ul>
      )}

      {canEdit && open === null && (
        <button
          type="button"
          onClick={() => {
            setOpen("new");
            setWorkDate(todayStr());
            setNote("");
            setPicked([]);
            setError(null);
          }}
          className="mt-2 text-caption font-semibold text-primary-700"
        >
          + บันทึกงานวันนี้
        </button>
      )}

      {canEdit && open === "new" && noteForm}

      {error && <p className="mt-1 text-caption text-danger">{error}</p>}

      {zoom && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setZoom(null)}
          role="presentation"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={zoom}
            alt="รูปงานประจำวัน"
            className="max-h-[85vh] w-auto rounded-md"
          />
        </div>
      )}

      {undo && (
        <UndoToast
          message={`ลบบันทึกวันที่ ${undo.date} แล้ว`}
          onUndo={undoRemove}
          onDismiss={() => setUndo(null)}
        />
      )}
    </div>
  );
}
