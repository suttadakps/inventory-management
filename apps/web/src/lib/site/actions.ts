"use server";

import { revalidatePath } from "next/cache";

import { requireUser, type CurrentUser } from "@/lib/auth/session";
import { canSeeMoney, isRole } from "@/lib/auth/roles";
import { canAnswerApproval, canSetVisibility, canUpdateSite } from "./permissions";
import * as repo from "./repository";

export type SiteResult = { ok: true } | { ok: false; error: string };

/**
 * Vercel caps a serverless request body near 4.5MB and next.config sets the
 * server-action limit to 5MB, so anything larger is rejected before this code
 * runs. The browser downscales before sending; this is the backstop.
 */
const MAX_PHOTO_BYTES = 4 * 1024 * 1024;
const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];

type Authorized =
  | { ok: true; user: CurrentUser }
  | { ok: false; error: string };

/** Everything here is gated on both the role and the project assignment. */
async function authorize(projectId: string): Promise<Authorized> {
  const user = await requireUser();
  if (!canUpdateSite(user.role))
    return { ok: false, error: "ไม่มีสิทธิ์แก้ไข" };
  if (!(await repo.canAccessProject(user, projectId)))
    return { ok: false, error: "ไม่พบโปรเจคนี้" };
  return { ok: true, user };
}

export async function addMilestoneAction(
  projectId: string,
  name: string,
  plannedEnd: string
): Promise<SiteResult> {
  const auth = await authorize(projectId);
  if (!auth.ok) return auth;

  const trimmed = name.trim();
  if (!trimmed) return { ok: false, error: "กรุณากรอกชื่อขั้นตอน" };

  await repo.addMilestone(projectId, trimmed, plannedEnd || null, auth.user.id);
  revalidatePath(`/site/${projectId}`);
  return { ok: true };
}

export async function setMilestoneStatusAction(
  projectId: string,
  milestoneId: string,
  status: "todo" | "in_progress" | "done"
): Promise<SiteResult> {
  const auth = await authorize(projectId);
  if (!auth.ok) return auth;

  await repo.setMilestoneStatus(milestoneId, status, auth.user.id);
  revalidatePath(`/site/${projectId}`);
  return { ok: true };
}

export async function deleteMilestoneAction(
  projectId: string,
  milestoneId: string
): Promise<SiteResult> {
  const auth = await authorize(projectId);
  if (!auth.ok) return auth;

  await repo.deleteMilestone(milestoneId);
  revalidatePath(`/site/${projectId}`);
  return { ok: true };
}

/** Undo for the step the × just removed. */
export async function restoreMilestoneAction(
  projectId: string,
  milestoneId: string
): Promise<SiteResult> {
  const auth = await authorize(projectId);
  if (!auth.ok) return auth;

  await repo.restoreMilestone(milestoneId);
  revalidatePath(`/site/${projectId}`);
  return { ok: true };
}

/** Takes the file as FormData so the bytes never pass through a JSON payload. */
export async function uploadSitePhotoAction(
  formData: FormData
): Promise<SiteResult> {
  const projectId = String(formData.get("projectId") ?? "");
  const auth = await authorize(projectId);
  if (!auth.ok) return auth;

  const file = formData.get("photo");
  if (!(file instanceof File) || file.size === 0)
    return { ok: false, error: "กรุณาเลือกรูปภาพ" };
  if (!ALLOWED_TYPES.includes(file.type))
    return { ok: false, error: "รองรับเฉพาะไฟล์ JPG, PNG หรือ WebP" };
  if (file.size > MAX_PHOTO_BYTES)
    return { ok: false, error: "ไฟล์ใหญ่เกินไป ลองถ่ายใหม่หรือย่อรูปก่อน" };

  const caption = String(formData.get("caption") ?? "").trim() || null;
  const takenRaw = String(formData.get("takenAt") ?? "");
  const taken = takenRaw ? new Date(`${takenRaw}T00:00:00`) : new Date();
  const takenAt = Number.isNaN(taken.getTime()) ? new Date() : taken;
  const buffer = Buffer.from(await file.arrayBuffer());

  try {
    await repo.uploadSitePhoto(
      projectId,
      { buffer, contentType: file.type },
      caption,
      takenAt,
      auth.user.id
    );
  } catch {
    return { ok: false, error: "อัพโหลดรูปไม่สำเร็จ ลองใหม่อีกครั้ง" };
  }

  revalidatePath(`/site/${projectId}`);
  return { ok: true };
}

