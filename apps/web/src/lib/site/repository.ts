import crypto from "crypto";

import { prisma } from "@/lib/db";
import type { CurrentUser } from "@/lib/auth/session";
import type { Role } from "@/lib/auth/roles";
import { createSupabaseServiceRoleClient } from "@/lib/supabase/serviceRole";
import { canViewAllProjects } from "@/lib/projects/permissions";

/**
 * Data access for the site portal (/site) — the only surface clients, site
 * engineers and workers ever see.
 *
 * Every selection here is deliberately narrow: no contractValue, budgetCost,
 * actualCost, BOQ, wage or payment field is ever read, so a price cannot leak
 * through this module even by accident. Milestones ride on the existing Task
 * model and site photos on Photo.
 */

const BUCKET = "site-photos";

/** The projects a portal user is attached to — assignment, or their client record. */
function scopeWhere(user: CurrentUser) {
  if (canViewAllProjects(user.role)) return {};
  // Either route counts. The users screen offers a project picker for every
  // role, so a client assigned to a project there has to see it whether or
  // not anyone also linked them to the client record.
  if (user.role === "client")
    return {
      OR: [
        { client: { portalUserId: user.id } },
        { members: { some: { userId: user.id } } },
      ],
    };
  return {
    OR: [{ managerId: user.id }, { members: { some: { userId: user.id } } }],
  };
}

export type SiteProjectCard = {
  id: string;
  name: string;
  status: string;
  progress: number;
  photoCount: number;
  milestoneDone: number;
  milestoneTotal: number;
};

export async function listSiteProjects(
  user: CurrentUser
): Promise<SiteProjectCard[]> {
  const rows = await prisma.project.findMany({
    where: { deletedAt: null, ...scopeWhere(user) },
    orderBy: { updatedAt: "desc" },
    take: 100,
    select: {
      id: true,
      name: true,
      status: true,
      progressPct: true,
      _count: { select: { photos: { where: { deletedAt: null } } } },
      tasks: { where: { deletedAt: null }, select: { status: true } },
    },
  });

  return rows.map((p) => ({
    id: p.id,
    name: p.name,
    status: p.status,
    progress: p.progressPct.toNumber(),
    photoCount: p._count.photos,
    milestoneDone: p.tasks.filter((t) => t.status === "done").length,
    milestoneTotal: p.tasks.length,
  }));
}

/** How many projects this user can reach — cheap enough to ask on any page. */
export async function countSiteProjects(user: CurrentUser): Promise<number> {
  return prisma.project.count({
    where: { deletedAt: null, ...scopeWhere(user) },
  });
}

export type SiteMilestone = {
  id: string;
  name: string;
  description: string | null;
  status: string;
  plannedStart: string | null;
  plannedEnd: string | null;
  /** Latest forecast finish — drifts from plannedEnd as the job moves. */
  forecastEnd: string | null;
  quantityDone: number | null;
  quantityTotal: number | null;
  quantityUnit: string | null;
  location: string | null;
  /** Signed off, which is not the same as built. */
  inspection: string;
  inspectedAt: string | null;
  sortOrder: number;
};

export type SitePhoto = {
  id: string;
  url: string;
  caption: string | null;
  takenAt: string;
  uploaderName: string | null;
};

/**
 * One day's work on one thing, with the photos taken that day. It hangs off
 * either a step or a site-log entry, so every list on the page records a
 * day the same way.
 */
export type SiteDailyLog = {
  id: string;
  milestoneId: string | null;
  entryId: string | null;
  workDate: string;
  note: string | null;
  authorName: string | null;
  photos: { id: string; url: string }[];
};

/** What a daily note is filed against — exactly one of the two. */
export type DailyLogTarget =
  | { milestoneId: string; entryId?: undefined }
  | { entryId: string; milestoneId?: undefined };

export type SiteProjectDetail = {
  id: string;
  name: string;
  status: string;
  progress: number;
  address: string | null;
  startDate: string | null;
  endDate: string | null;
  milestones: SiteMilestone[];
  photos: SitePhoto[];
  dailyLogs: SiteDailyLog[];
  log: SiteLogItem[];
};

