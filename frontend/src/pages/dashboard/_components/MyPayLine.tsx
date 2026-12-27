import { ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { HintedLabel } from '@/components/common/HintedLabel';
import { useTranslation } from '@/i18n';
import { formatMoney } from '@/lib/utils';
import { hasWorkPay, payPeriodLabel, useMyPayPeriod, useMyPayrollSummary } from '@/modules/payroll';
import { dictFor, useFormatDate } from '@/i18n';
import { useAuthStore } from '@/stores/auth-store';
import { HomeSection } from './HomeSection';

/** Operator, menejer va kassir haqi bitta kartada: jami va nimadan yig'ilgani (maket, 2026-12-23). */
export function MyPayLine() {
  const { t } = useTranslation();
  const { locale } = useFormatDate();
  const { period, range } = useMyPayPeriod();
  // Faqat asosiy maosh oladigan lavozimda «ish bo'yicha 0 so'm» deb yozilmaydi.
  const workPay = hasWorkPay(useAuthStore((s) => s.user?.role));
  const { data } = useMyPayrollSummary(range?.from ?? '', range?.to ?? '');
  return (
    <HomeSection
      title={t('myLeads.pay.title')}
      hint={period ? payPeriodLabel(period, dictFor(locale).date.months, locale === 'en') : null}
    >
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
              {workPay
                ? `${t('myLeads.pay.parts', { base: formatMoney(data.baseAmount), work: formatMoney(data.variableAmount) })} `
                : null}
              {t('dashboard.myStats.estHint')}.
            </span>
          ) : null}
        </span>
        <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      </Link>
    </HomeSection>
  );
}
