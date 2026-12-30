import { Prisma, type BoqStatus } from "@artiverges/database";
import { prisma } from "@/lib/db";
import { assertCanSeeMoney, type CurrentUser } from "@/lib/auth/session";
import { sumTotals, type BoqTotals, type ItemCosts } from "./calc";
import { computeQuote, priceFromCost, summariseCost } from "./quote-math";
import { quoteDate, quoteDateKey } from "./quote-no";
import { sumGrandTotals } from "./quoted-boq";
import { quotePartyFromProject } from "./client-defaults";
import { visibleStatusesFor } from "./permissions";
import { canViewAllProjects } from "@/lib/projects/permissions";

/**
 * BOQ repository (repository pattern). Sole data-access point for BOQs;
 * all access control is enforced here because Prisma bypasses RLS.
 * Prisma Decimal/Date values are mapped to plain primitives for the UI.
 */

// ---- DTOs -------------------------------------------------------------------

export type BoqItemDto = {
  id: string;
  categoryId: string;
  itemCode: string | null;
  description: string;
  unit: string | null;
  quantity: number;
  materialCost: number;
  laborCost: number;
  equipmentCost: number;
  overhead: number;
  sellingPrice: number;
  materialId: string | null;
  supplierId: string | null;
  notes: string | null;
  sortOrder: number;
};

export type BoqCategoryDto = {
  id: string;
  name: string;
  sortOrder: number;
  items: BoqItemDto[];
};

export type BoqSectionDto = {
  id: string;
  name: string;
  sortOrder: number;
  categories: BoqCategoryDto[];
};

export type BoqTreeDto = {
  id: string;
  projectId: string;
  version: number;
  status: BoqStatus;
  title: string | null;
  notes: string | null;
  updatedAt: string;
  approvedAt: string | null;
  project: { code: string; name: string; clientName: string };
  sections: BoqSectionDto[];
  totals: BoqTotals;
};

export type BoqSummaryDto = {
  id: string;
  version: number;
  status: BoqStatus;
  title: string | null;
  updatedAt: string;
  totals: BoqTotals;
  isLatest: boolean;
};

export type SupplierOption = { id: string; name: string };

// ---- Prisma shapes ----------------------------------------------------------

const treeInclude = {
  sections: {
    orderBy: { sortOrder: "asc" },
    include: {
      categories: {
        orderBy: { sortOrder: "asc" },
        include: { items: { orderBy: { sortOrder: "asc" } } },
      },
    },
  },
} satisfies Prisma.BoqInclude;

type BoqTreeRow = Prisma.BoqGetPayload<{ include: typeof treeInclude }>;
type ItemRow = BoqTreeRow["sections"][number]["categories"][number]["items"][number];

/** The old section tree plus the flat lines the current editor works on. */
const contentInclude = {
  ...treeInclude,
  lineItems: { orderBy: { sortOrder: "asc" } },
} satisfies Prisma.BoqInclude;

type BoqContentRow = Prisma.BoqGetPayload<{ include: typeof contentInclude }>;

const num = (d: Prisma.Decimal): number => d.toNumber();

function itemToDto(i: ItemRow): BoqItemDto {
  return {
    id: i.id,
    categoryId: i.categoryId ?? "",
    itemCode: i.itemCode,
    description: i.description,
    unit: i.unit,
    quantity: num(i.quantity),
    materialCost: num(i.materialCost),
    laborCost: num(i.laborCost),
    equipmentCost: num(i.equipmentCost),
    overhead: num(i.overhead),
    sellingPrice: num(i.sellingPrice),
    materialId: i.materialId,
    supplierId: i.supplierId,
    notes: i.notes,
    sortOrder: i.sortOrder,
  };
}

const itemCosts = (i: ItemRow): ItemCosts => ({
  quantity: num(i.quantity),
  materialCost: num(i.materialCost),
  laborCost: num(i.laborCost),
  equipmentCost: num(i.equipmentCost),
  overhead: num(i.overhead),
  sellingPrice: num(i.sellingPrice),
});

function flattenCosts(row: BoqTreeRow): ItemCosts[] {
  return row.sections.flatMap((s) =>
    s.categories.flatMap((c) => c.items.map(itemCosts))
  );
}

/**
 * A BOQ's totals for the project list, at the prices typed in (before the 3%
 * cover, ค่าดำเนินการ and VAT).
 *
 * Flat lines win when there are any, since they are what opening the BOQ
 * shows. Their cost and profit are the editor's own ต้นทุนและกำไร figures, so
 * a line with no cost yet does not read as all profit.
 */
