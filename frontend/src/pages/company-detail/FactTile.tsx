import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

/** Rangli ikonka foni — turni ajratadi (pul, sana, tarif …), holatni emas. */
const TILE_TONE = {
  sky: 'bg-sky-500/10 text-sky-600 dark:text-sky-300',
  emerald: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-300',
  violet: 'bg-violet-500/10 text-violet-600 dark:text-violet-300',
  amber: 'bg-amber-500/10 text-amber-600 dark:text-amber-300',
  rose: 'bg-rose-500/10 text-rose-600 dark:text-rose-300',
  slate: 'bg-muted text-foreground/70',
} as const;
export type TileTone = keyof typeof TILE_TONE;

/**
 * Bo'lim ichidagi ko'rsatkich kartochkasi: rangli ikonka, kichik nom, qiymat.
 * «Umumiy» (faollik) va «Obuna va to'lovlar» (shartlar) bir xil ko'rinsin.
 * `empty` — qiymat kiritilmagan: oddiy kulrang matn.
 */
export function FactTile({
  icon: Icon,
  tone,
  label,
  value,
  empty,
  className,
}: {
  icon: LucideIcon;
  tone: TileTone;
  label: React.ReactNode;
  value: React.ReactNode;
  empty?: boolean;
  className?: string;
}) {
  return (
    <div className={cn('flex min-w-0 items-center gap-3 rounded-xl bg-muted/40 p-3', className)}>
      <span className={cn('flex size-10 shrink-0 items-center justify-center rounded-xl', TILE_TONE[tone])}>
        <Icon className="size-[1.125rem]" aria-hidden />
      </span>
      <div className="min-w-0">
        <dt className="text-xs text-muted-foreground">{label}</dt>
        <dd
          className={cn(
            'mt-0.5 truncate text-base font-semibold tabular-nums',
            empty && 'text-sm font-normal text-muted-foreground',
          )}
        >
          {value}
        </dd>
      </div>
    </div>
  );
}
