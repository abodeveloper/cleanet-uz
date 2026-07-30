import { useState } from 'react';
import { CalendarDays, Check, ChevronDown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import { useTranslation } from '@/i18n';
import {
  formatDateRangeBounds,
  resolveDateRangeBounds,
} from '@/lib/resolve-date-range';

export interface DateRangeValue {
  period: string;
  dateFrom: string;
  dateTo: string;
}

interface DateRangeFilterProps {
  value: DateRangeValue;
  onChange: (value: DateRangeValue) => void;
  /** Bo'sh holatda tugmada "Barchasi" chiqadi; label faqat tooltip uchun (masalan: "Yaratilgan sana"). */
  label?: string;
  /** 'muted' — ListToolbar (Card) ichida; 'solid' — sahifa foni ustida (oq/card). */
  variant?: 'muted' | 'solid';
}

const PRESETS = [
  'today',
  'yesterday',
  'last7',
  'last30',
  'thisWeek',
  'lastWeek',
  'thisMonth',
  'lastMonth',
  'thisYear',
] as const;

export function DateRangeFilter({
  value,
  onChange,
  label: fieldLabel,
  variant = 'muted',
}: DateRangeFilterProps) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [customOpen, setCustomOpen] = useState(value.period === 'custom');
  const [from, setFrom] = useState(value.dateFrom);
  const [to, setTo] = useState(value.dateTo);

  const bounds = resolveDateRangeBounds(value);
  const rangeText = bounds ? formatDateRangeBounds(bounds) : null;

  const label = (() => {
    if (!value.period) return t('common.dateFilter.all');
    if (value.period === 'custom' && rangeText) return rangeText;
    return t(`common.dateFilter.${value.period}`);
  })();

  const selectPreset = (period: string) => {
    onChange({ period, dateFrom: '', dateTo: '' });
    setCustomOpen(false);
    setOpen(false);
  };

  const clear = () => {
    onChange({ period: '', dateFrom: '', dateTo: '' });
    setFrom('');
    setTo('');
    setCustomOpen(false);
    setOpen(false);
  };

  const applyCustom = () => {
    if (!from || !to || from > to) return;
    onChange({ period: 'custom', dateFrom: from, dateTo: to });
    setOpen(false);
  };

  const isActive = Boolean(value.period);
  const isSolid = variant === 'solid';
  // solid: mobilda bir qator (davr · sanalar), desktoda 2 qator — Excel yonida tor joy.
  const showRangeHint =
    isSolid && isActive && value.period !== 'custom' && !!rangeText;

  return (
    <div className="w-full min-w-0 sm:w-auto">
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant={isSolid ? 'outline' : 'ghost'}
          className={cn(
            'w-full justify-start gap-2 font-normal transition-colors',
            'focus-visible:ring-2 focus-visible:ring-ring/40',
            isSolid
              ? cn(
                  'h-auto min-h-11 px-3 py-2.5',
                  'sm:min-h-10 sm:min-w-[9.5rem] sm:max-w-[15rem] sm:px-2.5 sm:py-1.5',
                )
              : cn(
                  'h-11 rounded-md bg-muted/80 px-4 text-sm hover:bg-muted focus:bg-card dark:bg-muted',
                  'sm:min-w-[10rem] sm:max-w-[14rem]',
                ),
            !isActive && 'text-muted-foreground',
          )}
          title={rangeText ?? fieldLabel}
        >
          {isSolid ? (
            <span
              className={cn(
                'flex size-7 shrink-0 items-center justify-center rounded-md sm:size-6',
                isActive
                  ? 'bg-primary/10 text-primary'
                  : 'bg-muted text-muted-foreground',
              )}
            >
              <CalendarDays className="size-4 sm:size-3.5" strokeWidth={2} />
            </span>
          ) : (
            <CalendarDays
              className="size-4 shrink-0 text-muted-foreground"
              strokeWidth={2}
            />
          )}
          {isSolid ? (
            <span className="flex min-w-0 flex-1 items-baseline gap-1.5 text-left sm:flex-col sm:items-start sm:gap-0">
              <span className="truncate text-sm font-medium leading-5 sm:text-xs sm:leading-4">
                {label}
              </span>
              {showRangeHint ? (
                <span className="truncate text-xs tabular-nums leading-5 text-muted-foreground sm:mt-px sm:text-[10px] sm:leading-3">
                  <span className="text-muted-foreground/50 sm:hidden">·</span>{' '}
                  {rangeText}
                </span>
              ) : null}
            </span>
          ) : (
            <span className="min-w-0 flex-1 truncate text-left text-sm">
              {label}
            </span>
          )}
          <ChevronDown
            className={cn(
              'size-4 shrink-0 text-muted-foreground/80 transition-transform duration-200 sm:size-3.5',
              open && 'rotate-180',
            )}
          />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={6}
        className="w-[min(calc(100vw-2rem),15rem)] p-1 sm:w-52"
      >
        <button
          type="button"
          onClick={clear}
          className="flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-sm hover:bg-accent"
        >
          {t('common.dateFilter.all')}
          {!isActive && <Check className="size-3.5 text-primary" />}
        </button>
        {PRESETS.map((preset) => (
          <button
            key={preset}
            type="button"
            onClick={() => selectPreset(preset)}
            className="flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-sm hover:bg-accent"
          >
            {t(`common.dateFilter.${preset}`)}
            {value.period === preset && (
              <Check className="size-3.5 text-primary" />
            )}
          </button>
        ))}
        <button
          type="button"
          onClick={() => setCustomOpen((v) => !v)}
          className="flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-sm hover:bg-accent"
        >
          {t('common.dateFilter.custom')}
          {value.period === 'custom' && (
            <Check className="size-3.5 text-primary" />
          )}
        </button>

        {customOpen && (
          <div className="mt-1 space-y-2 border-t border-border/70 px-2.5 pt-2">
            <label className="block text-xs text-muted-foreground">
              {t('common.dateFilter.from')}
              <Input
                type="date"
                value={from}
                max={to || undefined}
                onChange={(e) => setFrom(e.target.value)}
                className="mt-1 h-9"
              />
            </label>
            <label className="block text-xs text-muted-foreground">
              {t('common.dateFilter.to')}
              <Input
                type="date"
                value={to}
                min={from || undefined}
                onChange={(e) => setTo(e.target.value)}
                className="mt-1 h-9"
              />
            </label>
            <Button
              type="button"
              size="sm"
              className="w-full"
              disabled={!from || !to || from > to}
              onClick={applyCustom}
            >
              {t('common.dateFilter.apply')}
            </Button>
          </div>
        )}
      </PopoverContent>
    </Popover>
    </div>
  );
}
