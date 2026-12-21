const ONES = [
  "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine",
  "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen",
  "Seventeen", "Eighteen", "Nineteen",
];
const TENS = [
  "", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty",
  "Ninety",
];
const SCALES = ["", " Thousand", " Million", " Billion", " Trillion"];

/** 1–999 in words; "" for 0. */
function hundreds(n: number): string {
  const rest = n % 100;
  const tail =
    rest < 20
      ? ONES[rest]!
      : TENS[Math.floor(rest / 10)]! + (rest % 10 ? `-${ONES[rest % 10]}` : "");
  const head = n >= 100 ? `${ONES[Math.floor(n / 100)]} Hundred` : "";
  return [head, tail].filter(Boolean).join(" ");
}

function integerToEnglish(n: number): string {
  if (n === 0) return "Zero";
  const parts: string[] = [];
  for (let rest = n, i = 0; rest > 0; rest = Math.floor(rest / 1000), i++) {
    const group = rest % 1000;
    if (group > 0) parts.unshift(hundreds(group) + (SCALES[i] ?? ""));
  }
  return parts.join(" ");
}

/** A THB amount in English words, e.g. 300 -> "Three Hundred Baht Only". */
export function bahtTextEn(amount: number): string {
  const total = Math.round(Math.abs(amount) * 100);
  const baht = Math.floor(total / 100);
  const satang = total % 100;
  if (satang === 0) return `${integerToEnglish(baht)} Baht Only`;
  const satangPart = `${integerToEnglish(satang)} Satang`;
  return baht > 0
    ? `${integerToEnglish(baht)} Baht and ${satangPart}`
    : satangPart;
}
