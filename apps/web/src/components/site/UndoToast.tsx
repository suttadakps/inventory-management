"use client";

import { useEffect, useState } from "react";

const WINDOW_MS = 12_000;

/**
 * The bar that appears after something is deleted, offering it back.
 *
 * Every delete under /site is a soft delete, so undo is a flag flip rather
 * than a re-insert and nothing is lost in between. The bar sits above the
 * safe area so a phone's home indicator does not cover the button, and it
 * times out on its own rather than waiting to be dismissed.
 */
export function UndoToast({
  message,
  onUndo,
  onDismiss,
}: {
  message: string;
  onUndo: () => void;
  onDismiss: () => void;
}) {
  const [working, setWorking] = useState(false);

  useEffect(() => {
    const t = setTimeout(onDismiss, WINDOW_MS);
    return () => clearTimeout(t);
    // Re-arm whenever a new message replaces the current one.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [message]);

  return (
    <div
      role="status"
      className="fixed inset-x-0 bottom-0 z-50 flex justify-center px-4 pb-[calc(1rem+env(safe-area-inset-bottom))]"
    >
      <div className="flex w-full max-w-md items-center gap-3 rounded-xl bg-[#1f2933] px-4 py-3 text-white shadow-3">
        <span className="min-w-0 flex-1 truncate text-body-sm">{message}</span>
        <button
          type="button"
          disabled={working}
          onClick={() => {
            setWorking(true);
            onUndo();
          }}
          className="shrink-0 rounded-lg bg-white/15 px-3 py-1.5 text-body-sm font-semibold text-white active:bg-white/25 disabled:opacity-60"
        >
          {working ? "กำลังกู้คืน…" : "เลิกทำ"}
        </button>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="ปิด"
          className="shrink-0 text-white/60"
        >
          ×
        </button>
      </div>
    </div>
  );
}
