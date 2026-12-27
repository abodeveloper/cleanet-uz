import { dictFor, useFormatDate, useTranslation } from '@/i18n';
import { formatMoney } from '@/lib/utils';
import { useTasksSummary } from '@/modules/orders';
import {
  formatQualityScore,
  formatRewashRateOneDecimal,
  formatWorkerMeasureBreakdown,
  formatWorkShareCount,
  payPeriodLabel,
  useMyPayPeriod,
  useMyPayrollSummary,
} from '@/modules/payroll';
import { FactStrip, type HomeFact } from './FactStrip';
import { HomeSection } from './HomeSection';
import { MyTodayCard } from './MyTodayCard';

const EMPTY = '—';

/**
 * «Natijangiz» — haydovchi, joyida yuvuvchi va tsex xodimida bitta karta: joriy
 * TO'LOV DAVRI (kalendar oy emas), rag'bat va qayta yuvish.
 */
export function MyResultSection({ kind }: { kind: 'driver' | 'onSite' | 'wash' | 'pack' | 'work' }) {
  const { t } = useTranslation();
  const { locale } = useFormatDate();
  const { period, range } = useMyPayPeriod();
  const { data } = useMyPayrollSummary(range?.from ?? '', range?.to ?? '');
  const tasks = useTasksSummary(kind !== 'work').data;
  const S = 'dashboard.myStats';
  const H = 'dashboard.myStatsHints';
  const rewash = data ? Number(data.rewashRate) : null;
  const units = { sqMeter: t('services.units.sqMeter'), piece: t('services.units.piece'), kg: t('services.units.kg') };
  const pay: HomeFact = {
    key: 'pay',
    label: t(`${S}.estEarnings`),
    hint: t(`${H}.estEarnings`),
    value: data ? formatMoney(data.earned) : EMPTY,
    sub: t(`${S}.estHint`),
  };
  const done = tasks ? t('linePage.status.pieces', { count: tasks.doneToday ?? 0 }) : EMPTY;
  const facts: HomeFact[] =
    kind === 'driver'
      ? [
          { key: 'pickups', label: t(`${S}.pickups`), hint: t(`${H}.pickups`), value: data?.pickupCount ?? EMPTY },
          { key: 'deliveries', label: t(`${S}.deliveries`), hint: t(`${H}.deliveries`), value: data?.deliveryCount ?? EMPTY },
          pay,
        ]
      : [
          ...(kind === 'onSite'
            ? [{ key: 'today', label: t('roleHome.onSite.doneToday'), value: done }]
            : kind === 'work'
              ? []
              : [
                  {
                    key: 'today',
                    label: t(kind === 'wash' ? 'dashboard.metric.washedToday' : 'dashboard.metric.packagedToday'),
                    hint: t(kind === 'wash' ? 'dashboard.metricHints.washedToday' : 'dashboard.metricHints.packagedToday'),
                    value: done,
                    sub: tasks ? t('workerHome.allTime', { count: tasks.doneItems ?? 0 }) : null,
                  },
                ]),
          pay,
          {
            key: 'work',
            label: t(`${S}.doneThisMonth`),
            hint: t(`${H}.doneThisMonth`),
            value: data ? formatWorkShareCount(data.workCount) : EMPTY,
            sub: data && Number(data.workCount) ? formatWorkerMeasureBreakdown(data, units) : null,
          },
          {
            key: 'quality',
            label: t(`${S}.quality`),
            hint: t(`${H}.quality`),
            value: data ? formatQualityScore(rewash) : EMPTY,
            sub: rewash === null ? null : t(`${S}.rewashRateSub`, { rate: formatRewashRateOneDecimal(rewash) }),
          },
        ];
  return (
    <HomeSection
      title={t('workerHome.result')}
      hint={period ? payPeriodLabel(period, dictFor(locale).date.months, locale === 'en') : null}
      link={{ to: '/my-account', label: t('nav.myAccount') }}
    >
      <FactStrip facts={facts}>
        <MyTodayCard bare />
      </FactStrip>
    </HomeSection>
  );
}
