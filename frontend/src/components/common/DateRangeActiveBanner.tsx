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
        'flex items-center gap-3.5 rounded-xl border border-border/70 bg-card px-4 py-3.5',
        className,
      )}
    >
      <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
        <CalendarRange className="size-5" strokeWidth={1.75} />
      </div>

      <div className="min-w-0 flex-1 space-y-1.5">
        <p className="text-xs leading-none text-muted-foreground">
          {t('common.dateFilter.selectedRange')}
        </p>
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <span className="inline-flex items-center rounded-md bg-muted/80 px-2.5 py-1 text-xs font-medium text-foreground">
            {periodLabel}
          </span>
          <span
            className="hidden h-4 w-px bg-border sm:block"
            aria-hidden
          />
          <span className="tabular-nums text-sm font-medium leading-none tracking-tight text-foreground">
            {rangeText}
          </span>
        </div>
      </div>

      {onClear && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-9 shrink-0 gap-1.5 rounded-lg border-border/80 bg-transparent px-3 text-sm text-muted-foreground hover:border-border hover:bg-muted/60 hover:text-foreground"
          onClick={onClear}
        >
          <X className="size-3.5 opacity-70" />
          {t('common.dateFilter.clear')}
        </Button>
      )}
    </div>
  );
}
