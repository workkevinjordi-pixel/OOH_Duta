/** Normalisasi nomor WA Indonesia ke format 628xx. Kembalikan null kalau tidak valid. */
export function normalizeWaNumber(input: string): string | null {
  const digits = input.replace(/[\s\-().]/g, "");
  let n: string;
  if (/^\+628\d+$/.test(digits)) n = digits.slice(1);
  else if (/^628\d+$/.test(digits)) n = digits;
  else if (/^08\d+$/.test(digits)) n = "62" + digits.slice(1);
  else return null;
  // 628 + 8 sampai 11 digit
  return /^628\d{8,11}$/.test(n) ? n : null;
}
