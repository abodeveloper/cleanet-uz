import { CalendarRange, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useTranslation } from '@/i18n';
import type { DateRangeValue } from './DateRangeFilter';
import {
  formatDateRangeBounds,
  resolveDateRangeBounds,
} from '@/lib/resolve-date-range';

interface DateRangeActiveBannerProps {
  value: DateRangeValue;
  onClear?: () => void;
  className?: string;
}

/** Tanlangan sana oralig‘ini sahifada ko‘rsatadi (preset ro‘yxatida emas). */
export function DateRangeActiveBanner({
  value,
  onClear,
  className,
}: DateRangeActiveBannerProps) {
  const { t } = useTranslation();
  const bounds = resolveDateRangeBounds(value);
  if (!value.period || !bounds) return null;

  const rangeText = formatDateRangeBounds(bounds);
  const periodLabel =
    value.period === 'custom'
      ? t('common.dateFilter.custom')
      : t(`common.dateFilter.${value.period}`);

  return (
    <div
      className={cn(
        'flex items-center gap-3 rounded-xl border border-primary/15 bg-primary/6 px-3 py-2.5 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.6)]',
        className,
      )}
    >
      <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/12 text-primary ring-1 ring-primary/10">
        <CalendarRange className="size-4" strokeWidth={2} />
      </div>

      <div className="min-w-0 flex-1 space-y-1">
        <p className="text-xs text-muted-foreground">
          {t('common.dateFilter.selectedRange')}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center rounded-md bg-primary/12 px-2 py-0.5 text-xs font-semibold text-primary">
            {periodLabel}
          </span>
          <span
            className="hidden h-3.5 w-px bg-border sm:block"
            aria-hidden
          />
          <span className="tabular-nums text-sm font-medium tracking-tight text-foreground">
            {rangeText}
          </span>
        </div>
      </div>

      {onClear && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-8 shrink-0 gap-1.5 rounded-lg border-border/70 bg-background/90 px-2.5 text-muted-foreground shadow-none hover:border-destructive/30 hover:bg-destructive/5 hover:text-destructive"
          onClick={onClear}
        >
          <X className="size-3.5" />
          {t('common.dateFilter.clear')}
        </Button>
      )}
    </div>
  );
}
