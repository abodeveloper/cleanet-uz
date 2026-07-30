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
import type { RoleScorecard } from '@/modules/reports';
import { formatMoney, formatNumber } from '@/lib/utils';
import { useTranslation } from '@/i18n';

export function WorkerScorecard({
  scorecard,
  onRewashClick,
  onTopRewashClick,
}: {
  scorecard: RoleScorecard;
  onRewashClick?: () => void;
  onTopRewashClick?: (serviceId: string) => void;
}) {
  const { t } = useTranslation();
  const sc = scorecard;

  if (sc.kind === 'washer' || sc.kind === 'packager') {
    return (
      <div className="space-y-3">
        <SectionHeading>{t('reports.workforce.scorecard')}</SectionHeading>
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
            sub={t('reports.workforce.activeDaysSub', {
              count: sc.activeDays,
            })}
            hint={t('reports.workforce.hintItemsParticipated')}
          />
          <MetricCard
            label={t('reports.workforce.rewash')}
            value={`${sc.rewashRate}%`}
            icon={ShieldAlert}
            tone="violet"
            sub={t('reports.workforce.returnedCount', {
              count: sc.itemsReturned,
            })}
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
            sub={t('reports.workforce.activeDaysSub', { count: sc.activeDays })}
          />
          <MetricCard
            label={t('reports.workforce.measureSqm')}
            value={formatNumber(sc.measureSqm)}
            icon={TrendingUp}
            tone="green"
            sub={
              sc.avgSqmPerDay
                ? t('myReports.avgPerDaySub', { value: sc.avgSqmPerDay })
                : undefined
            }
            hint={t('reports.workforce.hintMeasureSqm')}
          />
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
        <SectionHeading>{t('reports.workforce.scorecard')}</SectionHeading>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <MetricCard
            label={t('reports.orders.created')}
            value={sc.ordersCreated}
            icon={ShoppingBag}
            tone="blue"
            sub={t('reports.workforce.cancelledSub', {
              count: sc.ordersCancelled,
            })}
          />
          <MetricCard
            label={t('reports.workforce.cancelRate')}
            value={`${sc.cancelRate}%`}
            icon={Receipt}
            tone="violet"
          />
          <MetricCard
            label={t('reports.workforce.revenueGenerated')}
            value={formatMoney(sc.revenue)}
            icon={TrendingUp}
            tone="green"
          />
          <MetricCard
            label={t('reports.kpi.avgCheck')}
            value={formatMoney(sc.avgCheck)}
            icon={Receipt}
            tone="teal"
          />
          <MetricCard
            label={t('reports.customers.conversion')}
            value={
              sc.conversionRate != null
                ? `${sc.conversionRate}%`
                : t('reports.hints.na')
            }
            icon={PhoneCall}
            tone="violet"
            sub={t('reports.customers.conversionSub', {
              converted: sc.conversions,
              total: sc.followUps,
            })}
          />
          <MetricCard
            label={t('reports.workforce.avgPerDayLabel')}
            value={sc.avgPerDay}
            icon={CalendarDays}
            tone="blue"
            sub={t('reports.workforce.activeDaysSub', { count: sc.activeDays })}
          />
        </div>
      </div>
    );
  }

  if (sc.kind === 'cashier') {
    return (
      <div className="space-y-3">
        <SectionHeading>{t('reports.workforce.scorecard')}</SectionHeading>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <MetricCard
            label={t('reports.workforce.paymentsRecorded')}
            value={sc.paymentsRecorded}
            icon={Receipt}
            tone="blue"
          />
          <MetricCard
            label={t('reports.workforce.amount')}
            value={formatMoney(sc.amount)}
            icon={Wallet}
            tone="green"
          />
          <MetricCard
            label={t('reports.workforce.confirmed')}
            value={sc.confirmed}
            icon={PhoneCall}
            tone="teal"
            sub={formatMoney(sc.confirmedAmount)}
          />
          <MetricCard
            label={t('reports.workforce.byMethodCash')}
            value={formatMoney(sc.byMethod.cash)}
            icon={Wallet}
            tone="violet"
            sub={`${t('reports.workforce.byMethodClick')}: ${formatMoney(sc.byMethod.click)} · ${t('reports.workforce.byMethodTerminal')}: ${formatMoney(sc.byMethod.terminal)}`}
          />
        </div>
      </div>
    );
  }

  if (sc.kind === 'driver') {
    return (
      <div className="space-y-3">
        <SectionHeading>{t('reports.workforce.scorecard')}</SectionHeading>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <MetricCard
            label={t('dashboard.myStats.pickups')}
            value={sc.pickups}
            icon={Package}
            tone="blue"
            sub={
              sc.pickupOnTimeRate != null
                ? t('reports.workforce.pickupOnTimeSub', {
                    rate: sc.pickupOnTimeRate,
                  })
                : undefined
            }
          />
          <MetricCard
            label={t('dashboard.myStats.deliveries')}
            value={sc.deliveries}
            icon={Truck}
            tone="teal"
          />
          <MetricCard
            label={t('reports.orders.onTimeRate')}
            value={
              sc.onTimeRate != null ? `${sc.onTimeRate}%` : t('reports.hints.na')
            }
            icon={Timer}
            tone="green"
            hint={t('reports.hints.onTimeRate')}
          />
          <MetricCard
            label={t('reports.workforce.revenueDelivered')}
            value={formatMoney(sc.revenueDelivered)}
            icon={TrendingUp}
            tone="violet"
          />
          <MetricCard
            label={t('reports.workforce.cashCollected')}
            value={formatMoney(sc.cashCollected)}
            icon={Wallet}
            tone="green"
            sub={t('reports.workforce.cashPaymentsSub', {
              count: sc.cashPayments,
            })}
          />
          <MetricCard
            label={t('reports.workforce.compareTrips')}
            value={sc.pickups + sc.deliveries}
            icon={Truck}
            tone="blue"
            hint={t('reports.workforce.compareTripsSub')}
            sub={
              sc.activeDays != null
                ? t('reports.workforce.activeDaysSub', {
                    count: sc.activeDays,
                  })
                : undefined
            }
          />
        </div>
      </div>
    );
  }

  return null;
}
