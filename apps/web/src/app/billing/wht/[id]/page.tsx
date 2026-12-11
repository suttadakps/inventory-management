import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { getCompany } from "@/lib/company";
import { requireUser } from "@/lib/auth/session";
import { canManageWht } from "@/lib/wht/permissions";
import { getWhtCertificate } from "@/lib/wht/repository";
import { WhtCertificateDocument } from "@/components/wht/WhtCertificateDocument";

export const metadata: Metadata = { title: "ใบทวิ 50 — Print · ARTIVERGES NEXT" };

/**
 * The ทวิ 50 certificate as a document.
 *
 * It sits here, beside the receipt, rather than under /wht: inside the
 * back-office shell the sheet carried the app's padding into the printable
 * area and the sign-off was pushed onto a second page. Here it inherits only
 * the root layout, so the page is the page.
 */
export default async function WhtPrintPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requireUser();
  if (!canManageWht(user.role)) notFound();

  const { id } = await params;
  const cert = await getWhtCertificate(user, id);
  if (!cert) notFound();

  return <WhtCertificateDocument cert={cert} company={await getCompany()} />;
}