export async function deleteSitePhotoAction(
  projectId: string,
  photoId: string
): Promise<SiteResult> {
  const auth = await authorize(projectId);
  if (!auth.ok) return auth;

  await repo.deleteSitePhoto(photoId);
  revalidatePath(`/site/${projectId}`);
  return { ok: true };
}

export async function restoreSitePhotoAction(
  projectId: string,
  photoId: string
): Promise<SiteResult> {
  const auth = await authorize(projectId);
  if (!auth.ok) return auth;

  await repo.restoreSitePhoto(photoId);
  revalidatePath(`/site/${projectId}`);
  return { ok: true };
}

// ---- Milestone detail -------------------------------------------------------

/** Resolves the milestone's project first, then runs the usual check on it. */
async function authorizeMilestone(milestoneId: string) {
  const projectId = await repo.milestoneProject(milestoneId);
  if (!projectId)
    return { ok: false as const, error: "ไม่พบขั้นตอนนี้", projectId: "" };
  const auth = await authorize(projectId);
  if (!auth.ok) return { ...auth, projectId };
  return { ...auth, projectId };
}

export async function setMilestoneProgressAction(
  milestoneId: string,
  input: {
    quantityDone: string;
    quantityTotal: string;
    quantityUnit: string;
    location: string;
    forecastEnd: string;
  }
): Promise<SiteResult> {
  const auth = await authorizeMilestone(milestoneId);
  if (!auth.ok) return { ok: false, error: auth.error };

  const num = (v: string) => {
    const n = parseFloat(v);
    return Number.isFinite(n) ? n : null;
  };

  await repo.setMilestoneProgress(
    milestoneId,
    {
      quantityDone: num(input.quantityDone),
      quantityTotal: num(input.quantityTotal),
      quantityUnit: input.quantityUnit.trim() || null,
      location: input.location.trim() || null,
      forecastEnd: input.forecastEnd || null,
    },
    auth.user.id
  );
  revalidatePath(`/site/${auth.projectId}`);
  return { ok: true };
}

export async function setMilestoneInspectionAction(
  milestoneId: string,
  inspection: "not_required" | "pending" | "passed" | "failed"
): Promise<SiteResult> {
  const auth = await authorizeMilestone(milestoneId);
  if (!auth.ok) return { ok: false, error: auth.error };

  await repo.setMilestoneInspection(milestoneId, inspection, auth.user.id);
  revalidatePath(`/site/${auth.projectId}`);
  return { ok: true };
}

// ---- Daily work notes -------------------------------------------------------

/**
 * Creates the note first and returns its id, so the client can then push its
 * photos up one request at a time: a set of them together would blow the
 * serverless body limit, and a failure on the fourth should not cost the
 * three already stored or the note itself.
 */
export async function addDailyLogAction(
  projectId: string,
  target: repo.DailyLogTarget,
  workDate: string,
  note: string
): Promise<{ ok: true; logId: string } | { ok: false; error: string }> {
  const auth = await authorize(projectId);
  if (!auth.ok) return auth;

  if (!target.milestoneId && !target.entryId)
    return { ok: false, error: "ไม่รู้ว่าจะบันทึกไว้ที่ไหน" };

  const day = workDate || new Date().toISOString().slice(0, 10);
  if (Number.isNaN(new Date(`${day}T00:00:00`).getTime()))
    return { ok: false, error: "วันที่ไม่ถูกต้อง" };

  const logId = await repo.addDailyLog(
    projectId,
    target,
    day,
    note.trim() || null,
    auth.user.id
  );
  revalidatePath(`/site/${projectId}`);
  return { ok: true, logId };
}

export async function updateDailyLogAction(
  logId: string,
  workDate: string,
  note: string
): Promise<SiteResult> {
  const projectId = await repo.dailyLogProject(logId);
  if (!projectId) return { ok: false, error: "ไม่พบบันทึกนี้" };
  const auth = await authorize(projectId);
  if (!auth.ok) return auth;

  const day = workDate || new Date().toISOString().slice(0, 10);
  if (Number.isNaN(new Date(`${day}T00:00:00`).getTime()))
    return { ok: false, error: "วันที่ไม่ถูกต้อง" };

  await repo.updateDailyLog(logId, day, note.trim() || null);
  revalidatePath(`/site/${projectId}`);
  return { ok: true };
}

