import { CalendarClock, CircleCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useTranslation } from '@/i18n';
import { formatDayMonth, formatDayMonthLong } from '@/lib/format-date';
import { cn } from '@/lib/utils';
import {
  forecastCalmText,
  forecastProgress,
  forecastWarningText,
  type DayTab,
  type ForecastLine,
  type WorkshopForecast,
} from '@/modules/operations';
import { noonOf, weekdayOf } from '../day-key';
import { lineName } from './line-name';

const F = 'workshopOverview.forecast';

/**
 * «Keyingi kunlar» (maket `2026-12-23-tsex-tahlil`): ertaga ish odatdagidan
 * ko'pmi va bugundan nima qilsa bo'ladi. Hisob serverda (`workshop-forecast.ts`).
 */
export function ForecastSection({ forecast, onShow }: { forecast: WorkshopForecast; onShow: (tab: DayTab) => void }) {
  const { t, locale } = useTranslation();
  const many = forecast.lines.length > 1;
  const progress = forecastProgress(forecast);
  const calm = forecastCalmText(forecast, t);
  const isTomorrow = (i: number) => i === 1 && forecast.tomorrow;
  const head = (i: number, short: boolean) => {
    if (i === 0) return t('date.today');
    if (isTomorrow(i)) return t('date.tomorrow');
    const day = forecast.days[i]!;
    return short
      ? formatDayMonth(noonOf(day), locale)
      : `${formatDayMonthLong(noonOf(day), locale)}, ${t(`payrollSettings.weekday.${weekdayOf(day)}`).toLowerCase()}`;
  };
  const onDay = (i: number) =>
    isTomorrow(i) ? t('date.tomorrow') : t(`${F}.onDay`, { date: formatDayMonthLong(noonOf(forecast.days[i]!), locale) });

  const warnings = forecast.lines.flatMap((line) => {
    const text = forecastWarningText(
      line,
      {
        lineName: many ? lineName(line, t) : null,
        day: line.warning ? onDay(line.warning.day) : '',
        tomorrow: forecast.tomorrow,
      },
      t,
    );
    return text ? [{ line, text, tomorrow: isTomorrow(line.warning!.day) }] : [];
  });
  const usualText = (line: ForecastLine) =>
    line.usual === null ? t(`${F}.usualUnknown`) : t(`${F}.usual`, { count: line.usual });
  // Bitta o'lchov hamma qatorga: aks holda 3 ta va 8 ta bir xil uzunlikda chiqardi.
  const max = Math.max(1, ...forecast.lines.flatMap((l) => [...l.counts, (l.usual ?? 0) * 1.2])) * 1.05;

  return (
    <section className="space-y-3">
      <h2 className="text-base font-semibold">{t(`${F}.heading`)}</h2>
      {progress ? (
        <div className="rounded-xl bg-card p-4 text-sm shadow-[var(--shadow-card)] sm:px-5">
          <p className="font-semibold">{t(`${F}.thinTitle`, { count: progress.left })}</p>
          <p className="mt-0.5 text-muted-foreground">
            {t(`${F}.thinText`, { need: forecast.minDays, known: progress.known })}
          </p>
          <div className="mt-3 h-2 max-w-md overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-success" style={{ width: `${(progress.known / forecast.minDays) * 100}%` }} />
          </div>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl bg-card shadow-[var(--shadow-card)]">
          <ul className="divide-y divide-divider border-b border-divider">
            {warnings.map(({ line, text, tomorrow }) => (
              <li key={line.id} className="flex flex-wrap items-center gap-x-4 gap-y-3 p-4 sm:flex-nowrap sm:px-5">
                <div className="flex min-w-0 flex-1 basis-full items-start gap-3 sm:basis-auto sm:gap-4">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-amber-500/10 text-amber-700 dark:text-amber-400">
                    <CalendarClock className="size-5" aria-hidden />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold">{text.title}</p>
                    <p className="mt-0.5 text-sm text-muted-foreground">{text.detail}</p>
                  </div>
                </div>
                <Button variant="outline" className="max-sm:w-full" onClick={() => onShow(tomorrow ? 'tomorrow' : 'all')}>
                  {t(`${F}.${tomorrow ? 'showTomorrow' : 'showOrders'}`)}
                </Button>
              </li>
            ))}
            {warnings.length ? null : (
              <li className="flex items-center gap-2.5 p-4 text-sm text-muted-foreground sm:px-5">
                {calm.calm ? (
                  <CircleCheck className="size-5 shrink-0 text-success" aria-hidden />
                ) : (
                  <CalendarClock className="size-5 shrink-0 text-amber-700 dark:text-amber-400" aria-hidden />
                )}
                {calm.text}
              </li>
            )}
          </ul>
          <Table className="table-fixed max-md:hidden">
            <TableHeader>
              <TableRow>
                <TableHead className="w-[24%]">{t('workshopOverview.line')}</TableHead>
                {forecast.days.map((day, i) => (
                  <TableHead key={day}>{head(i, false)}</TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {forecast.lines.map((line) => (
                <TableRow key={line.id}>
                  <TableCell>
                    <p className="font-semibold">{lineName(line, t)}</p>
                    <p className="text-[13px] text-muted-foreground">{usualText(line)}</p>
                  </TableCell>
                  {line.counts.map((n, i) => {
                    const excess = excessOf(line, i);
                    return (
                      <TableCell key={i}>
                        <p className={cn('text-[15px]', excess && OVER)}>
                          <span className="font-semibold">{t(`${F}.count`, { count: n })}</span>
                          {excess ? <span className="text-[13px]">, {t(`${F}.excess`, { count: excess })}</span> : null}
                        </p>
                        <LoadBar count={n} usual={line.usual} max={max} className="mt-2 max-w-32" />
                      </TableCell>
                    );
                  })}
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <ul className="divide-y divide-divider md:hidden">
            {forecast.lines.map((line) => {
              const over = line.counts.flatMap((_, i) => (excessOf(line, i) ? [i] : []));
              return (
                <li key={line.id} className="space-y-3 p-4">
                  <div>
                    <p className="text-[15px] font-semibold">{lineName(line, t)}</p>
                    <p className="text-[13px] text-muted-foreground">{usualText(line)}</p>
                  </div>
                  <div className="grid grid-cols-4 gap-2.5">
                    {line.counts.map((n, i) => (
                      <div key={i} className="min-w-0">
                        <p className="truncate text-xs text-muted-foreground">{head(i, true)}</p>
                        <p className={cn('text-[15px] font-semibold', excessOf(line, i) && OVER)}>{t(`${F}.count`, { count: n })}</p>
                        <LoadBar count={n} usual={line.usual} max={max} className="mt-1.5" />
                      </div>
                    ))}
                  </div>
                  {over.length ? (
                    <div className={cn('space-y-0.5 text-[13px]', OVER)}>
                      {over.map((i) => (
                        <p key={i}>
                          {t(`${F}.excessOn`, { day: i === 0 ? t('date.today') : onDay(i), count: excessOf(line, i) })}
                        </p>
                      ))}
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
          <p className="border-t border-divider px-4 py-3 text-[13px] text-muted-foreground sm:px-5">{t(`${F}.note`)}</p>
        </div>
      )}
    </section>
  );
}

const OVER = 'text-amber-800 dark:text-amber-400';
const excessOf = (line: ForecastLine, i: number) => (line.usual === null ? 0 : Math.max(0, line.counts[i]! - line.usual));

/** Odatdagigacha — kulrang-ko'k, ortig'i — sariq; tik chiziq — odatdagi son. */
function LoadBar({ count, usual, max, className }: { count: number; usual: number | null; max: number; className?: string }) {
  const at = (n: number) => `${(n / max) * 100}%`;
  const base = usual === null ? count : Math.min(count, usual);
  return (
    <div className={cn('relative h-2 rounded-full bg-muted', className)} aria-hidden>
      <div
        className={cn('absolute inset-y-0 left-0 bg-[#5f8790] dark:bg-[#7fa6ae]', count > base ? 'rounded-l-full' : 'rounded-full')}
        style={{ width: at(base) }}
      />
      {count > base ? (
        <div className="absolute inset-y-0 rounded-r-full bg-amber-500" style={{ left: at(base), width: at(count - base) }} />
      ) : null}
      {usual === null ? null : <div className="absolute -inset-y-1 w-0.5 bg-foreground" style={{ left: at(usual) }} />}
    </div>
  );
}
