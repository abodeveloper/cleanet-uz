import { joinLabels } from '@/modules/text/join-text';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Inbox,
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { useTranslation, useFormatDate } from '@/i18n';
import {
  fullMonthDateRange,
  useWorkerActivityDays,
  type WorkerActivityDay,
  type WorkerActivityKind,
} from '@/modules/payroll';
import { InfoCallout, LoadingState } from '@/components/common';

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
  if ((day.extraCount ?? 0) > 0) {
    parts.push(t('workerActivity.itemsExtra', { count: day.extraCount ?? 0 }));
  }
  // Eski javob (alohida son yo‘q) — zaxira
  if (
    day.workLogCount > 0 &&
    !(day.washCount ?? 0) &&
    !(day.packCount ?? 0) &&
    !(day.onSiteCount ?? 0) &&
    !(day.extraCount ?? 0)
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
  // Ish yozuvidan tashqari manbalar — kun NEGA sanalganini aytadi
  // (ish haqi hisobi aynan shu kunlarni oladi).
  if (day.kinds.includes('office') && parts.length === 0) {
    parts.push(t('workerActivity.officeDay'));
  }
  if (day.kinds.includes('attendance')) {
    parts.push(t('workerActivity.attendanceDay'));
  }
  if (day.kinds.includes('leave')) {
    parts.push(t('workerActivity.leaveDay'));
  }
  if (day.kinds.includes('calendar') && parts.length === 0) {
    parts.push(t('workerActivity.calendarDay'));
  }
  return joinLabels(parts);
}

function todayKey() {
  const n = new Date();
  const m = String(n.getMonth() + 1).padStart(2, '0');
  const d = String(n.getDate()).padStart(2, '0');
  return `${n.getFullYear()}-${m}-${d}`;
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
                <p className="text-base font-semibold tracking-tight">
                  {t('workerActivity.title')}
                </p>
                {/* Mobile: kunlar soni sarlavha ostida */}
                <div className="flex flex-wrap gap-1.5 sm:hidden">
                  {data && !showSkeleton ? (
                    <>
                      <span className="inline-flex items-center rounded-full bg-primary/10 px-2.5 py-1 text-[11px] font-semibold tabular-nums text-primary ring-1 ring-primary/20">
                        {t('workerActivity.dayCount', {
                          count: data.dayCount,
                        })}
                      </span>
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

          {/* To'lov holati ATAYLAB yo'q: ilgari kun «To'langan / Hali
              to'lanmagan» deb bo'yalardi, lekin belgi PULGA emas, oyning
              MUHRLANGANIGA qarardi (qoldiq jonli, pul istalgan kuni
              beriladi). Kalendar faqat «qaysi kunlari ishlagan» ni aytadi;
              «qancha olishi kerak» — xodim hisobida. */}
          {!showSkeleton && !isCurrentMonth ? (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 rounded-full px-2.5 text-[11px] font-semibold text-primary"
                onClick={goToToday}
              >
                {t('workerActivity.goToToday')}
              </Button>
            </div>
          ) : null}
        </div>

        {data?.mode === 'calendar' && !showSkeleton ? (
          <InfoCallout tone="primary">
            {t('workerActivity.calendarModeHint')}
          </InfoCallout>
        ) : null}

        {showSkeleton ? (
          <LoadingState bare />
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
                          ? formatDate(cell.date)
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
                          'bg-primary font-semibold text-primary-foreground hover:brightness-110',
                        // Tanlangan — o‘lcham o‘zgarmaydi, tashqi kontur
                        isSelected &&
                          active &&
                          'z-1 font-bold ring-2 ring-primary ring-offset-2 ring-offset-background',
                      )}
                    >
                      {/* Bugun — burchakdagi nuqta */}
                      {isToday ? (
                        <span
                          aria-hidden
                          className={cn(
                            'absolute right-1.5 top-1.5 size-1.5 rounded-full',
                            active ? 'bg-amber-300' : 'bg-amber-500',
                          )}
                        />
                      ) : null}
                      <span className="leading-none">{cell.dayNum}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {selectedDay ? (
              <div
                className={cn(
                  'animate-in fade-in-0 zoom-in-95 rounded-2xl px-4 py-3.5 duration-150',
                  'bg-linear-to-br from-primary/12 via-primary/6 to-transparent ring-1 ring-primary/25',
                )}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className={cn(
                        'flex size-9 shrink-0 items-center justify-center rounded-xl text-sm font-bold tabular-nums shadow-sm',
                        'bg-primary text-primary-foreground',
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
                              'bg-primary text-primary-foreground',
                              isSel &&
                                'ring-2 ring-primary ring-offset-2 ring-offset-background',
                            )}
                          >
                            {isTod ? (
                              <span
                                aria-hidden
                                className={cn(
                                  'absolute right-1 top-1 size-1.5 rounded-full',
                                  'bg-amber-300',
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
