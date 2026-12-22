import { useTranslation } from '@/i18n';
import { formatDayRange } from '@/lib/format-date';
import { cn } from '@/lib/utils';
import { onTimePercent, type WorkshopWeek } from '@/modules/operations';
import { noonOf } from '../day-key';

/** «Vaqtida tayyor bo'lgani»: tanlangan hafta va undan oldingi uchtasi. */
export function OnTimeCard({ weeks }: { weeks: WorkshopWeek['onTime'] }) {
  const { t, locale } = useTranslation();
  const now = weeks.at(-1);
  const percent = now ? onTimePercent(now) : null;
  return (
    <section className="space-y-3">
      <h2 className="text-base font-semibold">{t('workshopWeek.onTime.heading')}</h2>
      <div className="rounded-xl bg-card p-4 text-sm shadow-[var(--shadow-card)] sm:p-5">
        {percent === null ? null : <p className="text-3xl font-bold tracking-tight tabular-nums">{percent}%</p>}
        <p className="text-muted-foreground">
          {now?.total
            ? t('workshopWeek.onTime.of', { total: now.total, count: now.onTime })
            : t('workshopWeek.onTime.none')}
        </p>
        <ul className="mt-4 space-y-3">
          {weeks.map((w) => {
            const value = onTimePercent(w);
            const selected = w === now;
            return (
              <li key={w.week} className="flex items-center gap-3">
                <span className={cn('w-28 shrink-0 text-[13px] whitespace-nowrap', selected ? 'font-semibold' : 'text-muted-foreground')}>
                  {formatDayRange(noonOf(w.week), noonOf(w.to), locale)}
                </span>
                <span className="h-2.5 min-w-0 flex-1 overflow-hidden rounded-r bg-muted" aria-hidden>
                  <span
                    className={cn('block h-full rounded-r', selected ? 'bg-[#1baf7a] dark:bg-[#199e70]' : 'bg-[#9fb6bb] dark:bg-[#5d7378]')}
                    style={{ width: `${value ?? 0}%` }}
                  />
                </span>
                <span className="w-11 shrink-0 text-right font-semibold tabular-nums">{value === null ? '—' : `${value}%`}</span>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