/** Null when the project does not exist or is out of this user's scope. */
export async function getSiteProject(
  user: CurrentUser,
  projectId: string,
  withCost: boolean
): Promise<SiteProjectDetail | null> {
  const p = await prisma.project.findFirst({
    where: { id: projectId, deletedAt: null, ...scopeWhere(user) },
    select: {
      id: true,
      name: true,
      status: true,
      progressPct: true,
      address: true,
      startDate: true,
      endDate: true,
      tasks: {
        where: { deletedAt: null },
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
        select: {
          id: true,
          name: true,
          description: true,
          status: true,
          plannedStart: true,
          plannedEnd: true,
          forecastEnd: true,
          quantityDone: true,
          quantityTotal: true,
          quantityUnit: true,
          location: true,
          inspection: true,
          inspectedAt: true,
          sortOrder: true,
        },
      },
      photos: {
        where: { deletedAt: null },
        orderBy: [{ takenAt: "desc" }, { createdAt: "desc" }],
        take: 200,
        select: {
          id: true,
          fileUrl: true,
          caption: true,
          takenAt: true,
          createdAt: true,
          uploader: { select: { fullName: true, email: true } },
        },
      },
    },
  });
  if (!p) return null;

  const [log, dailyLogs] = await Promise.all([
    listSiteLog(p.id, withCost, user.role),
    listDailyLogs(p.id),
  ]);

  return {
    id: p.id,
    name: p.name,
    status: p.status,
    progress: p.progressPct.toNumber(),
    address: p.address,
    startDate: p.startDate ? p.startDate.toISOString().slice(0, 10) : null,
    endDate: p.endDate ? p.endDate.toISOString().slice(0, 10) : null,
    milestones: p.tasks.map((t) => ({
      id: t.id,
      name: t.name,
      description: t.description,
      status: t.status,
      plannedStart: t.plannedStart
        ? t.plannedStart.toISOString().slice(0, 10)
        : null,
      plannedEnd: t.plannedEnd ? t.plannedEnd.toISOString().slice(0, 10) : null,
      forecastEnd: t.forecastEnd
        ? t.forecastEnd.toISOString().slice(0, 10)
        : null,
      quantityDone: t.quantityDone ? t.quantityDone.toNumber() : null,
      quantityTotal: t.quantityTotal ? t.quantityTotal.toNumber() : null,
      quantityUnit: t.quantityUnit,
      location: t.location,
      inspection: t.inspection,
      inspectedAt: t.inspectedAt ? t.inspectedAt.toISOString() : null,
      sortOrder: t.sortOrder,
    })),
    photos: p.photos.map((ph) => ({
      id: ph.id,
      url: ph.fileUrl,
      caption: ph.caption,
      takenAt: (ph.takenAt ?? ph.createdAt).toISOString(),
      uploaderName: ph.uploader?.fullName ?? ph.uploader?.email ?? null,
    })),
    dailyLogs,
    log,
  };
}

// ---- Daily work notes -------------------------------------------------------

export async function listDailyLogs(
  projectId: string
): Promise<SiteDailyLog[]> {
  const rows = await prisma.siteDailyLog.findMany({
    where: { projectId, deletedAt: null },
    orderBy: [{ workDate: "desc" }, { createdAt: "desc" }],
    select: {
      id: true,
      milestoneId: true,
      entryId: true,
      workDate: true,
      note: true,
      createdBy: { select: { fullName: true, email: true } },
      photos: {
        where: { deletedAt: null },
        orderBy: { createdAt: "asc" },
        select: { id: true, fileUrl: true },
      },
    },
  });

  return rows.map((r) => ({
    id: r.id,
    milestoneId: r.milestoneId,
    entryId: r.entryId,
    workDate: r.workDate.toISOString().slice(0, 10),
    note: r.note,
    authorName: r.createdBy?.fullName ?? r.createdBy?.email ?? null,
    photos: r.photos.map((p) => ({ id: p.id, url: p.fileUrl })),
  }));
}

export async function addDailyLog(
  projectId: string,
  target: DailyLogTarget,
  workDate: string,
  note: string | null,
  actorId: string
): Promise<string> {
  const row = await prisma.siteDailyLog.create({
    data: {
      projectId,
      milestoneId: target.milestoneId ?? null,
      entryId: target.entryId ?? null,
      workDate: new Date(`${workDate}T00:00:00`),
      note,
      createdById: actorId,
    },
    select: { id: true },
  });
  return row.id;
}

