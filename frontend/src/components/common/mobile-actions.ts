import { cn } from '@/lib/utils';

/**
 * Kartalar pastidagi amal tugmalari. Telefonda sig'gani YONMA-YON, teng
 * enda (har biri kamida ~7rem), qolgani keyingi qatorga o'tadi. Ilgari hammasi
 * ustma-ust to'liq enda turardi va uchta tugma kartaning yarmini egallardi.
 */
export const mobileActionRowClass = cn(
  'flex flex-wrap items-center gap-2',
  '[&>*]:flex-[1_1_7rem] sm:[&>*]:flex-none',
);

/** Dialog pastki tugmalari — mobilda to‘liq kenglik. */
export const mobileDialogFooterClass =
  '[&>button]:w-full sm:[&>button]:w-auto';
