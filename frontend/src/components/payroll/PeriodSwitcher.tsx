import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { formatMonthYear } from '@/lib/format-date';
import { useTranslation, useFormatDate } from '@/i18n';
import {
  formatDayKeyRange,
  PERIOD_ALL,
  shiftMonth,
  type StatementPeriodView,
} from '@/modules/payroll';
import { dictFor, type Locale } from '@/i18n';

/**
 * Davr tanlagichi — «‹ Sentabr 2026 › | Hammasi». Korxona jadvali
 * HAFTALIK bo'lsa (`view.kind === 'week'`) — to'lov davri: «‹ 19–25
 * sentabr ›», qo'shni davrlar serverdan (`view.prev/next`). «Xodim hisoblari»
 * ro'yxatida ham, xodim sahifasida ham AYNAN shu komponent: bir xil davr bir
 * xil ko'rinsin. «Hammasi» — tizim ochilgandan beri.
 */
export function PeriodSwitcher({
  value,
  firstMonth,
  currentMonth,
  onChange,
  fetching,
  view,
}: {
  /** `YYYY-MM`, `all` yoki haftalik davr boshi. */
  value: string;
  firstMonth: string;
  currentMonth: string;
  onChange: (next: string) => void;
  fetching?: boolean;
  view?: StatementPeriodView | null;
}) {
  const { t } = useTranslation();
  const { locale } = useFormatDate();
  const isAll = value === PERIOD_ALL;
  if (view?.weekly && !(view.kind === 'month')) {
    return (
      <WeekSwitcher
        view={view}
        isAll={isAll}
        onChange={onChange}
        fetching={fetching}
        locale={locale}
      />
    );
  }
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
            'min-h-9 min-w-0 flex-1 break-words px-1 py-1 text-center text-sm font-semibold leading-tight sm:min-w-[8.5rem] sm:flex-none sm:px-0',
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

/** Haftalik TO'LOV DAVRI tanlagichi — «‹ 19–25 sentabr › | Hammasi». */
function WeekSwitcher({
  view,
  isAll,
  onChange,
  fetching,
  locale,
}: {
  view: StatementPeriodView;
  isAll: boolean;
  onChange: (next: string) => void;
  fetching?: boolean;
  locale: string;
}) {
  const { t } = useTranslation();
  const months = dictFor(locale as Locale).date.months;
  const label =
    !isAll && view.from
      ? formatDayKeyRange(view.from, view.to, months, locale === 'en')
      : t('payroll.statement.currentPeriod');
  return (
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
          aria-label={t('payroll.statement.prevPeriod')}
          disabled={!isAll && !view.prev}
          onClick={() => onChange(isAll ? view.current : view.prev!)}
        >
          <ChevronLeft className="size-4" />
        </Button>
        <button
          type="button"
          onClick={() => isAll && onChange(view.current)}
          className={cn(
            'min-h-9 min-w-0 flex-1 break-words px-1 py-1 text-center text-sm font-semibold leading-tight sm:min-w-[9.5rem] sm:flex-none sm:px-0',
            fetching && 'opacity-60',
          )}
        >
          {label}
        </button>
        <Button
          variant="ghost"
          size="icon"
          className="size-9"
          aria-label={t('payroll.statement.nextPeriod')}
          disabled={!isAll && !view.next}
          onClick={() => onChange(isAll ? view.current : view.next!)}
        >
          <ChevronRight className="size-4" />
        </Button>
      </div>
      <button
        type="button"
        title={t('payroll.accounts.period.allHint')}
        onClick={() => onChange(isAll ? view.current : PERIOD_ALL)}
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

