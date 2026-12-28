import { prisma } from "@/lib/db";
import { pickQuotedBoqs, sumGrandTotals } from "./quoted-boq";

/**
 * Makes a project's มูลค่างาน the ยอดเงินสุทธิ of its approved BOQs together.
 *
 * A total that adds up to nothing yet leaves the figure alone, so starting one
 * does not wipe a value typed on the project.
 */
export async function syncProjectValue(projectId: string | null): Promise<void> {
  if (!projectId) return;

  await prisma.$transaction(async (tx) => {
    // Two lines saved at once would otherwise race, and the older total could
    // be written last.
    await tx.$queryRaw`select id from projects where id = ${projectId}::uuid for update`;

    const boqs = await tx.boq.findMany({
      where: { projectId, deletedAt: null },
      select: {
        version: true,
        status: true,
        vatEnabled: true,
        whtEnabled: true,
        feeEnabled: true,
        lineItems: { select: { quantity: true, sellingPrice: true } },
      },
    });
    const grandTotal = sumGrandTotals(pickQuotedBoqs(boqs));
    if (grandTotal <= 0) return;

    await tx.project.update({
      where: { id: projectId },
      data: { contractValue: grandTotal },
    });
  });
}