function listTotals(row: BoqContentRow): BoqTotals {
  if (row.lineItems.length === 0) return sumTotals(flattenCosts(row));
  const costs = summariseCost(
    row.lineItems.map((i) => ({
      quantity: num(i.quantity),
      materialCost: num(i.materialCost),
      laborCost: num(i.laborCost),
      profitPct: i.profitPct?.toNumber() ?? null,
      unitPrice: num(i.sellingPrice),
    }))
  );
  return {
    ...sumTotals(row.lineItems.map(itemCosts)),
    materialTotal: costs.material,
    laborTotal: costs.labor,
    costTotal: costs.cost,
    grossProfit: costs.profit,
    marginPct: costs.marginPct,
  };
}

// ---- Access scoping ---------------------------------------------------------

type ProjectScope = {
  clientPortalUserId: string | null;
  managerId: string | null;
  memberIds: string[];
};

async function loadProjectScope(projectId: string): Promise<ProjectScope | null> {
  const p = await prisma.project.findUnique({
    where: { id: projectId },
    select: {
      managerId: true,
      client: { select: { portalUserId: true } },
      members: { select: { userId: true } },
    },
  });
  if (!p) return null;
  return {
    clientPortalUserId: p.client.portalUserId,
    managerId: p.managerId,
    memberIds: p.members.map((m) => m.userId),
  };
}

export function canViewProject(user: CurrentUser, scope: ProjectScope): boolean {
  if (["owner", "admin", "ae"].includes(user.role)) return true;
  if (user.role === "client") return scope.clientPortalUserId === user.id;
  // site_engineer / worker
  return scope.managerId === user.id || scope.memberIds.includes(user.id);
}

function canViewStatus(user: CurrentUser, status: BoqStatus): boolean {
  const allowed = visibleStatusesFor(user.role);
  return allowed === null || allowed.includes(status);
}

// ---- Reads ------------------------------------------------------------------

export type ProjectBoqList = {
  project: { id: string; code: string; name: string; clientName: string };
  boqs: BoqSummaryDto[];
  /** What the approved BOQs come to together: the project's มูลค่างาน. */
  approved: { count: number; grandTotal: number };
};

export async function listBoqsForProject(
  user: CurrentUser,
  projectId: string
): Promise<ProjectBoqList | null> {
  assertCanSeeMoney(user);
  const scope = await loadProjectScope(projectId);
  if (!scope || !canViewProject(user, scope)) return null;

  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { id: true, code: true, name: true, client: { select: { name: true } } },
  });
  if (!project) return null;

  const rows = await prisma.boq.findMany({
    where: { projectId, deletedAt: null },
    include: contentInclude,
    orderBy: { version: "desc" },
  });

  const visible = rows.filter((b) => canViewStatus(user, b.status));

  const approved = visible.filter((b) => b.status === "approved");

  // Latest = highest version among non-archived BOQs.
  const latestVersion = Math.max(
    0,
    ...rows.filter((b) => b.status !== "archived").map((b) => b.version)
  );

  const boqs: BoqSummaryDto[] = visible.map((b) => ({
    id: b.id,
    version: b.version,
    status: b.status,
    title: b.title,
    updatedAt: b.updatedAt.toISOString(),
    totals: listTotals(b),
    isLatest: b.version === latestVersion && b.status !== "archived",
  }));

  return {
    project: {
      id: project.id,
      code: project.code,
      name: project.name,
      clientName: project.client.name,
    },
    boqs,
    approved: {
      count: approved.length,
      grandTotal: sumGrandTotals(approved),
    },
  };
}

export async function getBoqTree(
  user: CurrentUser,
  boqId: string
): Promise<BoqTreeDto | null> {
  assertCanSeeMoney(user);
  const b = await prisma.boq.findFirst({
    where: { id: boqId, deletedAt: null },
    include: {
      ...treeInclude,
      project: {
        select: { id: true, code: true, name: true, client: { select: { name: true } } },
      },
    },
  });
  if (!b) return null;
  // The hierarchical tree view only applies to project-bound BOQs.
  if (!b.projectId || !b.project) return null;

  const scope = await loadProjectScope(b.projectId);
  if (!scope || !canViewProject(user, scope)) return null;
  if (!canViewStatus(user, b.status)) return null;

  return {
    id: b.id,
    projectId: b.projectId,
    version: b.version,
    status: b.status,
    title: b.title,
    notes: b.notes,
    updatedAt: b.updatedAt.toISOString(),
    approvedAt: b.approvedAt?.toISOString() ?? null,
    project: {
      code: b.project.code,
      name: b.project.name,
      clientName: b.project.client.name,
    },
    sections: b.sections.map((s) => ({
      id: s.id,
      name: s.name,
      sortOrder: s.sortOrder,
      categories: s.categories.map((c) => ({
        id: c.id,
        name: c.name,
        sortOrder: c.sortOrder,
        items: c.items.map(itemToDto),
      })),
    })),
    totals: sumTotals(flattenCosts(b)),
  };
}

