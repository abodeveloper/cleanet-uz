import { useState } from 'react';
import { CalendarDays, Check } from 'lucide-react';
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
    // Oraliq sahifada alohida ko'rsatiladi — tugmada faqat preset nomi.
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

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          className={cn(
            'w-full justify-start gap-2 rounded-md px-4 font-normal transition-colors focus:ring-2 focus:ring-ring/40 sm:w-auto sm:min-w-[160px] sm:max-w-[320px]',
            variant === 'solid'
              ? 'border border-border bg-card shadow-[var(--shadow-card)] hover:bg-muted/40 dark:bg-card'
              : 'bg-muted/80 hover:bg-muted focus:bg-card dark:bg-muted',
            !isActive && 'text-muted-foreground',
          )}
          title={rangeText ?? fieldLabel}
        >
          <CalendarDays className="size-4 shrink-0" />
          <span className="truncate">{label}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-56 p-1">
        <button
          type="button"
          onClick={clear}
          className="flex w-full items-center justify-between rounded-sm px-2 py-2 text-sm hover:bg-accent"
        >
          {t('common.dateFilter.all')}
          {!isActive && <Check className="size-4" />}
        </button>
        {PRESETS.map((preset) => (
          <button
            key={preset}
            type="button"
            onClick={() => selectPreset(preset)}
            className="flex w-full items-center justify-between rounded-sm px-2 py-2 text-sm hover:bg-accent"
          >
            {t(`common.dateFilter.${preset}`)}
            {value.period === preset && <Check className="size-4" />}
          </button>
        ))}
        <button
          type="button"
          onClick={() => setCustomOpen((v) => !v)}
          className="flex w-full items-center justify-between rounded-sm px-2 py-2 text-sm hover:bg-accent"
        >
          {t('common.dateFilter.custom')}
          {value.period === 'custom' && <Check className="size-4" />}
        </button>

        {customOpen && (
          <div className="mt-1 space-y-2 border-t px-2 pt-2">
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
  );
}
