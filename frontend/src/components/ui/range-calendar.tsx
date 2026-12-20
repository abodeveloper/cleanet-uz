import { useState, type KeyboardEvent } from 'react';
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useFormatDate, useTranslation } from '@/i18n';
import {
  addDaysYmd,
  monthCells,
  monthOfYmd,
  nextRange,
  shiftMonth,
  type CalendarMonth,
  type RangeDraft,
} from '@/lib/calendar-grid';
import { cn } from '@/lib/utils';

const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7];

const ARROW_DAYS: Record<string, number> = {
  ArrowLeft: -1,
  ArrowRight: 1,
  ArrowUp: -7,
  ArrowDown: 7,
};

/**
 * Oraliq kalendari: birinchi bosish — boshlanish, ikkinchisi — tugash.
 * shadcn `Calendar mode="range"` tartibi, lekin `react-day-picker` siz —
 * bevosita bog'liqlik qo'shilmagan. `onPick` berilsa bitta kun tanlanadi
 * (`DateField`): ishga kirgan sana yillar oldin bo'lishi mumkin, shuning
 * uchun yilga o'tish tugmalari ham chiqadi.
 */
export function RangeCalendar({
  value,
  onChange,
  onPick,
  today,
  months = 1,
  min,
  max,
}: {
  value: RangeDraft;
  onChange?: (value: RangeDraft) => void;
  /** Bitta kun rejimi. */
  onPick?: (day: string) => void;
  /** YYYY-MM-DD, biznes mintaqasida. */
  today: string;
  months?: 1 | 2;
  /** YYYY-MM-DD; oraliqdan tashqaridagi kun bosilmaydi. */
  min?: string;
  max?: string;
}) {
  const { t } = useTranslation();
  const { formatMonth, formatDateAbsolute } = useFormatDate();
  const [hovered, setHovered] = useState('');
  // O'ngdagi oy — oraliq oxiri (yoki bugun): kelajakdagi bo'sh oy turmasin.
  const [first, setFirst] = useState<CalendarMonth>(() =>
    shiftMonth(monthOfYmd(value.to || value.from || (min && min > today ? min : max && max < today ? max : today)), 1 - months),
  );

  // Tugash tanlanmaguncha sichqoncha ostidagi kungacha bo'yab ko'rsatamiz.
  const previewEnd = value.to || (value.from && hovered) || value.from;
  const [start, end] =
    previewEnd && previewEnd < value.from
      ? [previewEnd, value.from]
      : [value.from, previewEnd];

  const visible = Array.from({ length: months }, (_, i) => shiftMonth(first, i));
  const monthKey = (m: CalendarMonth) => m.year * 12 + m.month;
  const focusDay = [value.from, today].find((day) =>
    day && visible.some((m) => monthKey(m) === monthKey(monthOfYmd(day))),
  ) ?? monthCells(visible[0]).find(Boolean);

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, day: string) => {
    const delta = ARROW_DAYS[event.key];
    if (!delta) return;
    event.preventDefault();
    const target = addDaysYmd(day, delta);
    const grid = event.currentTarget.closest('[data-range-calendar]');
    const key = monthKey(monthOfYmd(target));
    if (key < monthKey(visible[0])) setFirst(shiftMonth(first, -1));
    else if (key > monthKey(visible[months - 1])) setFirst(shiftMonth(first, 1));
    requestAnimationFrame(() =>
      grid?.querySelector<HTMLElement>(`[data-day="${target}"]`)?.focus(),
    );
  };

  return (
    <div
      data-range-calendar
      className="flex justify-center gap-6"
      onMouseLeave={() => setHovered('')}
    >
      {visible.map((month, index) => (
        <div key={monthKey(month)} className="w-63">
          <div className="mb-2 flex h-8 items-center justify-between">
            {index === 0 ? (
              <span className="flex">
                {onPick ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-8"
                    aria-label={t('common.dateField.prevYear')}
                    onClick={() => setFirst(shiftMonth(first, -12))}
                  >
                    <ChevronsLeft className="size-4" />
                  </Button>
                ) : null}
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-8"
                  aria-label={t('attendance.timesheet.prevMonth')}
                  onClick={() => setFirst(shiftMonth(first, -1))}
                >
                  <ChevronLeft className="size-4" />
                </Button>
              </span>
            ) : (
              <span className="size-8" />
            )}
            <p className="text-sm font-semibold" aria-live="polite">
              {formatMonth(month.year, month.month)}
            </p>
            {index === months - 1 ? (
              <span className="flex">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-8"
                  aria-label={t('attendance.timesheet.nextMonth')}
                  onClick={() => setFirst(shiftMonth(first, 1))}
                >
                  <ChevronRight className="size-4" />
                </Button>
                {onPick ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-8"
                    aria-label={t('common.dateField.nextYear')}
                    onClick={() => setFirst(shiftMonth(first, 12))}
                  >
                    <ChevronsRight className="size-4" />
                  </Button>
                ) : null}
              </span>
            ) : (
              <span className="size-8" />
            )}
          </div>
          <div className="grid grid-cols-7 gap-y-1">
            {WEEKDAYS.map((day) => (
              <span
                key={day}
                className="flex h-7 items-center justify-center text-xs text-muted-foreground"
              >
                {t(`attendance.weekdays.${day}`)}
              </span>
            ))}
            {monthCells(month).map((day, i) => {
              if (!day) return <span key={`empty-${i}`} />;
              const isStart = day === start;
              const isEnd = day === end;
              const inRange = Boolean(start) && day >= start && day <= end;
              const isEdge = isStart || isEnd;
              const blocked = Boolean((min && day < min) || (max && day > max));
              return (
                <div
                  key={day}
                  className={cn(
                    inRange && start !== end && 'bg-foreground/10',
                    isStart && 'rounded-l-md',
                    isEnd && 'rounded-r-md',
                  )}
                >
                  <button
                    type="button"
                    data-day={day}
                    tabIndex={day === focusDay ? 0 : -1}
                    aria-label={formatDateAbsolute(day)}
                    aria-pressed={inRange}
                    aria-current={day === today ? 'date' : undefined}
                    aria-disabled={blocked || undefined}
                    onClick={() => {
                      if (blocked) return;
                      if (onPick) onPick(day);
                      else onChange?.(nextRange(value, day));
                    }}
                    onMouseEnter={() => setHovered(day)}
                    onFocus={() => setHovered(day)}
                    onKeyDown={(event) => onKeyDown(event, day)}
                    className={cn(
                      'flex size-9 cursor-pointer items-center justify-center rounded-md text-sm tabular-nums transition-colors',
                      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                      isEdge
                        ? 'bg-foreground font-semibold text-background'
                        : blocked
                          ? 'cursor-not-allowed text-muted-foreground/50'
                          : 'hover:bg-foreground/10',
                      day === today && !isEdge && 'font-semibold ring-1 ring-inset ring-border',
                    )}
                  >
                    {Number(day.slice(8))}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
