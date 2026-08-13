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
  const showRangeHint =
    isActive && value.period !== 'custom' && !!rangeText;

  return (
    <div className="w-full min-w-0 sm:w-auto">
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant={isSolid ? 'outline' : 'ghost'}
          className={cn(
            'h-10 w-full justify-start gap-2 font-normal transition-colors',
            'focus-visible:ring-2 focus-visible:ring-ring/40',
            isSolid
              ? 'px-2.5 sm:w-auto'
              : cn(
                  'rounded-md bg-muted/80 px-3 text-sm hover:bg-muted focus:bg-card dark:bg-muted',
                  'sm:w-auto',
                ),
            !isActive && 'text-muted-foreground',
          )}
          title={
            showRangeHint
              ? `${label}: ${rangeText}`
              : (rangeText ?? fieldLabel ?? label)
          }
        >
          {isSolid ? (
            <span
              className={cn(
                'flex size-6 shrink-0 items-center justify-center rounded-md',
                isActive
                  ? 'bg-primary/10 text-primary'
                  : 'bg-muted text-muted-foreground',
              )}
            >
              <CalendarDays className="size-3.5" strokeWidth={2} />
            </span>
          ) : (
            <CalendarDays
              className="size-4 shrink-0 text-muted-foreground"
              strokeWidth={2}
            />
          )}
          {showRangeHint ? (
            <span className="flex min-w-0 flex-1 items-center gap-2">
              <span
                className={cn(
                  'min-w-0 truncate rounded-md px-1.5 py-0.5 text-xs font-medium',
                  isSolid
                    ? 'bg-muted/80 text-foreground'
                    : 'bg-background/60 text-foreground',
                )}
              >
                {label}
              </span>
              <span
                className="h-3.5 w-px shrink-0 bg-border"
                aria-hidden
              />
              <span className="shrink-0 tabular-nums text-sm font-medium tracking-tight text-foreground">
                {rangeText}
              </span>
            </span>
          ) : (
            <span
              className={cn(
                'min-w-0 flex-1 truncate text-left text-sm',
                isSolid && 'font-medium',
              )}
            >
              {label}
            </span>
          )}
          <ChevronDown
            className={cn(
              'size-3.5 shrink-0 text-muted-foreground/80 transition-transform duration-200',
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