export async function listSupplierOptions(): Promise<SupplierOption[]> {
  const rows = await prisma.supplier.findMany({
    where: { deletedAt: null },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });
  return rows;
}

// ---- Authz context resolvers ------------------------------------------------

export type BoqContext = {
  boqId: string;
  status: BoqStatus;
  projectId: string | null;
};

export async function getBoqContext(boqId: string): Promise<BoqContext | null> {
  const b = await prisma.boq.findUnique({
    where: { id: boqId },
    select: { id: true, status: true, projectId: true },
  });
  return b ? { boqId: b.id, status: b.status, projectId: b.projectId } : null;
}

async function contextFromSection(sectionId: string): Promise<BoqContext | null> {
  const s = await prisma.boqSection.findUnique({
    where: { id: sectionId },
    select: { boq: { select: { id: true, status: true, projectId: true } } },
  });
  return s
    ? { boqId: s.boq.id, status: s.boq.status, projectId: s.boq.projectId }
    : null;
}

async function contextFromCategory(categoryId: string): Promise<BoqContext | null> {
  const c = await prisma.boqCategory.findUnique({
    where: { id: categoryId },
    select: {
      section: { select: { boq: { select: { id: true, status: true, projectId: true } } } },
    },
  });
  const b = c?.section.boq;
  return b ? { boqId: b.id, status: b.status, projectId: b.projectId } : null;
}

async function contextFromItem(itemId: string): Promise<BoqContext | null> {
  const i = await prisma.boqItem.findUnique({
    where: { id: itemId },
    select: {
      category: {
        select: {
          section: { select: { boq: { select: { id: true, status: true, projectId: true } } } },
        },
      },
    },
  });
  const b = i?.category?.section.boq;
  return b ? { boqId: b.id, status: b.status, projectId: b.projectId } : null;
}

export {
  contextFromSection,
  contextFromCategory,
  contextFromItem,
  loadProjectScope,
};

// ---- Lifecycle writes -------------------------------------------------------

/**
 * Starts a BOQ with the project's client already on it. The details are copied
 * rather than looked up later, so editing the client does not rewrite quotes.
 */
export async function createBoq(
  projectId: string,
  title: string | undefined,
  actorId: string
): Promise<string> {
  const max = await prisma.boq.aggregate({
    where: { projectId },
    _max: { version: true },
  });
  const version = (max._max.version ?? 0) + 1;
  const project = await prisma.project.findUniqueOrThrow({
    where: { id: projectId },
    select: {
      name: true,
      address: true,
      client: { select: { name: true, taxId: true, billingAddress: true } },
    },
  });
  const boq = await prisma.boq.create({
    data: {
      projectId,
      version,
      status: "draft",
      title: title ?? project.name,
      ...quotePartyFromProject(project),
      createdById: actorId,
      updatedById: actorId,
    },
    select: { id: true },
  });
  return boq.id;
}

/** What a copied line keeps: everything but its id, parent and timestamps. */
function itemContent(i: ItemRow) {
  return {
    materialId: i.materialId,
    supplierId: i.supplierId,
    itemCode: i.itemCode,
    sectionLabel: i.sectionLabel,
    description: i.description,
    size: i.size,
    unit: i.unit,
    quantity: i.quantity,
    materialCost: i.materialCost,
    laborCost: i.laborCost,
    equipmentCost: i.equipmentCost,
    overhead: i.overhead,
    profitPct: i.profitPct,
    sellingPrice: i.sellingPrice,
    notes: i.notes,
    sortOrder: i.sortOrder,
  };
}

/**
 * Deep-copy a BOQ into a new draft version (Duplicate / New Version).
 *
 * Carries both the flat lines the editor works on and the older section tree.
 * docNo and docDate stay behind: a copy must not reuse an issued เลขที่.
 */
