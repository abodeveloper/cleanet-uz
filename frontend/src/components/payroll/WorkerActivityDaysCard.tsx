import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleDot,
  Inbox,
  Info,
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { cn, formatMoney } from '@/lib/utils';
import { useTranslation, useFormatDate } from '@/i18n';
import {
  fullMonthDateRange,
  useWorkerActivityDays,
  type WorkerActivityDay,
  type WorkerActivityKind,
} from '@/modules/payroll';

const WEEKDAY_KEYS = [
  'mon',
  'tue',
  'wed',
  'thu',
  'fri',
  'sat',
  'sun',
] as const;

function kindLabelKey(kind: WorkerActivityKind): string {
  return `workerActivity.kinds.${kind}`;
}

function daySummary(
  day: WorkerActivityDay,
  t: (k: string, p?: Record<string, string | number>) => string,
) {
  const parts: string[] = [];
  if ((day.washCount ?? 0) > 0) {
    parts.push(t('workerActivity.itemsWashed', { count: day.washCount }));
  }
  if ((day.packCount ?? 0) > 0) {
    parts.push(t('workerActivity.itemsPacked', { count: day.packCount }));
  }
  if ((day.onSiteCount ?? 0) > 0) {
    parts.push(t('workerActivity.itemsOnSite', { count: day.onSiteCount }));
  }
  // Eski javob (alohida son yo‘q) — zaxira
  if (
    day.workLogCount > 0 &&
    !(day.washCount ?? 0) &&
    !(day.packCount ?? 0) &&
    !(day.onSiteCount ?? 0)
  ) {
    parts.push(t('workerActivity.workLogs', { count: day.workLogCount }));
  }
  if (day.pickupCount > 0) {
    parts.push(t('workerActivity.pickups', { count: day.pickupCount }));
  }
  if (day.deliveryCount > 0) {
    parts.push(t('workerActivity.deliveries', { count: day.deliveryCount }));
  }
  if (day.orderCount > 0) {
    parts.push(t('workerActivity.orders', { count: day.orderCount }));
  }
  if (day.kinds.includes('calendar') && parts.length === 0) {
    parts.push(t('workerActivity.calendarDay'));
  }
  return parts.join(' · ');
}

function todayKey() {
  const n = new Date();
  const m = String(n.getMonth() + 1).padStart(2, '0');
  const d = String(n.getDate()).padStart(2, '0');
  return `${n.getFullYear()}-${m}-${d}`;
}

function CalendarSkeleton() {
  return (
    <div className="space-y-3" aria-hidden>
      <div className="flex gap-2">
        <Skeleton className="h-7 w-28 rounded-full" />
        <Skeleton className="h-7 w-32 rounded-full" />
      </div>
      <div className="grid grid-cols-7 gap-1.5">
        {Array.from({ length: 7 }).map((_, i) => (
          <Skeleton key={`w-${i}`} className="mx-auto h-3 w-6 rounded-full" />
        ))}
        {Array.from({ length: 35 }).map((_, i) => (
          <Skeleton key={`d-${i}`} className="h-11 rounded-xl" />
        ))}
      </div>
    </div>
  );
}

