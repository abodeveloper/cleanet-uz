import * as React from 'react';
import { CalendarDays } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { RangeCalendar } from '@/components/ui/range-calendar';
import { TimeField } from '@/components/ui/time-field';
import { useTranslation } from '@/i18n';
import { businessTodayYmd, formatShortYmd } from '@/lib/resolve-date-range';
import { cn } from '@/lib/utils';

interface BaseProps {
  value: string;
  onChange: (value: string) => void;
  /** «Tozalash» chiqmaydi. */
  required?: boolean;
  id?: string;
  name?: string;
  disabled?: boolean;
  className?: string;
  onBlur?: () => void;
  'aria-label'?: string;
  'aria-describedby'?: string;
  'aria-invalid'?: React.AriaAttributes['aria-invalid'];
}

export interface DateFieldProps extends BaseProps {
  /** YYYY-MM-DD */
  min?: string;
  max?: string;
  /** Maydon paydo bo'lishi bilan kalendar ochiq tursin. */
  defaultOpen?: boolean;
}

/**
 * Bitta sana (YYYY-MM-DD). shadcn «Date Picker» tartibi: tugma va kalendar.
 * `<input type="date">` emas: oynasi telefon tilida, «20/12» yoki «12/20»
 * tartibi ham qurilmaga bog'liq edi.
 */
export const DateField = React.forwardRef<HTMLButtonElement, DateFieldProps>(
  function DateField(
    { value, onChange, required, min, max, defaultOpen = false, className, ...props },
    ref,
  ) {
    const { t } = useTranslation();
    const [open, setOpen] = React.useState(defaultOpen);
    const day = value.slice(0, 10);
    const today = businessTodayYmd();
    const todayAllowed = (!min || today >= min) && (!max || today <= max);
    const pick = (next: string) => {
      onChange(next);
      setOpen(false);
    };

    return (
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            {...props}
            ref={ref}
            type="button"
            className={cn(
              'flex h-10 w-full min-w-0 cursor-pointer items-center gap-2 rounded-md border border-input bg-card px-3 text-left text-base font-normal text-foreground transition-colors md:text-sm',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 disabled:cursor-not-allowed disabled:opacity-50',
              'aria-invalid:border-destructive dark:border-white/12 dark:bg-muted',
              className,
            )}
          >
            <CalendarDays className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            <span className={cn('min-w-0 truncate tabular-nums', !day && 'text-muted-foreground')}>
              {day ? formatShortYmd(day) : t('common.dateField.pick')}
            </span>
          </button>
        </PopoverTrigger>
        <PopoverContent
          align="start"
          collisionPadding={8}
          // Portal hodisalari React'da ota kartaga ham yetib boradi.
          onClick={(event) => event.stopPropagation()}
          className="max-h-(--radix-popover-content-available-height) w-auto overflow-y-auto border border-border p-3"
        >
          <RangeCalendar
            value={{ from: day, to: day }}
            onPick={pick}
            today={today}
            min={min}
            max={max}
          />
          {todayAllowed || (day && !required) ? (
            <div className="mt-2 flex justify-between border-t border-border pt-2">
              {todayAllowed ? (
                <Button type="button" variant="ghost" size="sm" onClick={() => pick(today)}>
                  {t('common.dateFilter.today')}
                </Button>
              ) : (
                <span />
              )}
              {day && !required ? (
                <Button type="button" variant="ghost" size="sm" onClick={() => pick('')}>
                  {t('common.dateFilter.clear')}
                </Button>
              ) : null}
            </div>
          ) : null}
        </PopoverContent>
      </Popover>
    );
  },
);

export interface DateTimeFieldProps extends BaseProps {
  /** Eng kech KUN (YYYY-MM-DD) — vaqtni server tekshiradi. */
  max?: string;
}

/**
 * Sana va vaqt (YYYY-MM-DDTHH:mm, biznes mintaqasida). Ikkalasi to'lmaguncha
 * qiymat bo'sh: taxminiy soat o'zimizdan qo'yilmaydi — operator sezmay
 * mijozga noto'g'ri vaqt aytardi. Nima yetishmayotgani maydon ostida yoziladi.
 */
export const DateTimeField = React.forwardRef<HTMLButtonElement, DateTimeFieldProps>(
  function DateTimeField(
    { value, onChange, required, className, disabled, onBlur, ...props },
    ref,
  ) {
    const { t } = useTranslation();
    const [draft, setDraft] = React.useState({ date: '', time: '' });
    const { date, time } = value
      ? { date: value.slice(0, 10), time: value.slice(11, 16) }
      : draft;
    const half = Boolean(date) !== Boolean(time);

    const set = (next: { date: string; time: string }) => {
      const full = next.date && next.time;
      setDraft(full ? { date: '', time: '' } : next);
      onChange(full ? `${next.date}T${next.time}` : '');
    };

    return (
      <div className={cn('w-full', className)}>
        <div className="flex flex-wrap gap-2">
          <DateField
            {...props}
            ref={ref}
            value={date}
            required={required}
            disabled={disabled}
            onBlur={onBlur}
            onChange={(next) => set(next ? { date: next, time } : { date: '', time: '' })}
            className="w-auto flex-1 basis-36"
          />
          <TimeField
            value={time}
            required={required}
            disabled={disabled}
            onBlur={onBlur}
            aria-label={t('common.dateField.time')}
            aria-invalid={half && !time ? true : undefined}
            onChange={(next) => set({ date, time: next })}
            className="w-28 shrink-0"
          />
        </div>
        {half ? (
          <p role="status" className="mt-1 text-xs font-normal text-destructive">
            {t(time ? 'common.dateField.needDate' : 'common.dateField.needTime')}
          </p>
        ) : null}
      </div>
    );
  },
);
