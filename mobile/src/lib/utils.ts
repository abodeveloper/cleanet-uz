import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

/** Web `lib/utils.ts` bilan bir xil qayta eksportlar — ulashilgan modullar shundan oladi. */
export {
  formatMoney,
  formatNumber,
  formatCompactNumber,
  formatMeasureValue,
  formatSqMeterLabel,
  toNumberValue,
} from './format';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
