import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { formatMonthYear } from '@/lib/format-date';
import { useTranslation, useFormatDate } from '@/i18n';
import { PERIOD_ALL, shiftMonth } from '@/modules/payroll';

/**
 * Davr tanlagichi — «‹ Sentabr 2026 › | Hammasi». «Xodim hisoblari»
 * ro'yxatida ham, xodim sahifasida ham AYNAN shu komponent: bir xil davr bir
 * xil ko'rinsin. «Hammasi» — tizim ochilgandan beri.
 */
export function PeriodSwitcher({
  value,
  firstMonth,
  currentMonth,
  onChange,
  fetching,
}: {
  /** `YYYY-MM` yoki `all`. */
  value: string;
  firstMonth: string;
  currentMonth: string;
  onChange: (next: string) => void;
  fetching?: boolean;
}) {
  const { t } = useTranslation();
  const { locale } = useFormatDate();
  const isAll = value === PERIOD_ALL;
  // «Hammasi» dan oylarga qaytishda — joriy oy.
  const month = isAll ? currentMonth : value;
  const [y, m] = month.split('-').map(Number);

  return (
    // Telefonda tanlagich TO'LIQ kenglikda: oy nomi qat'iy 8.5rem bo'lganda
    // «Barcha oylar» bilan birga 320px ekrandan chiqib ketardi.
    <div className="flex w-full items-center gap-2 sm:w-auto">
      <div
        className={cn(
          'flex min-w-0 flex-1 items-center rounded-lg border border-border/70 sm:flex-none',
          isAll && 'opacity-60',
        )}
      >
        <Button
          variant="ghost"
          size="icon"
          className="size-9"
          aria-label={t('payroll.statement.prevMonth')}
          disabled={!isAll && month <= firstMonth}
          onClick={() => onChange(isAll ? currentMonth : shiftMonth(month, -1))}
        >
          <ChevronLeft className="size-4" />
        </Button>
        <button
          type="button"
          onClick={() => isAll && onChange(currentMonth)}
          className={cn(
            'min-w-0 flex-1 truncate px-1 text-center text-sm font-semibold sm:min-w-[8.5rem] sm:flex-none sm:px-0',
            fetching && 'opacity-60',
          )}
        >
          {formatMonthYear(y!, m! - 1, locale)}
        </button>
        <Button
          variant="ghost"
          size="icon"
          className="size-9"
          aria-label={t('payroll.statement.nextMonth')}
          disabled={!isAll && month >= currentMonth}
          onClick={() => onChange(isAll ? currentMonth : shiftMonth(month, 1))}
        >
          <ChevronRight className="size-4" />
        </Button>
      </div>
      <button
        type="button"
        title={t('payroll.accounts.period.allHint')}
        onClick={() => onChange(isAll ? currentMonth : PERIOD_ALL)}
        className={cn(
          'h-9 shrink-0 rounded-lg border px-3 text-sm font-medium transition-colors',
          isAll
            ? 'border-primary bg-primary text-primary-foreground'
            : 'border-border/70 text-muted-foreground hover:bg-muted/60 hover:text-foreground',
        )}
      >
        {t('payroll.accounts.period.all')}
      </button>
    </div>
  );
}
