import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { getCompany } from "@/lib/company";
import { requireUser } from "@/lib/auth/session";
import { getBoqFlat } from "@/lib/boq/repository";
import { parseQuoteLang } from "@/lib/boq/quote-lang";
import { BoqPrintDocument } from "@/components/boq/BoqPrintDocument";

export const metadata: Metadata = { title: "BOQ — Print · ARTIVERGES NEXT" };

export default async function BoqPrintPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; boqId: string }>;
  searchParams: Promise<{ lang?: string | string[] }>;
}) {
  const user = await requireUser();
  const { boqId } = await params;
  const lang = parseQuoteLang((await searchParams).lang);

  const doc = await getBoqFlat(user, boqId);
  if (!doc) notFound();

  return (
    <BoqPrintDocument doc={doc} company={await getCompany()} lang={lang} />
  );
}
