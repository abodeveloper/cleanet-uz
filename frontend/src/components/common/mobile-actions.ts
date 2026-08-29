import { cn } from '@/lib/utils';

/** Kartalar pastidagi amal tugmalari — mobilda ustma-ust, to‘liq kenglik. */
export const mobileActionRowClass = cn(
  'flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center',
  '[&_button]:w-full sm:[&_button]:w-auto',
  '[&_a]:w-full sm:[&_a]:w-auto',
);

/** Dialog pastki tugmalari — mobilda to‘liq kenglik. */
export const mobileDialogFooterClass =
  '[&>button]:w-full sm:[&>button]:w-auto';
