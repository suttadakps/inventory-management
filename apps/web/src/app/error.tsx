"use client";

import { AUTH_BUSY } from "@/lib/auth/busy";

/** Shown in place of any page that fails, inside the root layout. */
export default function ErrorPage({
  error,
}: {
  error: Error & { digest?: string };
}) {
  const busy = error.digest === AUTH_BUSY;
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="max-w-md text-center">
        <h1 className="text-h2 font-semibold text-text-primary">
          {busy ? "ระบบกำลังยุ่งชั่วคราว" : "เปิดหน้านี้ไม่สำเร็จ"}
        </h1>
        <p className="mt-2 text-body-sm text-text-secondary">
          {busy
            ? "ตรวจสอบการเข้าสู่ระบบไม่ทัน คุณยังไม่ได้ออกจากระบบ รอสักครู่แล้วลองใหม่"
            : "ลองโหลดหน้านี้ใหม่ ถ้ายังไม่ได้ ให้แจ้งผู้ดูแลระบบ"}
        </p>
        <p className="mt-1 text-caption text-text-secondary">
          {busy
            ? "The system is busy. You are still signed in; please try again shortly."
            : "This page could not be opened. Please reload it."}
        </p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="mt-5 inline-flex h-10 items-center rounded-md bg-primary-700 px-4 text-body-sm font-medium text-white hover:bg-primary-600"
        >
          ลองใหม่ / Try again
        </button>
        {!busy && error.digest && (
          <p className="mt-4 text-caption text-text-secondary">
            รหัส {error.digest}
          </p>
        )}
      </div>
    </main>
  );
}
