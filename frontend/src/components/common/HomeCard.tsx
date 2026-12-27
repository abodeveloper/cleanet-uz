import type { LucideIcon } from 'lucide-react';
import { Link } from 'react-router-dom';
import { formatNumber } from '@/lib/number-format';
import { cn } from '@/lib/utils';

export type HomeCardTone = 'red' | 'amber' | 'green' | 'blue' | 'none';

const TILE: Record<HomeCardTone, string> = {
  red: 'bg-red-500/10 text-red-700 dark:text-red-400',
  amber: 'bg-amber-500/10 text-amber-700 dark:text-amber-400',
  green: 'bg-primary/10 text-primary',
  blue: 'bg-sky-500/10 text-sky-700 dark:text-sky-400',
  none: 'bg-muted text-muted-foreground',
};
const NOTE: Record<HomeCardTone, string> = {
  red: 'font-medium text-red-700 dark:text-red-400',
  amber: 'font-medium text-amber-800 dark:text-amber-400',
  green: 'font-medium text-primary',
  blue: 'text-muted-foreground',
  none: 'text-muted-foreground',
};

/**
 * Bosh sahifadagi sonli karta (maket `2026-12-27-operator-2-*.png`).
 * `MetricCard` dan farqi: ostidagi gap rang bilan nima qilishni aytadi («Mijozga
 * yangi kunni ayting»), karta esa ro'yxatni saralaydigan tugma ham bo'la oladi.
 */
export function HomeCard({
  label,
  value,
  note,
  icon: Icon,
  tone,
  noteTone = 'none',
  dot,
  to,
  onClick,
  pressed,
}: {
  label: string;
  /** Hali yuklanmagan bo'lsa — chiziqcha. */
  value: number | string | undefined;
  note: string;
  icon: LucideIcon;
  tone: HomeCardTone;
  noteTone?: HomeCardTone;
  /** Bosqich rangi — «Bosqichlar» sahifasidagi ustun bilan bir xil. */
  dot?: string;
  to?: string;
  onClick?: () => void;
  pressed?: boolean;
}) {
  const className = cn(
    'flex h-full w-full min-w-0 flex-col rounded-xl bg-card p-3 text-left shadow-[var(--shadow-card)] sm:px-4 sm:py-3.5',
    (to || onClick) &&
      'transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
    pressed && 'ring-2 ring-foreground/70 hover:bg-card',
  );
  const body = (
    <>
      <span className="flex min-h-8 items-center gap-2 text-[13px] font-medium leading-tight text-muted-foreground sm:text-sm">
        {dot ? <span className={cn('size-2 shrink-0 rounded-full', dot)} aria-hidden /> : null}
        <span className="min-w-0 flex-1">{label}</span>
        <span className={cn('flex size-7 shrink-0 items-center justify-center rounded-lg sm:size-8', TILE[tone])}>
          <Icon className="size-4" aria-hidden />
        </span>
      </span>
      <span
        className={cn(
          'mt-0.5 font-bold leading-tight tracking-tight tabular-nums',
          // Pul uzun: telefonda ikki ustunli kartaga sig'sin. «0 so'm» ham shu
          // kattalikda — yonma-yon kartalar har xil bo'lib qolardi.
          typeof value === 'string' && /\p{L}/u.test(value) ? 'text-[17px] sm:text-[21px]' : 'text-2xl sm:text-[27px]',
        )}
      >
        {typeof value === 'number' ? formatNumber(value) : (value ?? '—')}
      </span>
      <span className={cn('mt-0.5 break-words text-[13px] leading-snug', NOTE[noteTone])}>{value === undefined ? '\u00a0' : note}</span>
    </>
  );
  if (to)
    return (
      <Link to={to} className={className}>
        {body}
      </Link>
    );
  if (onClick)
    return (
      <button type="button" className={className} aria-pressed={pressed} onClick={onClick}>
        {body}
      </button>
    );
  return <div className={className}>{body}</div>;
}

/** Sarlavha, izoh va o'ngdagi havola — bosh sahifadagi har blokda bir xil. */
export const HOME_CARDS = 'grid grid-cols-2 gap-2.5 sm:gap-3 xl:grid-cols-4';