/**
 * Edits a note in place. The photos filed under it were given its date as
 * their taken-at, so they move with it — otherwise correcting the day here
 * would leave them filed under the old one in the gallery.
 */
export async function updateDailyLog(
  logId: string,
  workDate: string,
  note: string | null
): Promise<string> {
  const day = new Date(`${workDate}T00:00:00`);
  const row = await prisma.siteDailyLog.update({
    where: { id: logId },
    data: { workDate: day, note },
    select: { projectId: true },
  });
  await prisma.photo.updateMany({
    where: { dailyLogId: logId, deletedAt: null },
    data: { takenAt: day },
  });
  return row.projectId;
}

/** The project a note belongs to, for authorizing an edit or an upload. */
export async function dailyLogProject(logId: string): Promise<string | null> {
  const row = await prisma.siteDailyLog.findUnique({
    where: { id: logId },
    select: { projectId: true },
  });
  return row?.projectId ?? null;
}

export async function deleteDailyLog(logId: string): Promise<void> {
  await prisma.siteDailyLog.update({
    where: { id: logId },
    data: { deletedAt: new Date() },
  });
}

export async function restoreDailyLog(logId: string): Promise<void> {
  await prisma.siteDailyLog.update({
    where: { id: logId },
    data: { deletedAt: null },
  });
}

/**
 * A photo filed under a day's note. It is written to the same `photos` table
 * as any other site photo — with the note's date as takenAt — so it shows up
 * in the project gallery as well, rather than being hidden inside the note.
 */
export async function addDailyLogPhoto(
  projectId: string,
  logId: string,
  milestoneId: string | null,
  workDate: Date,
  file: { buffer: Buffer; contentType: string },
  actorId: string
): Promise<void> {
  const ext = file.contentType === "image/png" ? "png" : "jpg";
  const storagePath = `${projectId}/${crypto.randomUUID()}.${ext}`;

  const supabase = createSupabaseServiceRoleClient();
  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(storagePath, file.buffer, { contentType: file.contentType });
  if (error) throw error;

  const { data } = supabase.storage.from(BUCKET).getPublicUrl(storagePath);

  await prisma.photo.create({
    data: {
      projectId,
      taskId: milestoneId,
      dailyLogId: logId,
      fileUrl: data.publicUrl,
      takenAt: workDate,
      uploadedById: actorId,
    },
  });
}

/** Where to file a photo: the note's project, step and date in one read. */
export async function dailyLogTarget(logId: string): Promise<{
  projectId: string;
  milestoneId: string | null;
  workDate: Date;
} | null> {
  const row = await prisma.siteDailyLog.findUnique({
    where: { id: logId },
    select: { projectId: true, milestoneId: true, workDate: true },
  });
  return row;
}

/** Which project a milestone belongs to, for authorizing an edit to it. */
export async function milestoneProject(
  milestoneId: string
): Promise<string | null> {
  const t = await prisma.task.findUnique({
    where: { id: milestoneId },
    select: { projectId: true },
  });
  return t?.projectId ?? null;
}

/** True when the user is attached to the project (or sees everything). */
export async function canAccessProject(
  user: CurrentUser,
  projectId: string
): Promise<boolean> {
  const hit = await prisma.project.findFirst({
    where: { id: projectId, deletedAt: null, ...scopeWhere(user) },
    select: { id: true },
  });
  return hit !== null;
}

// ---- Milestones -------------------------------------------------------------

export async function addMilestone(
  projectId: string,
  name: string,
  plannedEnd: string | null,
  actorId: string
): Promise<void> {
  const last = await prisma.task.findFirst({
    where: { projectId, deletedAt: null },
    orderBy: { sortOrder: "desc" },
    select: { sortOrder: true },
  });
  await prisma.task.create({
    data: {
      projectId,
      name,
      plannedEnd: plannedEnd ? new Date(plannedEnd) : null,
      sortOrder: (last?.sortOrder ?? 0) + 1,
      createdById: actorId,
    },
  });
  await syncProgress(projectId);
}

export async function setMilestoneStatus(
  milestoneId: string,
  status: "todo" | "in_progress" | "done",
  actorId: string
): Promise<string | null> {
  const task = await prisma.task.update({
    where: { id: milestoneId },
    data: {
      status,
      progressPct: status === "done" ? 100 : status === "in_progress" ? 50 : 0,
      updatedById: actorId,
    },
    select: { projectId: true },
  });
  await syncProgress(task.projectId);
  return task.projectId;
}