export async function copyBoq(
  sourceBoqId: string,
  actorId: string,
  titleSuffix: string
): Promise<string> {
  const source = await prisma.boq.findUnique({
    where: { id: sourceBoqId },
    include: contentInclude,
  });
  if (!source) throw new Error("Source BOQ not found.");

  // Versions count within a project. Standalone BOQs are unrelated documents,
  // so a copy of one starts at v1 like any other new standalone BOQ.
  let version = 1;
  if (source.projectId) {
    const max = await prisma.boq.aggregate({
      where: { projectId: source.projectId },
      _max: { version: true },
    });
    version = (max._max.version ?? 0) + 1;
  }

  return prisma.$transaction(async (tx) => {
    const boq = await tx.boq.create({
      data: {
        projectId: source.projectId,
        version,
        status: "draft",
        title: `${source.title ?? "BOQ"}${titleSuffix}`,
        notes: source.notes,
        site: source.site,
        clientName: source.clientName,
        clientTaxId: source.clientTaxId,
        clientAddress: source.clientAddress,
        proposerName: source.proposerName,
        vatEnabled: source.vatEnabled,
        whtEnabled: source.whtEnabled,
        feeEnabled: source.feeEnabled,
        paymentSchedule: source.paymentSchedule ?? undefined,
        profitPct: source.profitPct,
        paymentAccountId: source.paymentAccountId,
        createdById: actorId,
        updatedById: actorId,
      },
      select: { id: true },
    });

    if (source.lineItems.length > 0) {
      await tx.boqItem.createMany({
        data: source.lineItems.map((i) => ({
          ...itemContent(i),
          boqId: boq.id,
        })),
      });
    }

    for (const s of source.sections) {
      const section = await tx.boqSection.create({
        data: { boqId: boq.id, name: s.name, sortOrder: s.sortOrder },
        select: { id: true },
      });
      for (const c of s.categories) {
        const category = await tx.boqCategory.create({
          data: { sectionId: section.id, name: c.name, sortOrder: c.sortOrder },
          select: { id: true },
        });
        if (c.items.length > 0) {
          await tx.boqItem.createMany({
            data: c.items.map((i) => ({
              ...itemContent(i),
              categoryId: category.id,
            })),
          });
        }
      }
    }

    return boq.id;
  });
}

export async function updateBoqMeta(
  boqId: string,
  data: { title?: string; notes?: string },
  actorId: string
): Promise<void> {
  await prisma.boq.update({
    where: { id: boqId },
    data: {
      ...(data.title !== undefined ? { title: data.title } : {}),
      ...(data.notes !== undefined ? { notes: data.notes } : {}),
      updatedById: actorId,
    },
  });
}

/** Any status but approved, which approveBoq() sets. */
export async function setBoqStatus(
  boqId: string,
  status: Exclude<BoqStatus, "approved">,
  actorId: string
): Promise<void> {
  await prisma.boq.update({
    where: { id: boqId },
    data: {
      status,
      updatedById: actorId,
      submittedAt: status === "submitted" ? new Date() : undefined,
    },
  });
}

/**
 * Approves a BOQ, and settles its เลขที่ and date where they were left blank.
 *
 * Blank ones are filled in from the day the sheet is opened, and an approved
 * BOQ is locked: without this its quotation and invoices would carry a new
 * number every day, with no field left to stop it.
 */
export async function approveBoq(boqId: string, actorId: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    // One at a time, or two approvals could be given the same number.
    await tx.$executeRaw`select pg_advisory_xact_lock(hashtext('boq_doc_no'))`;
    const boq = await tx.boq.findUniqueOrThrow({
      where: { id: boqId },
      select: { docNo: true, docDate: true },
    });
    const docDate = quoteDate(boq);
    await tx.boq.update({
      where: { id: boqId },
      data: {
        status: "approved",
        docNo: boq.docNo?.trim() || (await nextQuoteNo(docDate, tx)),
        docDate,
        approvedAt: new Date(),
        approvedById: actorId,
        updatedById: actorId,
      },
    });
  });
}

export async function softDeleteBoq(boqId: string, actorId: string): Promise<void> {
  await prisma.boq.update({
    where: { id: boqId },
    data: { status: "archived", deletedAt: new Date(), updatedById: actorId },
  });
}

// ---- Structure writes -------------------------------------------------------

async function nextSortOrder(
  tx: Prisma.TransactionClient | typeof prisma,
  table: "section" | "category" | "item",
  parentId: string
): Promise<number> {
  if (table === "section") {
    const r = await tx.boqSection.aggregate({
      where: { boqId: parentId },
      _max: { sortOrder: true },
    });
    return (r._max.sortOrder ?? -1) + 1;
  }
  if (table === "category") {
    const r = await tx.boqCategory.aggregate({
      where: { sectionId: parentId },
      _max: { sortOrder: true },
    });
    return (r._max.sortOrder ?? -1) + 1;
  }
  const r = await tx.boqItem.aggregate({
    where: { categoryId: parentId },
    _max: { sortOrder: true },
  });
  return (r._max.sortOrder ?? -1) + 1;
}

export async function addSection(boqId: string, name: string): Promise<string> {
  const sortOrder = await nextSortOrder(prisma, "section", boqId);
  const s = await prisma.boqSection.create({
    data: { boqId, name, sortOrder },
    select: { id: true },
  });
  return s.id;
}

export async function renameSection(id: string, name: string): Promise<void> {
  await prisma.boqSection.update({ where: { id }, data: { name } });
}

export async function deleteSection(id: string): Promise<void> {
  await prisma.boqSection.delete({ where: { id } });
}

export async function addCategory(sectionId: string, name: string): Promise<string> {
  const sortOrder = await nextSortOrder(prisma, "category", sectionId);
  const c = await prisma.boqCategory.create({
    data: { sectionId, name, sortOrder },
    select: { id: true },
  });
  return c.id;
}

