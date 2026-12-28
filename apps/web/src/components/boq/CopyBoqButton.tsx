"use client";

import type { ReactNode } from "react";

export const EMPTY_BOQ_COPY_WARNING =
  "BOQ นี้ยังไม่มีรายการ สำเนาที่ได้จะว่างเปล่า\nต้องการทำต่อไหม?";

/**
 * A ทำสำเนา / เวอร์ชันใหม่ button. Copying a BOQ with no lines gives an empty
 * BOQ, which is easy to do by mistake when the newest version is a blank one,
 * so it asks first.
 */
export function CopyBoqButton({
  action,
  boqId,
  itemCount,
  className,
  children,
}: {
  action: (formData: FormData) => void | Promise<void>;
  boqId: string;
  itemCount: number;
  className?: string;
  children: ReactNode;
}) {
  return (
    <form action={action}>
      <input type="hidden" name="boqId" value={boqId} />
      <button
        type="submit"
        className={className}
        onClick={(e) => {
          if (itemCount === 0 && !window.confirm(EMPTY_BOQ_COPY_WARNING)) {
            e.preventDefault();
          }
        }}
      >
        {children}
      </button>
    </form>
  );
}