export async function uploadDailyLogPhotoAction(
  formData: FormData
): Promise<SiteResult> {
  const logId = String(formData.get("logId") ?? "");
  const target = await repo.dailyLogTarget(logId);
  if (!target) return { ok: false, error: "ไม่พบบันทึกนี้" };

  const auth = await authorize(target.projectId);
  if (!auth.ok) return auth;

  const file = formData.get("photo");
  if (!(file instanceof File) || file.size === 0)
    return { ok: false, error: "กรุณาเลือกรูปภาพ" };
  if (!ALLOWED_TYPES.includes(file.type))
    return { ok: false, error: "รองรับเฉพาะไฟล์ JPG, PNG หรือ WebP" };
  if (file.size > MAX_PHOTO_BYTES)
    return { ok: false, error: "ไฟล์ใหญ่เกินไป ลองถ่ายใหม่หรือย่อรูปก่อน" };

  const buffer = Buffer.from(await file.arrayBuffer());
  try {
    await repo.addDailyLogPhoto(
      target.projectId,
      logId,
      target.milestoneId,
      target.workDate,
      { buffer, contentType: file.type },
      auth.user.id
    );
  } catch {
    return { ok: false, error: "อัพโหลดรูปไม่สำเร็จ ลองใหม่อีกครั้ง" };
  }

  revalidatePath(`/site/${target.projectId}`);
  return { ok: true };
}

export async function deleteDailyLogAction(
  logId: string
): Promise<SiteResult> {
  const projectId = await repo.dailyLogProject(logId);
  if (!projectId) return { ok: false, error: "ไม่พบบันทึกนี้" };
  const auth = await authorize(projectId);
  if (!auth.ok) return auth;

  await repo.deleteDailyLog(logId);
  revalidatePath(`/site/${projectId}`);
  return { ok: true };
}

export async function restoreDailyLogAction(
  logId: string
): Promise<SiteResult> {
  const projectId = await repo.dailyLogProject(logId);
  if (!projectId) return { ok: false, error: "ไม่พบบันทึกนี้" };
  const auth = await authorize(projectId);
  if (!auth.ok) return auth;

  await repo.restoreDailyLog(logId);
  revalidatePath(`/site/${projectId}`);
  return { ok: true };
}

// ---- Site log ---------------------------------------------------------------

export type SiteLogFormInput = {
  kind: repo.SiteLogKind;
  title: string;
  detail: string;
  ownerName: string;
  dueDate: string;
  milestoneId: string;
  daysImpact: string;
  costImpact: string;
  refDoc: string;
  revision: string;
  approvedAt: string;
  orderedAt: string;
  etaAt: string;
  arrivedAt: string;
  visibleRoles: string[];
};

/**
 * Owner and admin always see an entry, so storing them changes nothing and
 * only invites a list that looks editable but is not. An empty list means
 * everyone, which is also what every row predating the setting holds.
 */
function cleanRoles(roles: string[]): string[] {
  const picked = roles.filter(
    (r) => isRole(r) && r !== "owner" && r !== "admin"
  );
  // Everything ticked is the same as no restriction; keep it as the simpler
  // of the two so the list does not have to be migrated when a role is added.
  return picked.length === 4 ? [] : picked;
}

/** Returns the new entry's id so the form can push its files up next. */
export async function addSiteLogAction(
  projectId: string,
  input: SiteLogFormInput
): Promise<{ ok: true; entryId: string } | { ok: false; error: string }> {
  const auth = await authorize(projectId);
  if (!auth.ok) return auth;

  const title = input.title.trim();
  if (!title) return { ok: false, error: "กรุณากรอกหัวข้อ" };

  const int = (v: string) => {
    const n = parseInt(v, 10);
    return Number.isFinite(n) ? n : null;
  };
  const dec = (v: string) => {
    const n = parseFloat(v);
    return Number.isFinite(n) ? n : null;
  };

  const entryId = await repo.addSiteLogEntry(
    projectId,
    {
      kind: input.kind,
      title,
      detail: input.detail.trim() || null,
      ownerName: input.ownerName.trim() || null,
      dueDate: input.dueDate || null,
      milestoneId: input.milestoneId || null,
      daysImpact: int(input.daysImpact),
      // A portal role cannot set a price even by posting one.
      costImpact: canSeeMoney(auth.user.role) ? dec(input.costImpact) : null,
      refDoc: input.refDoc.trim() || null,
      revision: input.revision.trim() || null,
      approvedAt: input.approvedAt || null,
      orderedAt: input.orderedAt || null,
      etaAt: input.etaAt || null,
      arrivedAt: input.arrivedAt || null,
      // Anyone else filing a document leaves it open to the project; only
      // the owner narrows it, and only from the entry itself.
      visibleRoles: canSetVisibility(auth.user.role)
        ? cleanRoles(input.visibleRoles)
        : [],
    },
    auth.user.id
  );
  revalidatePath(`/site/${projectId}`);
  return { ok: true, entryId };
}