/**
 * Undo for a deleted step. Deletes here are soft, so this is a flag flip
 * rather than a re-insert, and the step comes back with its progress,
 * inspection state and approvals still attached.
 */
export async function restoreMilestone(milestoneId: string): Promise<string> {
  const t = await prisma.task.update({
    where: { id: milestoneId },
    data: { deletedAt: null },
    select: { projectId: true },
  });
  await syncProgress(t.projectId);
  return t.projectId;
}

export async function deleteMilestone(milestoneId: string): Promise<string> {
  const task = await prisma.task.update({
    where: { id: milestoneId },
    data: { deletedAt: new Date() },
    select: { projectId: true },
  });
  await syncProgress(task.projectId);
  return task.projectId;
}

/**
 * Keeps the project's headline percentage in step with its milestones, so the
 * bar the client sees cannot drift from the list underneath it. A project with
 * no milestones keeps whatever the back office set by hand.
 */
async function syncProgress(projectId: string): Promise<void> {
  const tasks = await prisma.task.findMany({
    where: { projectId, deletedAt: null },
    select: { status: true },
  });
  if (tasks.length === 0) return;
  const done = tasks.filter((t) => t.status === "done").length;
  const pct = Math.round((done / tasks.length) * 100);
  await prisma.project.update({
    where: { id: projectId },
    data: { progressPct: pct },
  });
}

// ---- Photos -----------------------------------------------------------------

export async function uploadSitePhoto(
  projectId: string,
  file: { buffer: Buffer; contentType: string },
  caption: string | null,
  takenAt: Date,
  actorId: string
): Promise<void> {
  const ext = file.contentType === "image/png" ? "png" : "jpg";
  const storagePath = `${projectId}/${crypto.randomUUID()}.${ext}`;

  const supabase = createSupabaseServiceRoleClient();
  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(storagePath, file.buffer, { contentType: file.contentType });
  if (error) throw error;

  const { data } = supabase.storage.from(BUCKET).getPublicUrl(storagePath);

  await prisma.photo.create({
    data: {
      projectId,
      fileUrl: data.publicUrl,
      caption,
      takenAt,
      uploadedById: actorId,
    },
  });
}

export async function restoreSitePhoto(photoId: string): Promise<string> {
  const photo = await prisma.photo.update({
    where: { id: photoId },
    data: { deletedAt: null },
    select: { projectId: true },
  });
  return photo.projectId;
}

export async function deleteSitePhoto(photoId: string): Promise<string> {
  const photo = await prisma.photo.update({
    where: { id: photoId },
    data: { deletedAt: new Date() },
    select: { projectId: true },
  });
  return photo.projectId;
}

// ---- Milestone detail: actual vs plan, and sign-off ------------------------

export type MilestoneProgressInput = {
  quantityDone: number | null;
  quantityTotal: number | null;
  quantityUnit: string | null;
  location: string | null;
  forecastEnd: string | null;
};

export async function setMilestoneProgress(
  milestoneId: string,
  input: MilestoneProgressInput,
  actorId: string
): Promise<string> {
  const t = await prisma.task.update({
    where: { id: milestoneId },
    data: {
      quantityDone: input.quantityDone,
      quantityTotal: input.quantityTotal,
      quantityUnit: input.quantityUnit,
      location: input.location,
      forecastEnd: input.forecastEnd ? new Date(input.forecastEnd) : null,
      updatedById: actorId,
    },
    select: { projectId: true },
  });
  return t.projectId;
}

export async function setMilestoneInspection(
  milestoneId: string,
  inspection: "not_required" | "pending" | "passed" | "failed",
  actorId: string
): Promise<string> {
  const t = await prisma.task.update({
    where: { id: milestoneId },
    data: {
      inspection,
      // Only a decided outcome stamps a date; going back to pending clears it.
      inspectedAt:
        inspection === "passed" || inspection === "failed" ? new Date() : null,
      inspectedById:
        inspection === "passed" || inspection === "failed" ? actorId : null,
    },
    select: { projectId: true },
  });
  return t.projectId;
}

