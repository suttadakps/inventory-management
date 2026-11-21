"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";

import {
  deleteSiteLogFileAction,
  restoreSiteLogFileAction,
  uploadSiteLogFileAction,
} from "@/lib/site/actions";
import { downscale } from "@/lib/site/downscale";
import type { SiteLogFile } from "@/lib/site/repository";
import { UndoToast } from "@/components/site/UndoToast";

const ACCEPT =
  "image/*,application/pdf,.doc,.docx,.xls,.xlsx";

function sizeLabel(bytes: number | null): string {
  if (!bytes) return "";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function icon(file: SiteLogFile): string {
  if (file.isImage) return "🖼";
  const t = file.contentType ?? "";
  if (t.includes("pdf")) return "📄";
  if (t.includes("sheet") || t.includes("excel")) return "📊";
  if (t.includes("word")) return "📝";
  return "📎";
}

/**
 * Files hung off one site-log entry — the drawing or spec an approval is
 * actually given against.
 *
 * Uploads go one file per request: the serverless body limit would reject a
 * realistic set sent together, and this way a failure on the fourth file does
 * not throw away the three already stored.
 */
export function SiteLogFiles({
  entryId,
  files,
  canAttach,
  canDeleteAny,
  myId,
}: {
  entryId: string;
  files: SiteLogFile[];
  canAttach: boolean;
  /** Site editors tidy up anyone's upload; others only their own. */
  canDeleteAny: boolean;
  myId: string;
}) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<{ done: number; total: number } | null>(
    null
  );
  const [error, setError] = useState<string | null>(null);
  const [undo, setUndo] = useState<{ id: string; name: string } | null>(null);

  const upload = async (picked: File[]) => {
    if (picked.length === 0) return;
    setError(null);
    setBusy({ done: 0, total: picked.length });

    let failed = 0;
    for (let i = 0; i < picked.length; i++) {
      const small = await downscale(picked[i]!);
      const fd = new FormData();
      fd.set("entryId", entryId);
      fd.set("file", small);
      const res = await uploadSiteLogFileAction(fd);
      if (!res.ok) {
        failed += 1;
        // The first failure's reason survives; later ones would overwrite it.
        setError((prev) => prev ?? res.error);
      }
      setBusy({ done: i + 1, total: picked.length });
    }

    setBusy(null);
    if (inputRef.current) inputRef.current.value = "";
    if (failed < picked.length) router.refresh();
  };

  const remove = async (file: SiteLogFile) => {
    const res = await deleteSiteLogFileAction(file.id);
    if (res.ok) {
      setUndo({ id: file.id, name: file.name });
      router.refresh();
    } else setError(res.error);
  };

  const undoRemove = async () => {
    if (!undo) return;
    const id = undo.id;
    setUndo(null);
    const res = await restoreSiteLogFileAction(id);
    if (res.ok) router.refresh();
    else setError(res.error);
  };

  if (!canAttach && files.length === 0) return null;

  return (
    <div className="mt-2">
      {files.length > 0 && (
        <ul className="flex flex-wrap gap-1.5">
          {files.map((f) => (
            <li
              key={f.id}
              className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-[#e2ddd0] bg-white py-1 pl-2.5 pr-1.5"
            >
              <a
                href={f.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-w-0 items-center gap-1.5 text-caption text-text-primary"
              >
                <span aria-hidden>{icon(f)}</span>
                <span className="max-w-40 truncate">{f.name}</span>
                {f.sizeBytes !== null && (
                  <span className="shrink-0 text-text-secondary">
                    {sizeLabel(f.sizeBytes)}
                  </span>
                )}
              </a>
              {/* A second way in, for anywhere a new tab does not open —
                  an in-app browser, or a viewer that cannot show the type. */}
              <a
                href={`${f.url}?download`}
                aria-label={`ดาวน์โหลด ${f.name}`}
                title="ดาวน์โหลด"
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-text-secondary active:bg-[#ece9e2]"
              >
                ⤓
              </a>
              {(canDeleteAny || f.uploadedById === myId) && (
                <button
                  type="button"
                  onClick={() => remove(f)}
                  aria-label={`ลบไฟล์ ${f.name}`}
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-text-secondary active:bg-[#f7e0dc] active:text-danger"
                >
                  ×
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {canAttach && (
        <div className="mt-1.5">
          <input
            ref={inputRef}
            type="file"
            multiple
            accept={ACCEPT}
            disabled={busy !== null}
            onChange={(e) => upload(Array.from(e.target.files ?? []))}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={busy !== null}
            className="inline-flex h-9 items-center rounded-full border border-dashed border-[#ddd6c8] bg-white px-3 text-caption font-medium text-primary-700 disabled:opacity-50"
          >
            {busy
              ? `กำลังแนบ ${busy.done}/${busy.total}…`
              : "📎 แนบไฟล์ / รูป"}
          </button>
        </div>
      )}

      {error && <p className="mt-1 text-caption text-danger">{error}</p>}

      {undo && (
        <UndoToast
          message={`ลบไฟล์ "${undo.name}" แล้ว`}
          onUndo={undoRemove}
          onDismiss={() => setUndo(null)}
        />
      )}
    </div>
  );
}
