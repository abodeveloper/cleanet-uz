import { formatMoney, formatNumber, cn } from '@/lib/utils';

/** Birlik narxi: 59 × 1 600 — faqat BITTA ish qatori uchun (jami yig‘indi emas). */
export function formatUnitCalc(
  measure: string | number | null | undefined,
  unitRate: string | number | null | undefined,
  unitLabel?: string,
): string | null {
  const m = Number(measure);
  const r = Number(unitRate);
  if (!(m > 0) || !(r > 0)) return null;
  const qty = `${formatNumber(m)}${unitLabel ? ` ${unitLabel}` : ''}`;
  return `${qty} × ${formatNumber(r)}`;
}

/** Foiz / mukofot: 200 000 × 5% + 5 000 */
export function formatPercentCalc(
  baseAmount: string | number | null | undefined,
  percent: number | null | undefined,
  perOrder?: string | number | null,
): string | null {
  const base = Number(baseAmount) || 0;
  const pct = Number(percent) || 0;
  const flat = Number(perOrder) || 0;
  if (pct <= 0 && flat <= 0) return null;

  const parts: string[] = [];
  if (pct > 0 && base > 0) {
    parts.push(`${formatNumber(base)} × ${formatNumber(pct)}%`);
  } else if (pct > 0) {
    parts.push(`${formatNumber(pct)}%`);
  }
  if (flat > 0) {
    parts.push(formatNumber(flat));
  }
  return parts.length ? parts.join(' + ') : null;
}

/** Ish haqi katakchasi: summa + ostida ko‘paytma. */
export function PayAmountWithCalc({
  earned,
  calc,
  className,
}: {
  earned: string | number;
  calc: string | null;
  className?: string;
}) {
  return (
    <div className={cn('text-right', className)}>
      <div className="font-semibold tabular-nums">{formatMoney(earned)}</div>
      {calc ? (
        <div className="mt-0.5 text-[11px] font-normal tabular-nums leading-snug text-muted-foreground">
          {calc}
        </div>
      ) : null}
    </div>
  );
}