export async function renameCategory(id: string, name: string): Promise<void> {
  await prisma.boqCategory.update({ where: { id }, data: { name } });
}

export async function deleteCategory(id: string): Promise<void> {
  await prisma.boqCategory.delete({ where: { id } });
}

export type ItemPatch = Partial<{
  itemCode: string | null;
  description: string;
  unit: string | null;
  quantity: number;
  materialCost: number;
  laborCost: number;
  equipmentCost: number;
  overhead: number;
  sellingPrice: number;
  supplierId: string | null;
  notes: string | null;
}>;

export async function addItem(categoryId: string): Promise<string> {
  const sortOrder = await nextSortOrder(prisma, "item", categoryId);
  const i = await prisma.boqItem.create({
    data: { categoryId, description: "New item", sortOrder },
    select: { id: true },
  });
  return i.id;
}

export async function updateItem(id: string, patch: ItemPatch): Promise<void> {
  await prisma.boqItem.update({ where: { id }, data: patch });
}

export async function deleteItem(id: string): Promise<void> {
  await prisma.boqItem.delete({ where: { id } });
}

export async function duplicateItem(id: string): Promise<string> {
  const src = await prisma.boqItem.findUnique({ where: { id } });
  if (!src) throw new Error("Item not found.");
  const sortOrder = await nextSortOrder(prisma, "item", src.categoryId ?? "");
  const copy = await prisma.boqItem.create({
    data: {
      categoryId: src.categoryId,
      materialId: src.materialId,
      supplierId: src.supplierId,
      itemCode: src.itemCode,
      description: `${src.description} (copy)`,
      unit: src.unit,
      quantity: src.quantity,
      materialCost: src.materialCost,
      laborCost: src.laborCost,
      equipmentCost: src.equipmentCost,
      overhead: src.overhead,
      sellingPrice: src.sellingPrice,
      notes: src.notes,
      sortOrder,
    },
    select: { id: true },
  });
  return copy.id;
}

/** Swap sort order with the adjacent sibling in the given direction. */
async function reorder(
  kind: "section" | "category" | "item",
  id: string,
  direction: "up" | "down"
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    if (kind === "section") {
      const cur = await tx.boqSection.findUnique({ where: { id } });
      if (!cur) return;
      const neighbor = await tx.boqSection.findFirst({
        where: {
          boqId: cur.boqId,
          sortOrder: direction === "up" ? { lt: cur.sortOrder } : { gt: cur.sortOrder },
        },
        orderBy: { sortOrder: direction === "up" ? "desc" : "asc" },
      });
      if (!neighbor) return;
      await tx.boqSection.update({ where: { id: cur.id }, data: { sortOrder: neighbor.sortOrder } });
      await tx.boqSection.update({ where: { id: neighbor.id }, data: { sortOrder: cur.sortOrder } });
    } else if (kind === "category") {
      const cur = await tx.boqCategory.findUnique({ where: { id } });
      if (!cur) return;
      const neighbor = await tx.boqCategory.findFirst({
        where: {
          sectionId: cur.sectionId,
          sortOrder: direction === "up" ? { lt: cur.sortOrder } : { gt: cur.sortOrder },
        },
        orderBy: { sortOrder: direction === "up" ? "desc" : "asc" },
      });
      if (!neighbor) return;
      await tx.boqCategory.update({ where: { id: cur.id }, data: { sortOrder: neighbor.sortOrder } });
      await tx.boqCategory.update({ where: { id: neighbor.id }, data: { sortOrder: cur.sortOrder } });
    } else {
      const cur = await tx.boqItem.findUnique({ where: { id } });
      if (!cur) return;
      const neighbor = await tx.boqItem.findFirst({
        where: {
          categoryId: cur.categoryId,
          sortOrder: direction === "up" ? { lt: cur.sortOrder } : { gt: cur.sortOrder },
        },
        orderBy: { sortOrder: direction === "up" ? "desc" : "asc" },
      });
      if (!neighbor) return;
      await tx.boqItem.update({ where: { id: cur.id }, data: { sortOrder: neighbor.sortOrder } });
      await tx.boqItem.update({ where: { id: neighbor.id }, data: { sortOrder: cur.sortOrder } });
    }
  });
}

export const moveSection = (id: string, dir: "up" | "down") => reorder("section", id, dir);
export const moveCategory = (id: string, dir: "up" | "down") => reorder("category", id, dir);
export const moveItem = (id: string, dir: "up" | "down") => reorder("item", id, dir);

// ---- Flat single-price BOQ (quotation-style document) -----------------------
// A simpler, document-style BOQ where each line has one Unit Price. Line items
// are linked directly to the BOQ (boqId set, no category). Runs alongside the
// hierarchical model without disturbing it.

