import type { ReactNode } from 'react';
import { Hash, Ruler, Scale, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * Buyum jadvali ostidagi summa bloki — buyurtma tafsilotida ham, vazifa
 * kartalarida ham BIR XIL ko'rinadi.
 *
 * Nega ajratilgan: ikki joyda ikki xil chizilgan edi (tafsilotda
 * ikonkali qatorlar, kartada yalang'och matn) va bir xil ma'lumot —
 * «yakuniy summa», «qoldiq» — ikki xil o'qilardi. Xodim kartadan
 * tafsilotga o'tganda raqamni qaytadan izlashga majbur bo'lardi.
 */
export function PricingSummaryList({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'divide-y divide-foreground/10 rounded-xl bg-muted/25 px-4 py-1 text-sm',
        className,
      )}
    >
      {children}
    </div>
  );
}

export function PricingSummaryLine({
  icon: Icon,
  label,
  value,
  valueClassName,
  labelClassName,
  strong,
  hint,
}: {
  icon: LucideIcon;
  label: string;
  value: ReactNode;
  valueClassName?: string;
  labelClassName?: string;
  /** Yakuniy summa — ko'z birinchi shu qatorga tushsin. */
  strong?: boolean;
  /** Shu raqamning izohi — o'z qatorida, chiziqsiz: alohida qator yangi summadek o'qilardi. */
  hint?: ReactNode;
}) {
  return (
    <div className="py-1.5">
      <div className="flex items-center justify-between gap-4">
        <span
          className={cn(
            'inline-flex min-w-0 items-center gap-2',
            strong ? 'font-bold' : 'text-muted-foreground',
            labelClassName,
          )}
        >
          <Icon className="size-3.5 shrink-0" aria-hidden />
          <span className="truncate">{label}</span>
        </span>
        <span
          className={cn(
            'shrink-0 tabular-nums',
            strong ? 'text-base font-bold' : 'font-medium',
            valueClassName,
          )}
        >
          {value}
        </span>
      </div>
      {hint ? <p className="pl-[1.375rem] text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

/** O‘lcham ikonkasi — birlik turi bo‘yicha (m², kg, dona). */
export function MeasureGlyph({ unitType }: { unitType?: string | null }) {
  const Icon = unitType === 'kg' ? Scale : unitType === 'piece' ? Hash : Ruler;
  return (
    <Icon className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
  );
}
