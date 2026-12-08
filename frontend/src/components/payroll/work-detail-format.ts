import { formatPercentCalc, formatUnitCalc } from '@/components/reports/pay-calc';
import { formatMeasureValue, formatMoney, formatSqMeterLabel } from '@/lib/utils';
import type { WorkDetail } from '@/modules/payroll';

type TFn = (key: string, params?: Record<string, string | number>) => string;

/** O'lcham matni — «3 m × 4 m = 12 m²», «2 dona», «8 kg». Oyna ham shuni ishlatadi. */
export function workDetailDims(d: WorkDetail, t: TFn): string {
  if (d.unit === 'piece') return t('tasks.fields.pieceCount', { count: d.quantity ?? d.measure });
  if (d.unit === 'kg') {
    const kg = formatMeasureValue(d.area ?? d.measure);
    return kg ? `${kg} ${t('services.units.kg')}` : '';
  }
  return (
    formatSqMeterLabel({
      width: d.width ?? null,
      length: d.length ?? null,
      area: d.area ?? d.measure,
    }) || ''
  );
}

/**
 * Formula: «6 m² × 2 500», «280 000 × 5%», «270 000 × 1% + 5 000».
 * Rag'bat bu yerda YO'Q: u buyurtma ishi emas, kunlik jamoa natijasi —
 * hisob tarixida o'z kunida alohida «Rag'bat» qatori.
 */
export function workDetailCalc(d: WorkDetail, unitLabel: string): string | null {
  if (d.works) return `${d.works.names.join(', ')}: ${formatMoney(d.works.amount)}`;
  return !d.service || (d.percent != null && d.percent > 0)
    ? formatPercentCalc(d.base, d.percent, d.perOrder)
    : formatUnitCalc(d.measure * d.share, d.unitRate, unitLabel);
}
