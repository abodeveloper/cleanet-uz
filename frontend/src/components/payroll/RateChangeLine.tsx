import { CalendarDays, TrendingDown, TrendingUp } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * Tarif o'zgarishining BITTA qatori — ish tarifi (`WorkRateHistoryBlock`)
 * va asosiy maosh (`BaseRateHistoryBlock`) tarixida bir xil ko'rinish.
 *
 * Ilgari qator bitta uzun matn edi («Gilam yuvish (yuvish): 2 600 → 2 200
 * so'm/m²») va eski qiymat yangisidan ajralmasdi. Endi: chapda NIMA
 * o'zgargani, o'ngda eski (so'nik, chizilgan) → yangi (qalin) va farq
 * belgisi (oshdi — yashil ↑, kamaydi — qizil ↓); ostida QAYSI KUNDAN.
 */
export function RateChangeLine({
  label,
  sub,
  from,
  to,
  delta,
  date,
  meta,
}: {
  label: string;
  /** Ikkinchi daraja («yuvish») — kichik belgi bo'lib. */
  sub?: string;
  from: string | null;
  to: string | null;
  /** Farq matni va yo'nalishi; `null` — farq ma'nosiz (tur o'zgargan). */
  delta?: { text: string; up: boolean } | null;
  /** «24 sentabr 2026 dan amal qiladi». */
  date?: string;
  /** Kim o'zgartirgani, izoh — so'nik qator. */
  meta?: string | null;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <span className="text-sm font-medium text-foreground">{label}</span>
          {sub ? (
            <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
              {sub}
            </span>
          ) : null}
        </div>
        {to != null ? (
          <div className="flex shrink-0 flex-wrap items-center gap-x-2 gap-y-1 tabular-nums">
            {from != null ? (
              <>
                <span className="text-sm text-muted-foreground line-through decoration-muted-foreground/50">
                  {from}
                </span>
                <span className="text-muted-foreground" aria-hidden>
                  →
                </span>
              </>
            ) : null}
            <span className="text-sm font-semibold text-foreground">{to}</span>
            {delta ? (
              <span
                className={cn(
                  'inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[11px] font-semibold',
                  delta.up
                    ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                    : 'bg-red-500/10 text-red-700 dark:text-red-300',
                )}
              >
                {delta.up ? <TrendingUp className="size-3" /> : <TrendingDown className="size-3" />}
                {delta.text}
              </span>
            ) : null}
          </div>
        ) : null}
      </div>
      {date || meta ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
          {date ? (
            <span className="inline-flex items-center gap-1 text-primary">
              <CalendarDays className="size-3.5" aria-hidden />
              {date}
            </span>
          ) : null}
          {meta ? <span className="wrap-break-word">{meta}</span> : null}
        </div>
      ) : null}
    </div>
  );
}