export type BoqFlatLine = {
  id: string;
  sectionLabel: string;
  description: string;
  size: string;
  quantity: number;
  unit: string;
  /** Per unit, internal only — never printed on the quotation. */
  materialCost: number;
  laborCost: number;
  /** กำไร % on cost that sets unitPrice; null when the price was typed. */
  profitPct: number | null;
  unitPrice: number;
  total: number;
};

export type BoqMilestone = {
  label: string;
  percent: number;
  /** What the งวด is paid against, printed beside it on the quotation. */
  note?: string;
};

function parseMilestones(value: unknown): BoqMilestone[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((m) => ({
      label: typeof m?.label === "string" ? m.label : "",
      percent: Number(m?.percent) || 0,
      note: typeof m?.note === "string" ? m.note : undefined,
    }))
    .filter((m) => m.label !== "" || m.percent !== 0);
}

/**
 * The next เลขที่ for a quotation dated `date` — DDMMYYYY-NN.
 *
 * Counts numbers already issued that day rather than quotations drafted:
 * a draft that never went out must not take a number with it.
 */
export async function nextQuoteNo(
  date: Date,
  db: Prisma.TransactionClient | typeof prisma = prisma
): Promise<string> {
  const prefix = quoteDateKey(date);
  const rows = await db.boq.findMany({
    where: { docNo: { startsWith: `${prefix}-` } },
    select: { docNo: true },
  });

  let highest = 0;
  for (const r of rows) {
    const n = parseInt((r.docNo ?? "").slice(prefix.length + 1), 10);
    if (Number.isFinite(n) && n > highest) highest = n;
  }
  return `${prefix}-${String(highest + 1).padStart(2, "0")}`;
}

export type BoqFlatDoc = {
  id: string;
  title: string | null;
  status: BoqStatus;
  version: number;
  proposerName: string | null;
  vatEnabled: boolean;
  whtEnabled: boolean;
  feeEnabled: boolean;
  terms: string | null;
  milestones: BoqMilestone[];
  site: string | null;
  clientName: string | null;
  /** Buyer identity for the form: the BOQ's own, else the project's client. */
  clientTaxId: string | null;
  clientAddress: string | null;
  docDate: string | null;
  /** เลขที่ as issued; null until one is set. */
  docNo: string | null;
  /** The number "ออกเลขที่" would assign — next in that date's run. */
  nextDocNo: string;
  /** กำไร % a newly costed line starts from. */
  profitPct: number | null;
  /** Where the quotation asks to be paid; null is the company's account. */
  paymentAccountId: string | null;
  project: { id: string; name: string; code: string; clientName: string } | null;
  /** Prices as typed into the editor, before any 3% gross-up. */
  lines: BoqFlatLine[];
  subtotal: number;
  baseSubtotal: number;
  grossUp: number;
  fee: number;
  preVat: number;
  vat: number;
  wht: number;
  grandTotal: number;
};

const round2 = (n: number): number => Math.round((n + Number.EPSILON) * 100) / 100;

export async function getBoqFlat(
  user: CurrentUser,
  boqId: string
): Promise<BoqFlatDoc | null> {
  assertCanSeeMoney(user);
  const b = await prisma.boq.findUnique({
    where: { id: boqId },
    include: {
      project: {
        select: {
          id: true,
          name: true,
          code: true,
          address: true,
          client: {
            select: { name: true, taxId: true, billingAddress: true },
          },
        },
      },
      lineItems: { orderBy: { sortOrder: "asc" } },
    },
  });
  if (!b) return null;

  // Standalone BOQ (no project): internal staff or the creator may view it.
  if (b.projectId === null) {
    const internal = ["owner", "admin", "ae"].includes(user.role);
    if (!internal && b.createdById !== user.id) return null;
  } else {
    const scope = await loadProjectScope(b.projectId);
    if (!scope || !canViewProject(user, scope)) return null;
  }

  const lines: BoqFlatLine[] = b.lineItems.map((i) => {
    const quantity = i.quantity.toNumber();
    const unitPrice = i.sellingPrice.toNumber();
    return {
      id: i.id,
      sectionLabel: i.sectionLabel ?? "",
      description: i.description ?? "",
      size: i.size ?? "",
      quantity,
      unit: i.unit ?? "",
      materialCost: i.materialCost.toNumber(),
      laborCost: i.laborCost.toNumber(),
      profitPct: i.profitPct?.toNumber() ?? null,
      unitPrice,
      total: round2(quantity * unitPrice),
    };
  });

  const party = b.project ? quotePartyFromProject(b.project) : null;

  // `lines` keeps the prices as typed, so the editor edits the real figures;
  // the grossed-up copy computeQuote returns is rebuilt where it is displayed.
  const { lines: _effectiveLines, ...totals } = computeQuote(lines, {
    vatEnabled: b.vatEnabled,
    whtEnabled: b.whtEnabled,
    feeEnabled: b.feeEnabled,
  });

  return {
    id: b.id,
    title: b.title,
    status: b.status,
    version: b.version,
    proposerName: b.proposerName,
    vatEnabled: b.vatEnabled,
    whtEnabled: b.whtEnabled,
    feeEnabled: b.feeEnabled,
    terms: b.notes,
    milestones: parseMilestones(b.paymentSchedule),
    // What the BOQ itself says, blank included; the project's client only
    // where the field was never filled in.
    site: b.site ?? party?.site ?? null,
    clientName: b.clientName ?? party?.clientName ?? null,
    clientTaxId: b.clientTaxId ?? party?.clientTaxId ?? null,
    clientAddress: b.clientAddress ?? party?.clientAddress ?? null,
    docDate: b.docDate ? b.docDate.toISOString().slice(0, 10) : null,
    docNo: b.docNo,
    nextDocNo: await nextQuoteNo(b.docDate ?? new Date()),
    profitPct: b.profitPct?.toNumber() ?? null,
    paymentAccountId: b.paymentAccountId,
    project: b.project
      ? {
          id: b.project.id,
          name: b.project.name,
          code: b.project.code,
          clientName: b.project.client.name,
        }
      : null,
    lines,
    ...totals,
  };
}

