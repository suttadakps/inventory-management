import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { getCompany } from "@/lib/company";
import { requireUser } from "@/lib/auth/session";
import { getBoqFlat } from "@/lib/boq/repository";
import { BoqPrintDocument } from "@/components/boq/BoqPrintDocument";

export const metadata: Metadata = { title: "BOQ — Print · ARTIVERGES NEXT" };

export default async function BoqPrintPage({
  params,
}: {
  params: Promise<{ id: string; boqId: string }>;
}) {
  const user = await requireUser();
  const { boqId } = await params;

  const doc = await getBoqFlat(user, boqId);
  if (!doc) notFound();

  return <BoqPrintDocument doc={doc} company={await getCompany()} />;
}
