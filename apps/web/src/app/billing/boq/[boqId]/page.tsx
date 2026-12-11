import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { getCompany } from "@/lib/company";
import { requireUser } from "@/lib/auth/session";
import { getBoqFlat } from "@/lib/boq/repository";
import { BoqPrintDocument } from "@/components/boq/BoqPrintDocument";

export const metadata: Metadata = {
  title: "ใบเสนอราคา · ARTIVERGES NEXT",
};

/**
 * The quotation as a document.
 *
 * It sits beside the receipt rather than under /boq: inside the back-office
 * shell the sheet carried the app's padding into the printable area, which
 * cost the A4 page its bottom margin.
 */
export default async function StandaloneBoqPrintPage({
  params,
}: {
  params: Promise<{ boqId: string }>;
}) {
  const user = await requireUser();
  const { boqId } = await params;

  const doc = await getBoqFlat(user, boqId);
  if (!doc) notFound();

  return <BoqPrintDocument doc={doc} company={await getCompany()} />;
}
