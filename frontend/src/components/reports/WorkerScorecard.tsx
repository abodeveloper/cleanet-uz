import type { ReactNode } from 'react';
import {
  CalendarDays,
  Package,
  PhoneCall,
  Receipt,
  ShoppingBag,
  Timer,
  TrendingUp,
  Truck,
  Wallet,
  ShieldAlert,
  Scale,
  Boxes,
} from 'lucide-react';
import { MetricCard, SectionHeading, WorkCountShareValue } from '@/pages/dashboard/_components';
import { GrowthPill } from '@/components/charts';
import type { RoleScorecard } from '@/modules/reports';
import { formatMoney, formatNumber } from '@/lib/utils';
import { useManagerAccess } from '@/lib/use-manager-access';
import { useTranslation } from '@/i18n';

/** Oldingi davrga nisbatan o‘sish — WorkforceDetail growth maydonlari. */
export type WorkerScorecardGrowth = {
  workCountGrowth?: number | null;
  totalMeasureGrowth?: number | null;
  activeDaysGrowth?: number | null;
  avgPerDayGrowth?: number | null;
  rewashRateGrowth?: number | null;
  pickupCountGrowth?: number | null;
  deliveryCountGrowth?: number | null;
  ordersCreatedGrowth?: number | null;
  revenueGrowth?: number | null;
  conversionRateGrowth?: number | null;
  cancelRateGrowth?: number | null;
  cashCollectedGrowth?: number | null;
  onTimeRateGrowth?: number | null;
  tripsGrowth?: number | null;
};

function withGrowth(
  text: ReactNode | undefined,
  growth: number | null | undefined,
  invert?: boolean,
): ReactNode | undefined {
  if (growth == null && (text == null || text === '')) return text;
  if (growth == null) return text;
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
      {text != null && text !== '' ? <span>{text}</span> : null}
      <GrowthPill value={growth} invert={invert} />
    </div>
  );
}

