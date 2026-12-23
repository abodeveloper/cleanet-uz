import { CalendarDays } from 'lucide-react';
import { dictFor, useFormatDate, useTranslation } from '@/i18n';
import { payPeriodLabel, useMyPayPeriod } from '@/modules/payroll';
import { SectionHeading } from './SectionHeading';

/**
 * «Mening statistikam» sarlavhasi — QAYSI DAVR ekanini aytadi.
 *
 * Davr korxonaning to'lov jadvalidan (`useMyPayPeriod`): haftada to'lansa —
 * to'lov haftasi, aks holda oy. Nom chapda, davr — yonidagi kichik belgida
 * («5–11 oktabr»): bitta qatorga «to'lov haftasi: 5 oktabr 2026 — 11 oktabr
 * 2026» deb yozilganda izoh sarlavhadan uzun bo'lib, yil ikki marta
 * takrorlanardi. Belgi nima ekani — `title` da (sichqoncha ustida).
 */
export function MyStatsHeading({ title }: { title?: string }) {
  const { t } = useTranslation();
  const { locale } = useFormatDate();
  const { period } = useMyPayPeriod();
  const months = dictFor(locale).date.months;
  return (
    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
      <SectionHeading>{title ?? t('dashboard.myStats.title')}</SectionHeading>
      {period ? (
        <span
          title={t(
            period.kind === 'week'
              ? 'dashboard.myStats.periodWeek'
              : 'dashboard.myStats.periodMonth',
          )}
          className="inline-flex items-center gap-1.5 rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground"
        >
          <CalendarDays className="size-3.5" strokeWidth={1.75} />
          {payPeriodLabel(period, months, locale === 'en')}
        </span>
      ) : null}
    </div>
  );
}
