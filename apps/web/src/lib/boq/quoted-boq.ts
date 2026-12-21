/**
 * The BOQ a project's value is read from: the newest approved version, or the
 * newest one of any kind while none is approved. A revision still being
 * drafted does not move a figure the client has already agreed to.
 */
export function pickQuotedBoq<T extends { version: number; status: string }>(
  boqs: T[]
): T | null {
  const live = boqs
    .filter((b) => b.status !== "archived")
    .sort((a, b) => b.version - a.version);
  return live.find((b) => b.status === "approved") ?? live[0] ?? null;
}