export async function createStandaloneBoq(
  title: string | undefined,
  actorId: string
): Promise<string> {
  const created = await prisma.boq.create({
    data: { title, createdById: actorId },
    select: { id: true },
  });
  return created.id;
}

export async function addFlatLine(boqId: string): Promise<string> {
  const agg = await prisma.boqItem.aggregate({
    where: { boqId },
    _max: { sortOrder: true },
  });
  const sortOrder = (agg._max.sortOrder ?? -1) + 1;
  const created = await prisma.boqItem.create({
    data: { boqId, description: "", sortOrder },
    select: { id: true },
  });
  return created.id;
}

export type FlatLinePatch = Partial<{
  sectionLabel: string;
  description: string;
  size: string;
  quantity: number;
  unit: string;
  materialCost: number;
  laborCost: number;
  profitPct: number | null;
  unitPrice: number;
}>;

export async function updateFlatLine(
  id: string,
  patch: FlatLinePatch
): Promise<void> {
  const data: Prisma.BoqItemUpdateInput = {};
  if (patch.sectionLabel !== undefined) data.sectionLabel = patch.sectionLabel;
  if (patch.description !== undefined) data.description = patch.description;
  if (patch.size !== undefined) data.size = patch.size;
  if (patch.unit !== undefined) data.unit = patch.unit;
  if (patch.quantity !== undefined) data.quantity = patch.quantity;
  if (patch.materialCost !== undefined) data.materialCost = patch.materialCost;
  if (patch.laborCost !== undefined) data.laborCost = patch.laborCost;
  if (patch.profitPct !== undefined) data.profitPct = patch.profitPct;
  if (patch.unitPrice !== undefined) data.sellingPrice = patch.unitPrice;
  await prisma.boqItem.update({ where: { id }, data });
}

/**
 * Puts every costed line on one กำไร % and makes it the BOQ's default.
 * Lines without a cost keep their price: there is nothing to mark up.
 */
export async function applyProfitPct(
  boqId: string,
  profitPct: number
): Promise<void> {
  const items = await prisma.boqItem.findMany({
    where: { boqId },
    select: { id: true, materialCost: true, laborCost: true },
  });
  const updates = items.flatMap((i) => {
    const cost = i.materialCost.plus(i.laborCost).toNumber();
    if (cost <= 0) return [];
    return prisma.boqItem.update({
      where: { id: i.id },
      data: { profitPct, sellingPrice: priceFromCost(cost, profitPct) },
    });
  });
  await prisma.$transaction([
    prisma.boq.update({ where: { id: boqId }, data: { profitPct } }),
    ...updates,
  ]);
}

export async function deleteFlatLine(id: string): Promise<void> {
  await prisma.boqItem.delete({ where: { id } });
}

export async function flatLineContext(id: string): Promise<BoqContext | null> {
  const i = await prisma.boqItem.findUnique({
    where: { id },
    select: { boq: { select: { id: true, status: true, projectId: true } } },
  });
  return i?.boq
    ? { boqId: i.boq.id, status: i.boq.status, projectId: i.boq.projectId }
    : null;
}

export type BoqHeaderPatch = Partial<{
  title: string;
  proposerName: string;
  vatEnabled: boolean;
  whtEnabled: boolean;
  feeEnabled: boolean;
  terms: string;
  milestones: BoqMilestone[];
  site: string;
  clientName: string;
  clientTaxId: string;
  clientAddress: string;
  docNo: string;
  docDate: string | null;
  profitPct: number | null;
}>;

