import { Star } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';

const SCORES = [5, 4, 3, 2, 1] as const;

/**
 * Baho — botdagi tugmalar bilan BITTA 1–5 shkala va bir xil yozuvlar
 * («Hammasi a'lo», «Yaxshi» … «Shikoyatim bor»). 1–3 — shikoyat.
 * Ilgari operatorda uch holat (rozi/o'rtacha/norozi), botda 1–5 edi —
 * natijani bir-biriga qo'shib bo'lmasdi.
 */
export function RatingScalePicker({
  value,
  onChange,
}: {
  value: number | null;
  onChange: (v: number) => void;
}) {
  const { t } = useTranslation();
  return (
    <div role="radiogroup" className="grid gap-1.5">
      {SCORES.map((s) => {
        const on = value === s;
        const low = s <= 3;
        return (
          <button
            key={s}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(s)}
            className={cn(
              'flex items-center justify-between gap-3 rounded-lg border px-3 py-2 text-left text-sm transition-colors',
              on
                ? low
                  ? 'border-red-300 bg-red-50 font-semibold text-red-700 ring-1 ring-red-200 dark:border-red-500/50 dark:bg-red-500/10 dark:text-red-300 dark:ring-red-500/30'
                  : 'border-primary/50 bg-primary/10 font-semibold text-foreground ring-1 ring-primary/30'
                : 'border-border hover:bg-muted/50',
            )}
          >
            <span>{t(`qualityComplaints.scale.${s}`)}</span>
            <span className="flex shrink-0 gap-0.5" aria-hidden>
              {Array.from({ length: s }, (_, i) => (
                <Star key={i} className="size-3.5 fill-amber-400 text-amber-400" />
              ))}
            </span>
          </button>
        );
      })}
    </div>
  );
}
