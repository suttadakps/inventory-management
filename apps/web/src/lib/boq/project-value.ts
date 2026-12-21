import { prisma } from "@/lib/db";
import { computeQuote } from "./quote-math";
import { pickQuotedBoq } from "./quoted-boq";

/**
 * Makes a project's มูลค่างาน the ยอดเงินสุทธิ of its BOQ.
 *
 * A BOQ that adds up to nothing yet leaves the figure alone, so starting one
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
    const boq = pickQuotedBoq(boqs);
    if (!boq) return;

    const { grandTotal } = computeQuote(
      boq.lineItems.map((i) => ({
        quantity: i.quantity.toNumber(),
        unitPrice: i.sellingPrice.toNumber(),
      })),
      boq
    );
    if (grandTotal <= 0) return;

    await tx.project.update({
      where: { id: projectId },
      data: { contractValue: grandTotal },
    });
  });
}
