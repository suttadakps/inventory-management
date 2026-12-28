import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { requireUser } from "@/lib/auth/session";
import {
  isBoqEditable,
  canApproveBoq,
  canManageBoq,
} from "@/lib/boq/permissions";
import { getBoqFlat } from "@/lib/boq/repository";
import { listPriceCatalogItems } from "@/lib/price-catalog/repository";
import { getPaymentChoice } from "@/lib/payment-accounts";
import {
  submitBoqAction,
  approveBoqAction,
  reopenBoqAction,
  archiveBoqAction,
  duplicateBoqAction,
} from "@/lib/boq/actions";
import { BoqStatusBadge } from "@/components/boq/BoqStatusBadge";
import { CopyBoqButton } from "@/components/boq/CopyBoqButton";
import { BoqFlatEditorLazy } from "@/components/boq/BoqFlatEditorLazy";

export const metadata: Metadata = { title: "BOQ · ARTIVERGES NEXT" };

function WorkflowButton({
  action,
  boqId,
  label,
  variant = "secondary",
}: {
  action: (formData: FormData) => void | Promise<void>;
  boqId: string;
  label: string;
  variant?: "primary" | "secondary" | "danger";
}) {
  const cls =
    variant === "primary"
      ? "bg-primary-700 text-white hover:bg-primary-600"
      : variant === "danger"
        ? "border border-danger text-danger hover:bg-[#f7e0dc]"
        : "border border-[#e2ddd0] bg-white text-text-primary hover:bg-[#faf8f3]";
  return (
    <form action={action}>
      <input type="hidden" name="boqId" value={boqId} />
      <button
        type="submit"
        className={`inline-flex h-9 items-center rounded-md px-3 text-body-sm font-medium ${cls}`}
      >
        {label}
      </button>
    </form>
  );
}

export default async function StandaloneBoqDetailPage({
  params,
}: {
  params: Promise<{ boqId: string }>;
}) {
  const user = await requireUser();
  const { boqId } = await params;

  const doc = await getBoqFlat(user, boqId);
  if (!doc) notFound();

  // A project-bound BOQ opened via /boq/:id — send it to its project route.
  if (doc.project) {
    redirect(`/projects/${doc.project.id}/boq/${boqId}`);
  }

  const priceCatalog = await listPriceCatalogItems();
  const {
    options: payments,
    saved: savedPayment,
    canChoose: canChoosePayment,
  } = await getPaymentChoice(user.role, doc.paymentAccountId);

  const editable = isBoqEditable(user.role, doc.status);
  const canApprove = canApproveBoq(user.role);
  const canManage = canManageBoq(user.role);

  const signature = `${doc.lines.length}:${doc.lines.map((l) => l.id).join(",")}`;

  return (
    <div className="space-y-5">
      <div>
        <Link
          href="/boq"
          className="text-body-sm text-text-secondary hover:underline"
        >
          ← BOQ / ใบเสนอราคา
        </Link>
        <div className="mt-1 flex flex-wrap items-start justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-h2 font-bold text-text-primary">
              {doc.title || `BOQ v${doc.version}`}
            </h2>
            <BoqStatusBadge status={doc.status} />
            <span className="text-body-sm text-text-secondary">
              เอกสารเดี่ยว (ไม่ผูกโปรเจค)
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {editable && (
              <WorkflowButton
                action={submitBoqAction}
                boqId={boqId}
                label="ส่งอนุมัติ"
                variant="primary"
              />
            )}
            {canApprove && doc.status === "submitted" && (
              <WorkflowButton
                action={approveBoqAction}
                boqId={boqId}
                label="อนุมัติ"
                variant="primary"
              />
            )}
            {canApprove &&
              (doc.status === "submitted" || doc.status === "approved") && (
                <WorkflowButton
                  action={reopenBoqAction}
                  boqId={boqId}
                  label="เปิดแก้ไข"
                />
              )}
            {canManage && (
              <CopyBoqButton
                action={duplicateBoqAction}
                boqId={boqId}
                itemCount={doc.lines.length}
                className="inline-flex h-9 items-center rounded-md border border-[#e2ddd0] bg-white px-3 text-body-sm font-medium text-text-primary hover:bg-[#faf8f3]"
              >
                ทำสำเนา
              </CopyBoqButton>
            )}
            {canManage && doc.status !== "archived" && (
              <WorkflowButton
                action={archiveBoqAction}
                boqId={boqId}
                label="เก็บถาวร"
                variant="danger"
              />
            )}
          </div>
        </div>
      </div>

      <BoqFlatEditorLazy
        key={signature}
        doc={doc}
        editable={editable}
        printHref={`/billing/boq/${boqId}`}
        priceCatalog={priceCatalog}
        payments={payments}
        savedPaymentKey={savedPayment.key}
        canChoosePayment={canChoosePayment}
      />
    </div>
  );
}
