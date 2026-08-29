export type MeasureBreakdown = {
  measureSqm?: string | number | null;
  measureKg?: string | number | null;
  measurePiece?: string | number | null;
};

export type MeasureUnitLabels = {
  sqMeter: string;
  piece: string;
  kg: string;
};

/** Dashboard karta: m², dona va kg alohida, bitta raqamga qo'shilmaydi. */
export function formatWorkerMeasureBreakdown(
  data: MeasureBreakdown | null | undefined,
  units: MeasureUnitLabels,
  locale?: string,
): string {
  if (!data) return '0';

  const fmt = (n: number) =>
    n.toLocaleString(locale, { maximumFractionDigits: 2 });

  const parts: string[] = [];
  const sqm = Number(data.measureSqm ?? 0);
  const piece = Number(data.measurePiece ?? 0);
  const kg = Number(data.measureKg ?? 0);

  if (sqm > 0) parts.push(`${fmt(sqm)} ${units.sqMeter}`);
  if (piece > 0) parts.push(`${fmt(piece)} ${units.piece}`);
  if (kg > 0) parts.push(`${fmt(kg)} ${units.kg}`);

  return parts.length > 0 ? parts.join(' · ') : '0';
}
