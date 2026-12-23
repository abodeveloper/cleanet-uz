import { ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { HintedLabel } from '@/components/common/HintedLabel';
import { useTranslation } from '@/i18n';
import { formatMoney } from '@/lib/utils';
import { useMyPayPeriod, useMyPayrollSummary } from '@/modules/payroll';
import { MyStatsHeading } from './MyStatsHeading';

/** Operator haqi bitta kartada: jami va nimadan yig'ilgani (maket, 2026-12-23). */
export function MyPayLine() {
  const { t } = useTranslation();
  const { range } = useMyPayPeriod();
  const { data } = useMyPayrollSummary(range?.from ?? '', range?.to ?? '');
  return (
    <section className="space-y-3">
      <MyStatsHeading title={t('myLeads.pay.title')} />
      <Link
        to="/my-account"
        className="flex items-center gap-3 rounded-xl bg-card px-4 py-3.5 shadow-[var(--shadow-card)] transition-colors hover:bg-muted/40 sm:px-5"
      >
        <span className="min-w-0 flex-1">
          <span className="block text-[13px] text-muted-foreground">
            <HintedLabel label={t('dashboard.myStats.estEarnings')} hint={t('dashboard.myStatsHints.estEarnings')} />
          </span>
          <span className="block text-xl font-bold leading-snug tabular-nums">{data ? formatMoney(data.earned) : '—'}</span>
          {data ? (
            <span className="mt-0.5 block break-words text-sm leading-snug text-muted-foreground">
              {t('myLeads.pay.parts', { base: formatMoney(data.baseAmount), work: formatMoney(data.variableAmount) })}{' '}
              {t('dashboard.myStats.estHint')}.
            </span>
          ) : null}
        </span>
        <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      </Link>
    </section>
  );
}
