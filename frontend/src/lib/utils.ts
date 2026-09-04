import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { resolveOrderHighlightTone } from '@/modules/orders/utils/order-highlight';

export { formatMoney, formatNumber, formatCompactNumber, formatMeasureValue, formatSqMeterLabel, toNumberValue } from './number-format';
export { resolveOrderHighlightTone };

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Buyurtma kartasi ajratuvchi: chap chekka chiziq + nozik chegara.
 * Fon bo'ymaydi — ichidagi badge'lar (tezkor/bekor) aralashmaydi.
 */
export function orderCardHighlightClass(options: {
  orderType?: string | null;
  isUrgent?: boolean | null;
  status?: string | null;
  fulfillmentMode?: string | null;
  /** Jadval qatorlari uchun hover. */
  interactive?: boolean;
}): string {
  const tone = resolveOrderHighlightTone(options);
  const hover = options.interactive ? 'hover:bg-muted/40' : '';

  if (tone === 'destructive') {
    return twMerge(
      'border border-border border-l-4 border-l-destructive bg-card',
      'dark:border-red-400/30 dark:border-l-red-400 dark:bg-elevated dark:shadow-[inset_0_1px_0_0_rgb(248_113_113/0.08)]',
      hover,
    );
  }
  if (tone === 'critical') {
    return twMerge(
      'border border-border border-l-4 border-l-red-600 bg-card',
      'dark:border-red-500/40 dark:border-l-red-500 dark:bg-elevated dark:shadow-[inset_0_1px_0_0_rgb(239_68_68/0.12)]',
      hover,
    );
  }
  if (tone === 'warning') {
    return twMerge(
      'border border-border border-l-4 border-l-warning bg-card',
      'dark:border-amber-400/30 dark:border-l-amber-400 dark:bg-elevated dark:shadow-[inset_0_1px_0_0_rgb(251_191_36/0.08)]',
      hover,
    );
  }
  if (options.fulfillmentMode === 'on_site') {
    return twMerge(
      'border-l-[3px] border-l-indigo-500 dark:border-l-indigo-400',
      hover,
    );
  }
  return hover;
}