/** Only the owner decides who may read a document. */
export async function setSiteLogVisibilityAction(
  entryId: string,
  roles: string[]
): Promise<SiteResult> {
  const projectId = await repo.siteLogEntryProject(entryId);
  if (!projectId) return { ok: false, error: "ไม่พบรายการนี้" };
  const auth = await authorize(projectId);
  if (!auth.ok) return auth;
  if (!canSetVisibility(auth.user.role))
    return { ok: false, error: "ไม่มีสิทธิ์ตั้งผู้มีสิทธิ์มองเห็น" };

  await repo.setSiteLogVisibility(entryId, cleanRoles(roles));
  revalidatePath(`/site/${projectId}`);
  return { ok: true };
}

/**
 * The short form used from inside a milestone: raising something for approval
 * there is a two-field job, and the full site-log form would be in the way of
 * someone doing it one-handed on site.
 */
export async function addMilestoneApprovalAction(
  projectId: string,
  milestoneId: string,
  title: string,
  ownerName: string,
  dueDate: string
): Promise<SiteResult> {
  const auth = await authorize(projectId);
  if (!auth.ok) return auth;

  const trimmed = title.trim();
  if (!trimmed) return { ok: false, error: "กรุณากรอกหัวข้อที่ขออนุมัติ" };

  await repo.addSiteLogEntry(
    projectId,
    {
      kind: "approval",
      title: trimmed,
      detail: null,
      ownerName: ownerName.trim() || null,
      dueDate: dueDate || null,
      milestoneId,
      daysImpact: null,
      costImpact: null,
      refDoc: null,
      revision: null,
      approvedAt: null,
      orderedAt: null,
      etaAt: null,
      arrivedAt: null,
      visibleRoles: [],
    },
    auth.user.id
  );
  revalidatePath(`/site/${projectId}`);
  return { ok: true };
}

/**
 * Status changes split two ways: anyone who may edit the site can move any
 * entry, and a client may additionally answer an item that is waiting on
 * them — which is the only write a client role has anywhere in the app.
 */
export type SiteLogAnswer = {
  note: string;
  approverName: string;
  /** yyyy-mm-dd as written on the approval; today when left blank. */
  decidedOn: string;
  /** A `data:image/png;base64,…` signature from the pad, or "". */
  signature: string;
};

const EMPTY_ANSWER: SiteLogAnswer = {
  note: "",
  approverName: "",
  decidedOn: "",
  signature: "",
};

/** A trimmed signature PNG is a few KB; this only stops an abusive payload. */
const MAX_SIGNATURE_BYTES = 512 * 1024;

export async function setSiteLogStatusAction(
  entryId: string,
  status: repo.SiteLogStatus,
  answer: SiteLogAnswer = EMPTY_ANSWER
): Promise<SiteResult> {
  const user = await requireUser();
  const projectId = await repo.siteLogEntryProject(entryId);
  if (!projectId) return { ok: false, error: "ไม่พบรายการนี้" };
  if (!(await repo.canAccessProject(user, projectId)))
    return { ok: false, error: "ไม่พบโปรเจคนี้" };

  if (!canUpdateSite(user.role) && !canAnswerApproval(user.role))
    return { ok: false, error: "ไม่มีสิทธิ์แก้ไข" };

  // Left blank, the sign-off is credited to whoever pressed the button; the
  // account that did it is stored alongside either way.
  const named =
    answer.approverName.trim() || user.fullName?.trim() || user.email;

  const day = answer.decidedOn ? new Date(`${answer.decidedOn}T00:00:00`) : null;
  const decidedOn = day && !Number.isNaN(day.getTime()) ? day : null;

  let signatureUrl: string | null = null;
  if (answer.signature.startsWith("data:image/png;base64,")) {
    const png = Buffer.from(answer.signature.split(",", 2)[1] ?? "", "base64");
    if (png.length === 0) return { ok: false, error: "ลายเซ็นไม่ถูกต้อง" };
    if (png.length > MAX_SIGNATURE_BYTES)
      return { ok: false, error: "ลายเซ็นใหญ่เกินไป" };
    try {
      signatureUrl = await repo.uploadSignature(projectId, png);
    } catch {
      return { ok: false, error: "บันทึกลายเซ็นไม่สำเร็จ ลองใหม่อีกครั้ง" };
    }
  }

  await repo.setSiteLogStatus(
    entryId,
    status,
    {
      note: answer.note.trim() || null,
      approverName: named,
      decidedOn,
      signatureUrl,
    },
    user.id
  );
  revalidatePath(`/site/${projectId}`);
  return { ok: true };
}

