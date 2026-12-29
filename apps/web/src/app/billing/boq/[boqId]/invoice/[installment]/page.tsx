import { cache } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { getCompany } from "@/lib/company";
import { requireUser } from "@/lib/auth/session";
import { boqInvoice, invoiceDate } from "@/lib/boq/invoice";
import { canManageBoq } from "@/lib/boq/permissions";
import { getBoqFlat } from "@/lib/boq/repository";
import { getPaymentChoice } from "@/lib/payment-accounts";
import { BillingDocument } from "@/components/contract/BillingDocument";

type Params = Promise<{ boqId: string; installment: string }>;

/** Shared by the title and the page. Only staff who bill may open one. */
const load = cache(async (boqId: string, installment: string) => {
  const user = await requireUser();
  if (!canManageBoq(user.role) || !/^[1-9]\d?$/.test(installment)) notFound();
  const doc = await getBoqFlat(user, boqId);
  const invoice = doc && boqInvoice(doc, Number(installment));
  if (!invoice) notFound();
  return { user, doc, invoice };
});

/** The title is the file name a browser offers when saving as PDF. */
export async function generateMetadata({
  params,
}: {
  params: Params;
}): Promise<Metadata> {
  const { boqId, installment } = await params;
  const { invoice } = await load(boqId, installment);
  return { title: `ใบแจ้งหนี้ ${invoice.docNo}` };
}

/** One งวด of a BOQ's payment schedule as a bill to send before it is paid. */
export default async function BoqInvoicePage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: Promise<{ pay?: string | string[]; date?: string | string[] }>;
}) {
  const { boqId, installment } = await params;
  const { pay, date } = await searchParams;
  const { user, doc, invoice } = await load(boqId, installment);

  const [company, { options, saved }] = await Promise.all([
    getCompany(),
    getPaymentChoice(user.role, doc.paymentAccountId),
  ]);
  const payment = options.find((o) => o.key === pay) ?? saved;
  const issued = invoiceDate(date);

  const cautions = [
    doc.status !== "approved" && "BOQ นี้ยังไม่อนุมัติ ยอดอาจเปลี่ยนได้",
    !doc.docNo &&
      "ใบเสนอราคายังไม่ได้ตั้งเลขที่ เลขที่ใบแจ้งหนี้นี้จึงอาจเปลี่ยนได้",
  ].filter((c) => c !== false);

  return (
    <BillingDocument
      company={company}
      data={{
        ...invoice,
        date: issued,
        buyerName: doc.clientName ?? "",
        buyerTaxId: doc.clientTaxId,
        buyerAddress: doc.clientAddress,
      }}
      invoice={{
        quoteNo: invoice.quoteNo,
        condition: invoice.condition,
        payTo: payment.line,
      }}
      toolbar={
        <>
          {cautions.length > 0 && (
            <ul className="mr-auto text-caption text-accent-600">
              {cautions.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          )}
          <form className="flex items-center gap-2">
            <input type="hidden" name="pay" value={payment.key} />
            <label htmlFor="date" className="text-caption">
              วันที่
            </label>
            <input
              id="date"
              type="date"
              name="date"
              defaultValue={issued}
              className="h-9 rounded-sm border border-[#c2cedd] px-2 text-body-sm"
            />
            <button
              type="submit"
              className="h-9 rounded-sm border border-[#c2cedd] px-3 text-body-sm"
            >
              เปลี่ยนวันที่
            </button>
          </form>
        </>
      }
    />
  );
}
