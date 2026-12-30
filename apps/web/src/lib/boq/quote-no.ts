/** Today in Bangkok, whatever the server's clock is set to. YYYY-MM-DD. */
export function bangkokToday(now = new Date()): string {
  return new Date(now.getTime() + 7 * 3_600_000).toISOString().slice(0, 10);
}

/** The DDMMYYYY a date's quotations run under. */
export function quoteDateKey(date: Date): string {
  const dd = String(date.getUTCDate()).padStart(2, "0");
  const mm = String(date.getUTCMonth() + 1).padStart(2, "0");
  return `${dd}${mm}${date.getUTCFullYear()}`;
}

/** The day a DDMMYYYY-NN number was issued for; null for any other form. */
function dateInQuoteNo(docNo: string): Date | null {
  const m = /^(\d{2})(\d{2})(20\d{2})-\d+$/.exec(docNo.trim());
  if (!m) return null;
  const date = new Date(`${m[3]}-${m[2]}-${m[1]}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return null;
  // 31022026 parses, as 3 March.
  return quoteDateKey(date) === m[1]! + m[2]! + m[3]! ? date : null;
}

/**
 * The date an approved quotation keeps: the one typed, else the one its number
 * was issued for, else today.
 */
export function quoteDate(
  boq: { docNo: string | null; docDate: Date | null },
  now = new Date()
): Date {
  return (
    boq.docDate ??
    dateInQuoteNo(boq.docNo ?? "") ??
    new Date(`${bangkokToday(now)}T00:00:00Z`)
  );
}
