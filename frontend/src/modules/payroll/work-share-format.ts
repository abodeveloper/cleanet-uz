/** Ish ulushi KPI — buyum soni emas, 1 xona aniqlik (4.00 → 4, 3.45 → 3.5). */
export function formatWorkShareCount(
  value: string | number | null | undefined,
  locale?: string,
): string {
  const n = Number(value ?? 0);
  if (!Number.isFinite(n)) return '0';
  const rounded = Number(n.toFixed(1));
  return rounded.toLocaleString(locale, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 1,
  });
}
