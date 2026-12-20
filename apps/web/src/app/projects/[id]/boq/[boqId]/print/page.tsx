import { redirect } from "next/navigation";

/**
 * The quotation prints from /billing/boq for every BOQ. Under /projects it sat
 * inside the app shell, whose padding and background printed with it.
 */
export default async function BoqPrintRedirect({
  params,
}: {
  params: Promise<{ id: string; boqId: string }>;
}) {
  const { boqId } = await params;
  redirect(`/billing/boq/${boqId}`);
}