// ---- Site log: blockers, decisions, variations, materials, drawings --------

export type SiteLogKind =
  | "issue"
  | "approval"
  | "variation"
  | "material"
  | "document"
  | "lookahead";

export type SiteLogStatus =
  | "open"
  | "waiting"
  | "resolved"
  | "rejected"
  | "cancelled";

export type SiteLogFile = {
  id: string;
  /** Our own route, not the storage URL — see app/api/site-files. */
  url: string;
  name: string;
  contentType: string | null;
  sizeBytes: number | null;
  /** True for the types a browser will render inline rather than download. */
  isImage: boolean;
  uploadedById: string | null;
};

export type SiteLogItem = {
  id: string;
  kind: SiteLogKind;
  title: string;
  detail: string | null;
  ownerName: string | null;
  dueDate: string | null;
  status: SiteLogStatus;
  milestoneId: string | null;
  milestoneName: string | null;
  responseNote: string | null;
  /** Typed in when answering; falls back to the account that answered. */
  approverName: string | null;
  /** Drawn signature, when one was captured. */
  signatureUrl: string | null;
  respondedByName: string | null;
  respondedAt: string | null;
  daysImpact: number | null;
  /** Null unless the viewer may see money — stripped in the repository. */
  costImpact: number | null;
  refDoc: string | null;
  revision: string | null;
  approvedAt: string | null;
  orderedAt: string | null;
  etaAt: string | null;
  arrivedAt: string | null;
  /** Roles allowed to see it; empty means everyone on the project. */
  visibleRoles: string[];
  files: SiteLogFile[];
  createdAt: string;
};

/** Owner and admin are the company — a document is never hidden from them. */
const ALWAYS_SEES: readonly Role[] = ["owner", "admin"];

const d = (x: Date | null) => (x ? x.toISOString().slice(0, 10) : null);

/**
 * `withCost` is passed in rather than read here so the caller must decide
 * explicitly; the portal passes false for every role that fails canSeeMoney,
 * and the column simply never reaches the client bundle.
 */
export async function listSiteLog(
  projectId: string,
  withCost: boolean,
  viewerRole: Role
): Promise<SiteLogItem[]> {
  // An empty list is the pre-setting default and means everyone; owner and
  // admin bypass it so nothing can be hidden from the company itself.
  const visibleToViewer = ALWAYS_SEES.includes(viewerRole)
    ? {}
    : {
        OR: [
          { visibleRoles: { isEmpty: true } },
          { visibleRoles: { has: viewerRole } },
        ],
      };

  const rows = await prisma.siteLogEntry.findMany({
    where: { projectId, deletedAt: null, ...visibleToViewer },
    orderBy: [{ status: "asc" }, { dueDate: "asc" }, { createdAt: "desc" }],
    select: {
      id: true,
      kind: true,
      title: true,
      detail: true,
      ownerName: true,
      dueDate: true,
      status: true,
      milestoneId: true,
      milestone: { select: { name: true } },
      responseNote: true,
      approverName: true,
      signatureUrl: true,
      respondedAt: true,
      respondedBy: { select: { fullName: true, email: true } },
      daysImpact: true,
      costImpact: true,
      refDoc: true,
      revision: true,
      approvedAt: true,
      orderedAt: true,
      etaAt: true,
      arrivedAt: true,
      visibleRoles: true,
      createdAt: true,
      attachments: {
        where: { deletedAt: null },
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          fileUrl: true,
          fileName: true,
          contentType: true,
          sizeBytes: true,
          uploadedById: true,
        },
      },
    },
  });

  return rows.map((r) => ({
    id: r.id,
    kind: r.kind as SiteLogKind,
    title: r.title,
    detail: r.detail,
    ownerName: r.ownerName,
    dueDate: d(r.dueDate),
    status: r.status as SiteLogStatus,
    milestoneId: r.milestoneId,
    milestoneName: r.milestone?.name ?? null,
    responseNote: r.responseNote,
    approverName: r.approverName,
    signatureUrl: r.signatureUrl,
    respondedByName:
      r.respondedBy?.fullName ?? r.respondedBy?.email ?? null,
    respondedAt: r.respondedAt ? r.respondedAt.toISOString() : null,
    daysImpact: r.daysImpact,
    costImpact: withCost && r.costImpact ? r.costImpact.toNumber() : null,
    refDoc: r.refDoc,
    revision: r.revision,
    approvedAt: d(r.approvedAt),
    orderedAt: d(r.orderedAt),
    etaAt: d(r.etaAt),
    arrivedAt: d(r.arrivedAt),
    visibleRoles: r.visibleRoles,
    files: r.attachments.map((f) => ({
      id: f.id,
      url: `/api/site-files/${f.id}`,
      name: f.fileName,
      contentType: f.contentType,
      sizeBytes: f.sizeBytes,
      isImage: (f.contentType ?? "").startsWith("image/"),
      uploadedById: f.uploadedById,
    })),
    createdAt: r.createdAt.toISOString(),
  }));
}

