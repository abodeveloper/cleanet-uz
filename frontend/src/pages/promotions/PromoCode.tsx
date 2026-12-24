import { cn } from '@/lib/utils';

/**
 * Promokod yorlig'i — punktir ramka, binafsha (`KIND_LOOK.code`); tugaganida
 * kulrang. Saytning o'z shriftida: `font-mono` begona ko'rinardi (rahbar
 * 2026-12-24); harflar orasi biroz ochiq — kod o'qib aytiladi.
 */
export function PromoCode({ code, muted = false }: { code: string; muted?: boolean }) {
  return (
    <span
      className={cn(
        'max-w-full shrink-0 break-all rounded-md border border-dashed px-2 py-0.5 text-sm font-semibold tracking-wide',
        muted
          ? 'border-border text-muted-foreground'
          : 'border-violet-300 bg-violet-50 text-violet-800 dark:border-violet-500/40 dark:bg-violet-500/10 dark:text-violet-300',
      )}
    >
      {code}
    </span>
  );
}
