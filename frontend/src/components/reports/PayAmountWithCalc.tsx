import { formatMoney, cn } from '@/lib/utils';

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