export type SiteLogInput = {
  kind: SiteLogKind;
  title: string;
  detail: string | null;
  ownerName: string | null;
  dueDate: string | null;
  milestoneId: string | null;
  daysImpact: number | null;
  costImpact: number | null;
  refDoc: string | null;
  revision: string | null;
  approvedAt: string | null;
  orderedAt: string | null;
  etaAt: string | null;
  arrivedAt: string | null;
  visibleRoles: string[];
};

/** Returns the new entry's id so the caller can attach files to it. */
export async function addSiteLogEntry(
  projectId: string,
  input: SiteLogInput,
  actorId: string
): Promise<string> {
  const row = await prisma.siteLogEntry.create({
    select: { id: true },
    data: {
      projectId,
      kind: input.kind,
      title: input.title,
      detail: input.detail,
      ownerName: input.ownerName,
      dueDate: input.dueDate ? new Date(input.dueDate) : null,
      milestoneId: input.milestoneId,
      daysImpact: input.daysImpact,
      costImpact: input.costImpact,
      refDoc: input.refDoc,
      revision: input.revision,
      approvedAt: input.approvedAt ? new Date(input.approvedAt) : null,
      orderedAt: input.orderedAt ? new Date(input.orderedAt) : null,
      etaAt: input.etaAt ? new Date(input.etaAt) : null,
      arrivedAt: input.arrivedAt ? new Date(input.arrivedAt) : null,
      visibleRoles: input.visibleRoles,
      createdById: actorId,
    },
  });
  return row.id;
}

export async function setSiteLogVisibility(
  entryId: string,
  roles: string[]
): Promise<string> {
  const r = await prisma.siteLogEntry.update({
    where: { id: entryId },
    data: { visibleRoles: roles },
    select: { projectId: true },
  });
  return r.projectId;
}

/** Stores a drawn signature next to the project's photos; returns its URL. */
export async function uploadSignature(
  projectId: string,
  png: Buffer
): Promise<string> {
  const storagePath = `${projectId}/signatures/${crypto.randomUUID()}.png`;
  const supabase = createSupabaseServiceRoleClient();
  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(storagePath, png, { contentType: "image/png" });
  if (error) throw error;
  return supabase.storage.from(BUCKET).getPublicUrl(storagePath).data.publicUrl;
}

export type SiteLogDecision = {
  note: string | null;
  approverName: string | null;
  /** The date written on the approval, which may not be today. */
  decidedOn: Date | null;
  signatureUrl: string | null;
};

export async function setSiteLogStatus(
  entryId: string,
  status: SiteLogStatus,
  decision: SiteLogDecision,
  actorId: string
): Promise<string> {
  const decided = status === "resolved" || status === "rejected";
  const r = await prisma.siteLogEntry.update({
    where: { id: entryId },
    data: {
      status,
      responseNote: decision.note,
      // Reopening an item drops the old sign-off rather than leaving a name,
      // a date or a signature attached to a decision that no longer stands.
      approverName: decided ? decision.approverName : null,
      signatureUrl: decided ? decision.signatureUrl : null,
      respondedById: decided ? actorId : null,
      respondedAt: decided ? (decision.decidedOn ?? new Date()) : null,
    },
    select: { projectId: true },
  });
  return r.projectId;
}

export async function restoreSiteLogEntry(entryId: string): Promise<string> {
  const r = await prisma.siteLogEntry.update({
    where: { id: entryId },
    data: { deletedAt: null },
    select: { projectId: true },
  });
  return r.projectId;
}

