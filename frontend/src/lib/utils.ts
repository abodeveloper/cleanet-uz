import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export { formatMoney, formatNumber, formatCompactNumber, formatMeasureValue, formatSqMeterLabel, toNumberValue } from './number-format';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Buyurtma kartasi ajratuvchi: bekor → qizil, tezkor → warning. Aks holda bo'sh.
 */
export function orderCardHighlightClass(options: {
  priority?: string | null;
  status?: string | null;
}): string {
  if (options.status === 'cancelled') {
    return 'border-2 border-destructive bg-destructive/10 dark:bg-destructive/15';
  }
  if (options.priority === 'express') {
    return 'border-2 border-warning bg-warning/10 dark:bg-warning/15';
  }
  return '';
}
