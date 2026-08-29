/** Sifat balli = 100 − qayta yuvish foizi (0–100). */
export function qualityScoreFromRewashRate(
  rewashRate: string | number | null | undefined,
): number {
  const r = Number(rewashRate ?? 0);
  if (!Number.isFinite(r)) return 100;
  return Math.max(0, Math.min(100, Number((100 - r).toFixed(1))));
}

export function formatQualityScore(
  rewashRate: string | number | null | undefined,
): string {
  return `${qualityScoreFromRewashRate(rewashRate)}%`;
}

export function formatRewashRateOneDecimal(
  rewashRate: string | number | null | undefined,
): string {
  const r = Number(rewashRate ?? 0);
  if (!Number.isFinite(r)) return '0%';
  return `${Number(r.toFixed(1))}%`;
}
