import { CHART_PALETTE } from '@/components/charts/palette';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import type { WorkshopWeek } from '@/modules/operations';
import { weekdayOf } from '../day-key';

const SERIES = [
  { key: 'arrived', color: 'bg-[var(--c1)]' },
  { key: 'finished', color: 'bg-[var(--c2)]' },
] as const;

/** «Keldi va tayyor bo'ldi»: kunlar yonma-yon, sonlari ustun tepasida. */
export function FlowCard({ data }: { data: WorkshopWeek }) {
  const { t } = useTranslation();
  const { flow, current } = data;
  const max = Math.max(1, ...flow.days.flatMap((d) => [d.arrived, d.finished]));
  const strong = (n: number) => t('workshopWeek.flow.count', { count: n });
  return (
    <section className="space-y-3">
      <h2 className="text-base font-semibold">{t('workshopWeek.flow.heading')}</h2>
      <div className={cn('rounded-xl bg-card p-4 shadow-[var(--shadow-card)] sm:p-5', CHART_PALETTE)}>
        <div className="flex flex-wrap gap-x-6 gap-y-1.5 text-sm">
          {SERIES.map((s) => (
            <span key={s.key} className="flex items-center gap-2 font-medium">
              <span className={cn('size-3 rounded-[3px]', s.color)} aria-hidden />
              {t(`workshopWeek.flow.${s.key}`)}
              <span className="font-bold tabular-nums">{strong(flow[s.key])}</span>
            </span>
          ))}
        </div>
        <ul className="mt-4 flex">
          {flow.days.map((day) => (
            <li key={day.date} className="min-w-0 flex-1">
              <div className="flex h-44 items-end justify-center gap-0.5 border-b border-border sm:h-52">
                {SERIES.map((s) => (
                  <div key={s.key} className="flex h-full w-[19px] flex-col items-center justify-end sm:w-[30px]">
                    <span className="sr-only">{t(`workshopWeek.flow.${s.key}`)}</span>
                    <span className="mb-1 text-[11.5px] font-semibold tabular-nums sm:text-[13px]">{day[s.key]}</span>
                    {/* Son ustun tepasida: eng balandiga ham joy qoladi. */}
                    <div className={cn('w-full rounded-t', s.color)} style={{ height: `${(day[s.key] / max) * 86}%` }} />
                  </div>
                ))}
              </div>
              <p className="mt-2 truncate text-center text-[13px] text-muted-foreground">
                <span className="max-sm:hidden">{t(`payrollSettings.weekday.${weekdayOf(day.date)}`)}</span>
                <span className="sm:hidden">{t(`attendance.weekdays.${weekdayOf(day.date)}`)}</span>
              </p>
            </li>
          ))}
        </ul>
        <p className="mt-4 border-t border-divider pt-3.5 text-sm">
          {t(`workshopWeek.flow.${current ? 'leftNow' : 'left'}`, { before: strong(flow.before), after: strong(flow.after) })}
        </p>
      </div>
    </section>
  );
}