export async function updateBoqHeader(
  boqId: string,
  patch: BoqHeaderPatch
): Promise<void> {
  const data: Prisma.BoqUpdateInput = {};
  if (patch.title !== undefined) data.title = patch.title;
  if (patch.proposerName !== undefined) data.proposerName = patch.proposerName;
  if (patch.vatEnabled !== undefined) data.vatEnabled = patch.vatEnabled;
  if (patch.whtEnabled !== undefined) data.whtEnabled = patch.whtEnabled;
  if (patch.feeEnabled !== undefined) data.feeEnabled = patch.feeEnabled;
  if (patch.terms !== undefined) data.notes = patch.terms;
  if (patch.milestones !== undefined) {
    data.paymentSchedule = patch.milestones as Prisma.InputJsonValue;
  }
  if (patch.site !== undefined) data.site = patch.site;
  if (patch.clientName !== undefined) data.clientName = patch.clientName;
  if (patch.clientTaxId !== undefined) data.clientTaxId = patch.clientTaxId;
  if (patch.clientAddress !== undefined) {
    data.clientAddress = patch.clientAddress;
  }
  if (patch.docNo !== undefined) data.docNo = patch.docNo;
  if (patch.profitPct !== undefined) data.profitPct = patch.profitPct;
  if (patch.docDate !== undefined) {
    data.docDate = patch.docDate ? new Date(patch.docDate) : null;
  }
  await prisma.boq.update({ where: { id: boqId }, data });
}

export async function setBoqPaymentAccount(
  boqId: string,
  paymentAccountId: string | null,
  actorId: string
): Promise<void> {
  await prisma.boq.update({
    where: { id: boqId },
    data: { paymentAccountId, updatedById: actorId },
  });
}

// ---- Global BOQ list (across all projects in the user's scope) ---------------

/** Projects a non-internal user can see (internal staff see all of them). */
function boqProjectScope(user: CurrentUser): Prisma.ProjectWhereInput {
  if (user.role === "client") return { client: { portalUserId: user.id } };
  return {
    OR: [
      { managerId: user.id },
      { members: { some: { userId: user.id } } },
    ],
  };
}

export type BoqGlobalRow = {
  id: string;
  title: string | null;
  status: BoqStatus;
  version: number;
  updatedAt: string;
  grandTotal: number;
  /** Lines on the BOQ; 0 means a copy of it would be empty. */
  itemCount: number;
  project: { id: string; name: string; code: string; clientName: string } | null;
};

export async function listAllBoqs(user: CurrentUser): Promise<BoqGlobalRow[]> {
  assertCanSeeMoney(user);
  // Internal staff see every BOQ, so they get no scope filter at all. Do not
  // write it as `OR: [{ project: {} }, { projectId: null }]`: Prisma drops the
  // empty `project` branch, which hides every project BOQ.
  // Others see BOQs of their projects plus standalone ones they created.
  const scope: Prisma.BoqWhereInput = canViewAllProjects(user.role)
    ? {}
    : {
        OR: [
          { project: boqProjectScope(user) },
          { projectId: null, createdById: user.id },
        ],
      };

  // Push the status restriction into the query itself instead of fetching
  // `take: 300` rows and filtering afterward — otherwise a role limited to
  // e.g. only "approved" BOQs could see fewer than 300 rows even though more
  // exist, and rows visible to that role beyond the 300th would never surface.
  const visible = visibleStatusesFor(user.role);

  const boqs = await prisma.boq.findMany({
    where: {
      deletedAt: null,
      ...scope,
      ...(visible ? { status: { in: visible as BoqStatus[] } } : {}),
    },
    orderBy: { updatedAt: "desc" },
    include: {
      project: {
        select: {
          id: true,
          name: true,
          code: true,
          client: { select: { name: true } },
        },
      },
      lineItems: { select: { quantity: true, sellingPrice: true } },
    },
    take: 300,
  });

  return boqs
    .map((b) => {
      const lines = b.lineItems.map((i) => ({
        quantity: i.quantity.toNumber(),
        unitPrice: i.sellingPrice.toNumber(),
      }));
      const { grandTotal } = computeQuote(lines, {
        vatEnabled: b.vatEnabled,
        whtEnabled: b.whtEnabled,
        feeEnabled: b.feeEnabled,
      });
      return {
        id: b.id,
        title: b.title,
        status: b.status,
        version: b.version,
        updatedAt: b.updatedAt.toISOString(),
        grandTotal,
        itemCount: b.lineItems.length,
        project: b.project
          ? {
              id: b.project.id,
              name: b.project.name,
              code: b.project.code,
              clientName: b.project.client.name,
            }
          : null,
      };
    });
}
