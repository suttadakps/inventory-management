"use client";

import { useEffect, useRef, useState } from "react";

/**
 * A numeric text input that lets you type "10.", "0.5", etc. without losing
 * your place. A plain `type="number"` input re-derives its displayed value
 * from a number on every keystroke, which silently drops an in-progress
 * decimal point — and on iOS, `type="number"` shows a keyboard with no "."
 * key at all regardless of `inputMode`. This keeps the raw text you're
 * typing as local state and only commits (parses + calls onCommit) on blur —
 * and only if something was typed, so tabbing through a field whose value is
 * being recalculated can't write the old figure back over the new one.
 */
export function DecimalInput({
  value,
  onCommit,
  className,
  disabled,
  ariaLabel,
}: {
  value: number;
  onCommit: (next: number) => void;
  className?: string;
  disabled?: boolean;
  ariaLabel?: string;
}) {
  const [text, setText] = useState(String(value));
  const edited = useRef(false);

  useEffect(() => {
    setText(String(value));
  }, [value]);

  return (
    <input
      type="text"
      inputMode="decimal"
      disabled={disabled}
      aria-label={ariaLabel}
      value={text}
      onChange={(e) => {
        const raw = e.target.value;
        if (!/^-?\d*\.?\d*$/.test(raw)) return;
        edited.current = true;
        setText(raw);
      }}
      onBlur={() => {
        if (!edited.current) return;
        edited.current = false;
        const n = parseFloat(text);
        const next = Number.isFinite(n) ? n : 0;
        setText(String(next));
        onCommit(next);
      }}
      className={className}
    />
  );
}