// ---- Site log attachments ---------------------------------------------------

/** The same ~4.5MB serverless body ceiling the photo upload runs into. */
const MAX_FILE_BYTES = 4 * 1024 * 1024;

const FILE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
];

/**
 * Attaching is gated like answering rather than like editing: the drawing a
 * client is approving against is often the client's own file.
 */
export async function uploadSiteLogFileAction(
  formData: FormData
): Promise<SiteResult> {
  const entryId = String(formData.get("entryId") ?? "");
  const user = await requireUser();
  const projectId = await repo.siteLogEntryProject(entryId);
  if (!projectId) return { ok: false, error: "ไม่พบรายการนี้" };
  if (!(await repo.canAccessProject(user, projectId)))
    return { ok: false, error: "ไม่พบโปรเจคนี้" };
  if (!canUpdateSite(user.role) && !canAnswerApproval(user.role))
    return { ok: false, error: "ไม่มีสิทธิ์แนบไฟล์" };

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0)
    return { ok: false, error: "กรุณาเลือกไฟล์" };
  if (!FILE_TYPES.includes(file.type))
    return { ok: false, error: "รองรับไฟล์รูป, PDF, Word และ Excel" };
  if (file.size > MAX_FILE_BYTES)
    return { ok: false, error: "ไฟล์ใหญ่เกิน 4MB" };

  const buffer = Buffer.from(await file.arrayBuffer());
  try {
    await repo.addSiteLogFile(
      projectId,
      entryId,
      { buffer, contentType: file.type, name: file.name },
      user.id
    );
  } catch (e) {
    // Say what storage actually objected to. A silent "try again" sent
    // someone round the same failing upload three times.
    const why = e instanceof Error ? e.message : "";
    return {
      ok: false,
      error: why
        ? `แนบไฟล์ "${file.name}" ไม่สำเร็จ: ${why}`
        : `แนบไฟล์ "${file.name}" ไม่สำเร็จ ลองใหม่อีกครั้ง`,
    };
  }

  revalidatePath(`/site/${projectId}`);
  return { ok: true };
}

export async function deleteSiteLogFileAction(
  fileId: string
): Promise<SiteResult> {
  const user = await requireUser();
  const owner = await repo.siteLogFileOwner(fileId);
  if (!owner) return { ok: false, error: "ไม่พบไฟล์นี้" };
  if (!(await repo.canAccessProject(user, owner.projectId)))
    return { ok: false, error: "ไม่พบโปรเจคนี้" };
  // Site editors tidy up anything; everyone else only their own upload.
  if (!canUpdateSite(user.role) && owner.uploadedById !== user.id)
    return { ok: false, error: "ลบได้เฉพาะไฟล์ที่ตัวเองแนบ" };

  await repo.deleteSiteLogFile(fileId);
  revalidatePath(`/site/${owner.projectId}`);
  return { ok: true };
}

export async function restoreSiteLogFileAction(
  fileId: string
): Promise<SiteResult> {
  const user = await requireUser();
  const owner = await repo.siteLogFileOwner(fileId);
  if (!owner) return { ok: false, error: "ไม่พบไฟล์นี้" };
  if (!(await repo.canAccessProject(user, owner.projectId)))
    return { ok: false, error: "ไม่พบโปรเจคนี้" };
  if (!canUpdateSite(user.role) && owner.uploadedById !== user.id)
    return { ok: false, error: "ไม่มีสิทธิ์แก้ไข" };

  await repo.restoreSiteLogFile(fileId);
  revalidatePath(`/site/${owner.projectId}`);
  return { ok: true };
}

export async function deleteSiteLogAction(
  entryId: string
): Promise<SiteResult> {
  const projectId = await repo.siteLogEntryProject(entryId);
  if (!projectId) return { ok: false, error: "ไม่พบรายการนี้" };
  const auth = await authorize(projectId);
  if (!auth.ok) return auth;

  await repo.deleteSiteLogEntry(entryId);
  revalidatePath(`/site/${projectId}`);
  return { ok: true };
}

export async function restoreSiteLogAction(
  entryId: string
): Promise<SiteResult> {
  const projectId = await repo.siteLogEntryProject(entryId);
  if (!projectId) return { ok: false, error: "ไม่พบรายการนี้" };
  const auth = await authorize(projectId);
  if (!auth.ok) return auth;

  await repo.restoreSiteLogEntry(entryId);
  revalidatePath(`/site/${projectId}`);
  return { ok: true };
}