export function WorkerScorecard({
  scorecard,
  growth,
  onRewashClick,
  onTopRewashClick,
  compare,
}: {
  scorecard: RoleScorecard;
  growth?: WorkerScorecardGrowth;
  onRewashClick?: () => void;
  onTopRewashClick?: (serviceId: string) => void;
  /**
   * Foizlar qaysi oraliqqa nisbatan («28–30 sentabr») — sarlavha yonida,
   * foizlarning o'zi turgan joyda. Ilgari sahifa tepasida uzun jumla edi.
   */
  compare?: string | null;
}) {
  const { t } = useTranslation();
  const { companyMoney } = useManagerAccess();
  const sc = scorecard;
  const g = growth ?? {};

  if (sc.kind === 'washer' || sc.kind === 'packager') {
    return (
      <div className="space-y-3">
        <ScorecardHeading compare={compare} />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <MetricCard
            label={
              sc.kind === 'washer'
                ? t('reports.workforce.itemsParticipatedWasher')
                : t('reports.workforce.itemsParticipatedPackager')
            }
            value={
              <WorkCountShareValue
                count={sc.itemsCounted}
                share={sc.workShare}
              />
            }
            icon={Package}
            tone="blue"
            sub={withGrowth(
              t('reports.workforce.activeDaysSub', { count: sc.activeDays }),
              g.workCountGrowth,
            )}
            hint={t('reports.workforce.hintItemsParticipated')}
          />
          <MetricCard
            label={t('reports.workforce.rewash')}
            value={`${sc.rewashRate}%`}
            icon={ShieldAlert}
            tone="violet"
            sub={withGrowth(
              t('reports.workforce.returnedCount', {
                count: sc.itemsReturned,
              }),
              g.rewashRateGrowth,
              true,
            )}
            hint={t('reports.workforce.hintRewash')}
            onClick={
              sc.itemsReturned > 0 && onRewashClick
                ? onRewashClick
                : undefined
            }
          />
          <MetricCard
            label={t('reports.workforce.avgPerDayLabel')}
            value={sc.avgPerDay}
            icon={CalendarDays}
            tone="teal"
            sub={withGrowth(
              t('reports.workforce.activeDaysSub', { count: sc.activeDays }),
              g.avgPerDayGrowth,
            )}
          />
          {Number(sc.measureSqm ?? 0) > 0 ? (
            <MetricCard
              label={t('reports.workforce.measureSqm')}
              value={formatNumber(sc.measureSqm)}
              icon={TrendingUp}
              tone="green"
              sub={withGrowth(
                sc.avgSqmPerDay
                  ? t('myReports.avgPerDaySub', { value: sc.avgSqmPerDay })
                  : undefined,
                g.totalMeasureGrowth,
              )}
              hint={t('reports.workforce.hintMeasureSqm')}
            />
          ) : null}
          {Number(sc.measureKg ?? 0) > 0 ? (
            <MetricCard
              label={t('reports.workforce.measureKg')}
              value={formatNumber(sc.measureKg)}
              icon={Scale}
              tone="green"
              sub={
                sc.avgKgPerDay
                  ? t('myReports.avgPerDaySub', { value: sc.avgKgPerDay })
                  : undefined
              }
              hint={t('reports.workforce.hintMeasureKg')}
            />
          ) : null}
          {Number(sc.measurePiece ?? 0) > 0 ? (
            <MetricCard
              label={t('reports.workforce.measurePiece')}
              value={formatNumber(sc.measurePiece ?? 0)}
              icon={Boxes}
              tone="blue"
              sub={
                sc.avgPiecePerDay
                  ? t('myReports.avgPerDaySub', { value: sc.avgPiecePerDay })
                  : undefined
              }
              hint={t('reports.workforce.hintMeasurePiece')}
            />
          ) : null}
          {sc.topWorkService ? (
            <MetricCard
              label={t('reports.workforce.topWorkService')}
              value={sc.topWorkService.serviceName}
              icon={Package}
              tone="amber"
              sub={t('reports.workforce.topWorkServiceSub', {
                count: sc.topWorkService.count,
              })}
              hint={t('reports.workforce.hintTopWorkService')}
            />
          ) : null}
          {sc.topRewashService ? (
            <MetricCard
              label={t('reports.workforce.topRewashService')}
              value={sc.topRewashService.serviceName}
              icon={ShieldAlert}
              tone="violet"
              sub={t('reports.workforce.topRewashServiceSub', {
                count: sc.topRewashService.count,
              })}
              hint={t('reports.workforce.hintTopRewashService')}
              onClick={
                onTopRewashClick && sc.topRewashService.serviceId
                  ? () => onTopRewashClick(sc.topRewashService!.serviceId)
                  : undefined
              }
            />
          ) : null}
          {sc.kind === 'packager' ? (
            <MetricCard
              label={t('reports.workforce.ordersStored')}
              value={sc.ordersStored}
              icon={Package}
              tone="blue"
              hint={t('reports.workforce.hintStored')}
              sub={t('reports.workforce.returnsInitiatedSub', {
                count: sc.returnsInitiated,
              })}
            />
          ) : (
            <MetricCard
              label={t('reports.workforce.itemsReturned')}
              value={sc.itemsReturned}
              icon={Package}
              tone="violet"
              hint={t('reports.workforce.hintRewash')}
            />
          )}
        </div>
      </div>
    );
  }

  if (sc.kind === 'operator') {
    return (
      <div className="space-y-3">
        <ScorecardHeading compare={compare} />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <MetricCard
            label={t('reports.orders.created')}
            value={sc.ordersCreated}
            icon={ShoppingBag}
            tone="blue"
            sub={withGrowth(
              t('reports.workforce.cancelledSub', {
                count: sc.ordersCancelled,
              }),
              g.ordersCreatedGrowth,
            )}
          />
          <MetricCard
            label={t('reports.workforce.cancelRate')}
            value={`${sc.cancelRate}%`}
            icon={Receipt}
            tone="violet"
            sub={withGrowth(undefined, g.cancelRateGrowth, true)}
          />
          {companyMoney ? (
            <MetricCard
              label={t('reports.workforce.revenueGenerated')}
              value={formatMoney(sc.revenue)}
              icon={TrendingUp}
              tone="green"
              sub={withGrowth(undefined, g.revenueGrowth)}
            />
          ) : null}
          {companyMoney ? (
            <MetricCard
              label={t('reports.kpi.avgCheck')}
              value={formatMoney(sc.avgCheck)}
              icon={Receipt}
              tone="teal"
            />
          ) : null}
          {/* Qo'ng'iroq jurnali yuritilmasa bu «—, 0/0» edi: ko'rsatkich emas. */}
          {sc.followUps > 0 ? (
            <MetricCard
              label={t('reports.customers.conversion')}
              value={
                sc.conversionRate != null
                  ? `${sc.conversionRate}%`
                  : t('reports.hints.na')
              }
              icon={PhoneCall}
              tone="violet"
              sub={withGrowth(
                t('reports.customers.conversionSub', {
                  converted: sc.conversions,
                  total: sc.followUps,
                }),
                g.conversionRateGrowth,
              )}
            />
          ) : null}
          <MetricCard
            label={t('reports.workforce.avgPerDayLabel')}
            value={sc.avgPerDay}
            icon={CalendarDays}
            tone="blue"
            sub={withGrowth(
              t('reports.workforce.activeDaysSub', { count: sc.activeDays }),
              g.avgPerDayGrowth,
            )}
          />
        </div>
      </div>
    );
  }

  if (sc.kind === 'cashier') {
    return (
      <div className="space-y-3">
        <ScorecardHeading compare={compare} />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <MetricCard
            label={t('reports.workforce.paymentsRecorded')}
            value={sc.paymentsRecorded}
            icon={Receipt}
            tone="blue"
          />
          {companyMoney ? (
            <MetricCard
              label={t('reports.workforce.amount')}
              value={formatMoney(sc.amount)}
              icon={Wallet}
              tone="green"
            />
          ) : null}
          <MetricCard
            label={t('reports.workforce.confirmed')}
            value={sc.confirmed}
            icon={PhoneCall}
            tone="teal"
            sub={companyMoney ? formatMoney(sc.confirmedAmount) : undefined}
          />
          {companyMoney ? (
            <MetricCard
              label={t('reports.workforce.byMethodCash')}
              value={formatMoney(sc.byMethod.cash)}
              icon={Wallet}
              tone="violet"
              sub={[
                `${t('reports.workforce.byMethodClick')}: ${formatMoney(sc.byMethod.click)}`,
                ...(Number(sc.byMethod.rahmat ?? 0) > 0
                  ? [`${t('payment.rahmat')}: ${formatMoney(sc.byMethod.rahmat!)}`]
                  : []),
              ].join(', ')}
            />
          ) : null}
        </div>
      </div>
    );
  }

  if (sc.kind === 'driver') {
    return (
      <div className="space-y-3">
        <ScorecardHeading compare={compare} />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <MetricCard
            label={t('dashboard.myStats.pickups')}
            value={sc.pickups}
            icon={Package}
            tone="blue"
            sub={withGrowth(
              sc.pickupOnTimeRate != null
                ? t('reports.workforce.pickupOnTimeSub', {
                    rate: sc.pickupOnTimeRate,
                  })
                : undefined,
              g.pickupCountGrowth,
            )}
          />
          <MetricCard
            label={t('dashboard.myStats.deliveries')}
            value={sc.deliveries}
            icon={Truck}
            tone="teal"
            sub={withGrowth(undefined, g.deliveryCountGrowth)}
          />
          <MetricCard
            label={t('reports.orders.onTimeRate')}
            value={
              sc.onTimeRate != null ? `${sc.onTimeRate}%` : t('reports.hints.na')
            }
            icon={Timer}
            tone="green"
            hint={t('reports.hints.onTimeRate')}
            sub={withGrowth(undefined, g.onTimeRateGrowth)}
          />
          {companyMoney ? (
            <MetricCard
              label={t('reports.workforce.revenueDelivered')}
              value={formatMoney(sc.revenueDelivered)}
              icon={TrendingUp}
              tone="violet"
            />
          ) : null}
          {companyMoney ? (
            <MetricCard
              label={t('reports.workforce.cashCollected')}
              value={formatMoney(sc.cashCollected)}
              icon={Wallet}
              tone="green"
              sub={withGrowth(
                t('reports.workforce.cashPaymentsSub', {
                  count: sc.cashPayments,
                }),
                g.cashCollectedGrowth,
              )}
            />
          ) : null}
          <MetricCard
            label={t('reports.workforce.compareTrips')}
            value={sc.pickups + sc.deliveries}
            icon={Truck}
            tone="blue"
            hint={t('reports.workforce.compareTripsSub')}
            sub={withGrowth(
              sc.activeDays != null
                ? t('reports.workforce.activeDaysSub', {
                    count: sc.activeDays,
                  })
                : undefined,
              g.tripsGrowth,
            )}
          />
        </div>
      </div>
    );
  }

  return null;
}

/** «Ish natijasi» + taqqoslash oralig'i (bo'lsa). */
function ScorecardHeading({ compare }: { compare?: string | null }) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
      <SectionHeading>{t('reports.workforce.scorecard')}</SectionHeading>
      {compare ? (
        <span className="text-xs text-muted-foreground">
          {t('reports.workforce.compareWith', { range: compare })}
        </span>
      ) : null}
    </div>
  );
}