/** Xodim ishlangan kunlari — oy kalendari + ro‘yxat (davomat emas). */
export function WorkerActivityDaysCard({
  workerId,
  className,
  actions,
}: {
  workerId: string;
  className?: string;
  /** Sarlavha yonidagi amallar (masalan, ish statistikasi). */
  actions?: ReactNode;
}) {
  const { t } = useTranslation();
  const { formatDate, formatMonth } = useFormatDate();
  const now = new Date();
  const [cursor, setCursor] = useState({
    year: now.getFullYear(),
    month: now.getMonth(),
  });
  const [selected, setSelected] = useState<string | null>(null);
  const today = todayKey();

  const range = useMemo(
    () => fullMonthDateRange(cursor.year, cursor.month),
    [cursor.year, cursor.month],
  );

  const { data, isLoading, isFetching, isError } = useWorkerActivityDays(
    workerId,
    range.from,
    range.to,
  );

  const showSkeleton = isLoading && !data;
  const refreshing = isFetching && !!data;

  const byDate = useMemo(() => {
    const map = new Map<string, WorkerActivityDay>();
    for (const d of data?.days ?? []) map.set(d.date, d);
    return map;
  }, [data?.days]);

  const listDays = data?.days ?? [];
  const monthLabel = formatMonth(cursor.year, cursor.month);

  useEffect(() => {
    if (!listDays.length) {
      setSelected(null);
      return;
    }
    setSelected((prev) => {
      if (prev && byDate.has(prev)) return prev;
      const withToday = listDays.find((d) => d.date === today);
      return withToday?.date ?? listDays[listDays.length - 1]!.date;
    });
  }, [listDays, byDate, today, cursor.year, cursor.month]);

  const cells = useMemo(() => {
    const first = new Date(cursor.year, cursor.month, 1);
    const startPad = (first.getDay() + 6) % 7;
    const daysInMonth = new Date(
      cursor.year,
      cursor.month + 1,
      0,
    ).getDate();
    const rows = Math.ceil((startPad + daysInMonth) / 7) * 7;
    const out: Array<{ date: string | null; dayNum: number | null }> = [];
    for (let i = 0; i < rows; i++) {
      const dayNum = i - startPad + 1;
      if (dayNum < 1 || dayNum > daysInMonth) {
        out.push({ date: null, dayNum: null });
        continue;
      }
      const m = String(cursor.month + 1).padStart(2, '0');
      const d = String(dayNum).padStart(2, '0');
      out.push({
        date: `${cursor.year}-${m}-${d}`,
        dayNum,
      });
    }
    return out;
  }, [cursor.year, cursor.month]);

  const selectedDay = selected ? byDate.get(selected) : undefined;
  const openCount = data?.openDayCount ?? 0;
  const closedCount = (data?.dayCount ?? 0) - openCount;
  const isCurrentMonth =
    cursor.year === now.getFullYear() && cursor.month === now.getMonth();

  const shiftMonth = (delta: number) => {
    setSelected(null);
    setCursor((c) => {
      const d = new Date(c.year, c.month + delta, 1);
      return { year: d.getFullYear(), month: d.getMonth() };
    });
  };

  const goToToday = () => {
    const n = new Date();
    setSelected(null);
    setCursor({ year: n.getFullYear(), month: n.getMonth() });
  };

  const selectDay = (date: string, hasWork: boolean) => {
    if (!hasWork) return;
    setSelected((s) => (s === date ? null : date));
  };

  return (
    <Card
      className={cn(
        'min-w-0 overflow-hidden shadow-(--shadow-card)',
        className,
      )}
    >
      <CardContent className="space-y-4 p-3.5 sm:space-y-5 sm:p-5">
        <div className="space-y-3">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex min-w-0 flex-1 items-start gap-3">
              <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary ring-1 ring-primary/15">
                <CalendarDays className="size-4" strokeWidth={1.75} />
              </div>
              <div className="min-w-0 flex-1 space-y-2">
                <div className="space-y-1">
                  <p className="text-base font-semibold tracking-tight">
                    {t('workerActivity.title')}
                  </p>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    {t('workerActivity.hint')}
                  </p>
                </div>
                {/* Mobile: kunlar soni sarlavha ostida */}
                <div className="flex flex-wrap gap-1.5 sm:hidden">
                  {data && !showSkeleton ? (
                    <>
                      <span className="inline-flex items-center rounded-full bg-primary/10 px-2.5 py-1 text-[11px] font-semibold tabular-nums text-primary ring-1 ring-primary/20">
                        {t('workerActivity.dayCount', {
                          count: data.dayCount,
                        })}
                      </span>
                      {data.wageType === 'daily' &&
                      Number(data.dailyRate) > 0 ? (
                        <span className="inline-flex items-center rounded-full bg-sky-500/10 px-2.5 py-1 text-[11px] font-semibold tabular-nums text-sky-800 ring-1 ring-sky-500/20 dark:text-sky-200">
                          {t('workerActivity.dailyEstimate', {
                            amount: formatMoney(
                              Number(data.dailyRate) * data.openDayCount,
                            ),
                          })}
                        </span>
                      ) : null}
                    </>
                  ) : showSkeleton ? (
                    <Skeleton className="h-7 w-16 rounded-full" />
                  ) : null}
                </div>
              </div>
            </div>

            {/* Desktop: 5 kun + tugma o‘ngda */}
            <div className="hidden items-center gap-2 sm:flex">
              {data && !showSkeleton ? (
                <>
                  <span className="inline-flex items-center rounded-full bg-primary/10 px-2.5 py-1 text-[11px] font-semibold tabular-nums text-primary ring-1 ring-primary/20">
                    {t('workerActivity.dayCount', { count: data.dayCount })}
                  </span>
                  {data.wageType === 'daily' && Number(data.dailyRate) > 0 ? (
                    <span className="inline-flex items-center rounded-full bg-sky-500/10 px-2.5 py-1 text-[11px] font-semibold tabular-nums text-sky-800 ring-1 ring-sky-500/20 dark:text-sky-200">
                      {t('workerActivity.dailyEstimate', {
                        amount: formatMoney(
                          Number(data.dailyRate) * data.openDayCount,
                        ),
                      })}
                    </span>
                  ) : null}
                </>
              ) : showSkeleton ? (
                <>
                  <Skeleton className="h-7 w-16 rounded-full" />
                  <Skeleton className="h-7 w-28 rounded-full" />
                </>
              ) : null}
              {actions}
            </div>
          </div>

          {/* Mobile: tugma to‘liq kenglik */}
          {actions ? (
            <div className="sm:hidden [&_a]:w-full [&_button]:w-full">
              {actions}
            </div>
          ) : null}
        </div>

        <div className="space-y-2.5">
          <div className="flex items-center gap-1 rounded-2xl bg-muted/50 p-1 ring-1 ring-border/60">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="size-9 shrink-0 rounded-xl p-0"
              onClick={() => shiftMonth(-1)}
              aria-label={t('workerActivity.prevMonth')}
            >
              <ChevronLeft className="size-4" />
            </Button>
            <div className="flex min-w-0 flex-1 items-center justify-center">
              <p className="truncate text-sm font-semibold tracking-tight">
                {monthLabel}
              </p>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="size-9 shrink-0 rounded-xl p-0"
              onClick={() => shiftMonth(1)}
              aria-label={t('workerActivity.nextMonth')}
            >
              <ChevronRight className="size-4" />
            </Button>
          </div>

          {!showSkeleton ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-primary px-2.5 py-1 text-[11px] font-semibold text-primary-foreground shadow-sm">
                <CircleDot className="size-3 opacity-90" strokeWidth={2.5} />
                {t('workerActivity.legendOpen')}
                {data ? (
                  <span className="tabular-nums opacity-90">· {openCount}</span>
                ) : null}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-700 ring-1 ring-slate-300/80 dark:bg-slate-800 dark:text-slate-200 dark:ring-slate-600">
                <Check className="size-3" strokeWidth={2.5} />
                {t('workerActivity.legendClosed')}
                {data ? (
                  <span className="tabular-nums opacity-90">
                    · {closedCount}
                  </span>
                ) : null}
              </span>
              {!isCurrentMonth ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 rounded-full px-2.5 text-[11px] font-semibold text-primary"
                  onClick={goToToday}
                >
                  {t('workerActivity.goToToday')}
                </Button>
              ) : null}
            </div>
          ) : null}
        </div>

        {data?.mode === 'calendar' && !showSkeleton ? (
          <div className="flex gap-2.5 rounded-xl bg-sky-50/80 px-3.5 py-2.5 ring-1 ring-sky-200/60 dark:bg-sky-950/30 dark:ring-sky-800/40">
            <Info className="mt-0.5 size-3.5 shrink-0 text-sky-700 dark:text-sky-300" />
            <p className="text-xs leading-relaxed text-sky-950/80 dark:text-sky-100/80">
              {t('workerActivity.calendarModeHint')}
            </p>
          </div>
        ) : null}

        {showSkeleton ? (
          <CalendarSkeleton />
        ) : isError && !data ? (
          <div className="flex flex-col items-center gap-2 rounded-2xl bg-destructive/5 px-4 py-10 text-center ring-1 ring-destructive/15">
            <p className="text-sm font-medium text-destructive">
              {t('common.error.generic')}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <div
              className={cn(
                'rounded-2xl bg-linear-to-b from-muted/40 to-muted/15 p-2.5 ring-1 ring-border/50 transition-opacity duration-200 sm:p-3',
                refreshing && 'opacity-60',
              )}
            >
              <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
                {WEEKDAY_KEYS.map((k) => (
                  <div
                    key={k}
                    className="pb-1.5 text-center text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/80"
                  >
                    {t(`workerActivity.weekdays.${k}`)}
                  </div>
                ))}
                {cells.map((cell, i) => {
                  if (!cell.date || cell.dayNum == null) {
                    return <div key={`e-${i}`} className="h-11 sm:h-12" />;
                  }
                  const day = byDate.get(cell.date);
                  const active = Boolean(day);
                  const closed = Boolean(day?.closed);
                  const isSelected = selected === cell.date;
                  const isToday = cell.date === today;

                  return (
                    <button
                      key={cell.date}
                      type="button"
                      disabled={!active}
                      aria-pressed={isSelected}
                      aria-current={isToday ? 'date' : undefined}
                      title={
                        active
                          ? `${formatDate(cell.date)} — ${
                              closed
                                ? t('workerActivity.legendClosed')
                                : t('workerActivity.legendOpen')
                            }`
                          : isToday
                            ? t('workerActivity.todayMark')
                            : undefined
                      }
                      onClick={() => selectDay(cell.date!, active)}
                      className={cn(
                        'relative flex h-11 flex-col items-center justify-center rounded-xl text-[13px] tabular-nums outline-none transition-[box-shadow,filter] duration-150 sm:h-12 sm:text-sm',
                        'focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background',
                        !active && !isToday && 'text-muted-foreground/40',
                        !active &&
                          isToday &&
                          'font-semibold text-foreground',
                        active &&
                          !closed &&
                          'bg-primary font-semibold text-primary-foreground hover:brightness-110',
                        active &&
                          closed &&
                          'bg-slate-200 font-semibold text-slate-700 ring-1 ring-slate-300/80 hover:bg-slate-300/90 dark:bg-slate-800 dark:text-slate-100 dark:ring-slate-600',
                        // Tanlangan — o‘lcham o‘zgarmaydi, tashqi kontur
                        isSelected &&
                          active &&
                          !closed &&
                          'z-1 font-bold ring-2 ring-primary ring-offset-2 ring-offset-background',
                        isSelected &&
                          active &&
                          closed &&
                          'z-1 font-bold ring-2 ring-slate-500 ring-offset-2 ring-offset-background dark:ring-slate-400',
                      )}
                    >
                      {/* Bugun — burchakdagi nuqta */}
                      {isToday ? (
                        <span
                          aria-hidden
                          className={cn(
                            'absolute right-1.5 top-1.5 size-1.5 rounded-full',
                            active && !closed
                              ? 'bg-amber-300'
                              : 'bg-amber-500',
                          )}
                        />
                      ) : null}
                      <span className="leading-none">{cell.dayNum}</span>
                      {active && closed ? (
                        <Check
                          className="absolute bottom-1 size-2.5 opacity-70"
                          strokeWidth={3}
                        />
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </div>

            {selectedDay ? (
              <div
                className={cn(
                  'animate-in fade-in-0 zoom-in-95 rounded-2xl px-4 py-3.5 duration-150',
                  selectedDay.closed
                    ? 'bg-slate-100/90 ring-1 ring-slate-300/70 dark:bg-slate-900/50 dark:ring-slate-700'
                    : 'bg-linear-to-br from-primary/12 via-primary/6 to-transparent ring-1 ring-primary/25',
                )}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className={cn(
                        'flex size-9 shrink-0 items-center justify-center rounded-xl text-sm font-bold tabular-nums shadow-sm',
                        selectedDay.closed
                          ? 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-100'
                          : 'bg-primary text-primary-foreground',
                      )}
                    >
                      {Number(selected!.slice(8, 10))}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold tracking-tight">
                        {formatDate(selected!)}
                      </p>
                      {selected === today ? (
                        <p className="text-[10px] font-medium text-primary">
                          {t('workerActivity.todayMark')}
                        </p>
                      ) : null}
                    </div>
                  </div>
                  <span
                    className={cn(
                      'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-semibold shadow-sm',
                      selectedDay.closed
                        ? 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-200'
                        : 'bg-primary text-primary-foreground',
                    )}
                  >
                    {selectedDay.closed ? (
                      <Check className="size-3" strokeWidth={2.5} />
                    ) : (
                      <CircleDot className="size-3" strokeWidth={2.5} />
                    )}
                    {selectedDay.closed
                      ? t('workerActivity.legendClosed')
                      : t('workerActivity.legendOpen')}
                  </span>
                </div>
                <p className="mt-2.5 text-xs leading-relaxed text-muted-foreground">
                  {daySummary(selectedDay, t)}
                </p>
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {selectedDay.kinds.map((k) => (
                    <Badge
                      key={k}
                      variant="muted"
                      className="rounded-md px-1.5 py-0 text-[10px] font-medium"
                    >
                      {t(kindLabelKey(k))}
                    </Badge>
                  ))}
                </div>
              </div>
            ) : null}

            {listDays.length > 0 ? (
              <div className="space-y-2.5">
                <p className="px-0.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  {t('workerActivity.listTitle')}
                </p>
                <ul className="divide-y divide-border/50 overflow-hidden rounded-2xl bg-card ring-1 ring-border/50">
                  {[...listDays].reverse().map((day) => {
                    const isSel = selected === day.date;
                    const isTod = day.date === today;
                    return (
                      <li key={day.date}>
                        <button
                          type="button"
                          onClick={() => setSelected(day.date)}
                          className={cn(
                            'flex w-full items-start gap-3 px-3.5 py-3 text-left transition-colors',
                            isSel
                              ? 'bg-primary/8'
                              : 'hover:bg-muted/40',
                          )}
                        >
                          <span
                            className={cn(
                              'relative mt-0.5 flex size-9 shrink-0 flex-col items-center justify-center rounded-xl text-[11px] font-bold tabular-nums',
                              day.closed
                                ? 'bg-slate-200 text-slate-700 ring-1 ring-slate-300/80 dark:bg-slate-800 dark:text-slate-200 dark:ring-slate-600'
                                : 'bg-primary text-primary-foreground',
                              isSel &&
                                !day.closed &&
                                'ring-2 ring-primary ring-offset-2 ring-offset-background',
                              isSel &&
                                day.closed &&
                                'ring-2 ring-slate-500 ring-offset-2 ring-offset-background',
                            )}
                          >
                            {isTod ? (
                              <span
                                aria-hidden
                                className={cn(
                                  'absolute right-1 top-1 size-1.5 rounded-full',
                                  day.closed
                                    ? 'bg-amber-500'
                                    : 'bg-amber-300',
                                )}
                              />
                            ) : null}
                            {Number(day.date.slice(8, 10))}
                          </span>
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                              <p className="text-sm font-medium tracking-tight">
                                {formatDate(day.date)}
                              </p>
                              <span
                                className={cn(
                                  'inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-semibold',
                                  day.closed
                                    ? 'bg-slate-100 text-slate-600 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700'
                                    : 'bg-primary/10 text-primary ring-1 ring-primary/20',
                                )}
                              >
                                {day.closed
                                  ? t('workerActivity.legendClosed')
                                  : t('workerActivity.legendOpen')}
                              </span>
                            </div>
                            <p className="text-xs text-muted-foreground">
                              {daySummary(day, t)}
                            </p>
                            <div className="flex flex-wrap gap-1 pt-0.5">
                              {day.kinds.slice(0, 3).map((k) => (
                                <Badge
                                  key={k}
                                  variant="muted"
                                  className="rounded-md px-1.5 py-0 text-[10px]"
                                >
                                  {t(kindLabelKey(k))}
                                </Badge>
                              ))}
                            </div>
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-2.5 rounded-2xl border border-dashed border-border/70 bg-muted/20 px-4 py-10 text-center">
                <div className="flex size-11 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
                  <Inbox className="size-5" strokeWidth={1.75} />
                </div>
                <p className="text-sm font-medium text-foreground">
                  {t('workerActivity.empty')}
                </p>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