export async function deleteSiteLogEntry(entryId: string): Promise<string> {
  const r = await prisma.siteLogEntry.update({
    where: { id: entryId },
    data: { deletedAt: new Date() },
    select: { projectId: true },
  });
  return r.projectId;
}

// ---- Site log attachments ---------------------------------------------------

/**
 * Files hang off the entry, not the project, so an approval carries the exact
 * drawing it was given against. They share the site-photos bucket under their
 * own prefix rather than needing a second public bucket to administer.
 */
export async function addSiteLogFile(
  projectId: string,
  entryId: string,
  file: { buffer: Buffer; contentType: string; name: string },
  actorId: string
): Promise<void> {
  const dot = file.name.lastIndexOf(".");
  const ext = dot > 0 ? file.name.slice(dot + 1).toLowerCase() : "bin";
  const storagePath = `${projectId}/files/${crypto.randomUUID()}.${ext}`;

  const supabase = createSupabaseServiceRoleClient();
  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(storagePath, file.buffer, { contentType: file.contentType });
  if (error) throw error;

  const { data } = supabase.storage.from(BUCKET).getPublicUrl(storagePath);

  await prisma.siteLogAttachment.create({
    data: {
      entryId,
      fileUrl: data.publicUrl,
      fileName: file.name,
      contentType: file.contentType,
      sizeBytes: file.buffer.length,
      uploadedById: actorId,
    },
  });
}

/** The entry's project, plus who uploaded it, so the caller can authorize. */
export async function siteLogFileOwner(
  fileId: string
): Promise<{ projectId: string; uploadedById: string | null } | null> {
  const f = await prisma.siteLogAttachment.findUnique({
    where: { id: fileId },
    select: { uploadedById: true, entry: { select: { projectId: true } } },
  });
  if (!f) return null;
  return { projectId: f.entry.projectId, uploadedById: f.uploadedById };
}

export type SiteLogFileForRead = {
  projectId: string;
  storagePath: string;
  fileName: string;
  contentType: string;
  visibleRoles: string[];
};

/** Everything the download route needs to authorize and serve one file. */
export async function siteLogFileForRead(
  fileId: string
): Promise<SiteLogFileForRead | null> {
  const f = await prisma.siteLogAttachment.findFirst({
    where: { id: fileId, deletedAt: null },
    select: {
      fileUrl: true,
      fileName: true,
      contentType: true,
      entry: {
        select: { projectId: true, visibleRoles: true, deletedAt: true },
      },
    },
  });
  if (!f || f.entry.deletedAt) return null;

  // The row holds the public URL; the storage key is whatever follows the
  // bucket name in it.
  const marker = `/object/public/${BUCKET}/`;
  const at = f.fileUrl.indexOf(marker);
  if (at === -1) return null;

  return {
    projectId: f.entry.projectId,
    storagePath: decodeURIComponent(f.fileUrl.slice(at + marker.length)),
    fileName: f.fileName,
    contentType: f.contentType ?? "application/octet-stream",
    visibleRoles: f.entry.visibleRoles,
  };
}

/** Reads the bytes back out of storage for the download route. */
export async function readSiteLogFile(
  storagePath: string
): Promise<ArrayBuffer | null> {
  const supabase = createSupabaseServiceRoleClient();
  const { data, error } = await supabase.storage
    .from(BUCKET)
    .download(storagePath);
  if (error || !data) return null;
  return data.arrayBuffer();
}

/** True when this viewer is allowed to see an entry with these roles. */
export function roleMaySee(role: Role, visibleRoles: string[]): boolean {
  if (ALWAYS_SEES.includes(role)) return true;
  return visibleRoles.length === 0 || visibleRoles.includes(role);
}

export async function deleteSiteLogFile(fileId: string): Promise<void> {
  await prisma.siteLogAttachment.update({
    where: { id: fileId },
    data: { deletedAt: new Date() },
  });
}

export async function restoreSiteLogFile(fileId: string): Promise<void> {
  await prisma.siteLogAttachment.update({
    where: { id: fileId },
    data: { deletedAt: null },
  });
}

/** Confirms an entry belongs to the project the caller was authorized for. */
export async function siteLogEntryProject(
  entryId: string
): Promise<string | null> {
  const r = await prisma.siteLogEntry.findUnique({
    where: { id: entryId },
    select: { projectId: true },
  });
  return r?.projectId ?? null;
}
