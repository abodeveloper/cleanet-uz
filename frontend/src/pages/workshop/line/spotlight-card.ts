import { cn } from '@/lib/utils';

export type SpotlightKind = 'ok' | 'danger' | 'warning' | 'info' | 'success';

/** Sex / Logistika yuqori kartalari — chap chiziq + holat rangi. */
export function spotlightClass(kind: SpotlightKind) {
  return cn(
    'overflow-hidden border-l-[3px]',
    kind === 'ok' && 'border-l-border',
    kind === 'danger' &&
      'border-l-red-500 bg-red-50/70 ring-1 ring-red-500/20 dark:bg-red-950/25',
    kind === 'warning' &&
      'border-l-amber-500 bg-amber-50/70 ring-1 ring-amber-500/20 dark:bg-amber-950/25',
    kind === 'info' &&
      'border-l-sky-500 bg-sky-50/60 ring-1 ring-sky-500/15 dark:bg-sky-950/25',
    kind === 'success' &&
      'border-l-emerald-500 bg-emerald-50/70 ring-1 ring-emerald-500/20 dark:bg-emerald-950/25',
  );
}
