import { useState } from 'react';
import {
  CalendarDays,
  Coins,
  Gift,
  TriangleAlert,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { MetricCard, SectionHeading } from '@/pages/dashboard/_components';
import { GrowthPill } from '@/components/charts';
import { WorkerPayBreakdown } from '@/components/payroll/WorkerPayBreakdown';
import { WorkerScorecard } from '@/components/reports/WorkerScorecard';
import { WorkerProductivityCharts } from '@/components/reports/WorkerProductivityCharts';
import { WorkerSourceOrders } from '@/components/reports/WorkerSourceOrders';
import { WorkerServiceBreakdown } from '@/components/reports/WorkerServiceBreakdown';
import { WorkerRewashLines } from '@/components/reports/WorkerRewashLines';
import {
  WorkerWorkLinesDialog,
  type WorkLinesFilter,
} from '@/components/reports/WorkerWorkLinesDialog';
import { OperatorProductivityCharts } from '@/components/reports/OperatorProductivityCharts';
import { DriverProductivityCharts } from '@/components/reports/DriverProductivityCharts';
import type {
  DateRangeParams,
  WorkforceDetail,
} from '@/modules/reports';
import { formatMoney } from '@/lib/utils';
import { useTranslation, useFormatDate } from '@/i18n';
import { EmptyState } from '@/components/common';

/**
 * Xodim statistikasi — «Natijalarim → Statistika» va xodim kartasining «Natijalar» tabi uchun bir xil kontent.
 */
export function WorkerDetailStats({
  data,
  range,
  workerId,
  linkOrders = true,
  withPay = true,
}: {
  data: WorkforceDetail;
  range: DateRangeParams;
  /** Admin UUID yoki 'me'. */
  workerId: string | 'me';
  linkOrders?: boolean;
  /**
   * Pul bloklari (ish haqi va «qaysi buyurtmadan haq»). Xodimning o'z
   * «Natijalarim → Statistika» sahifasida YO'Q: pul «Hisobim» da, aks holda bir
   * xil raqam uch sahifada takrorlanardi. Rahbar ko'radigan xodim
   * sahifasida qoladi.
   */
  withPay?: boolean;
}) {
  const { t } = useTranslation();
  const { formatDateAbsolute } = useFormatDate();
  const [linesFilter, setLinesFilter] = useState<WorkLinesFilter>(null);

  // Sex ishi — ROL bo'yicha emas, KPI turi bo'yicha: menejer ham sexda
  // yuvadi/qadoqlaydi va backend unga sex KPI'sini qaytaradi.
  const isProduction =
    data.scorecard?.kind === 'washer' || data.scorecard?.kind === 'packager';
  const rewashVariant =
    data.role === 'on_site_washer' ? 'on_site' : 'workshop';
  const operatorScorecard =
    data.scorecard?.kind === 'operator' ? data.scorecard : null;
  const driverScorecard =
    data.scorecard?.kind === 'driver' ? data.scorecard : null;

  const growth = {
    workCountGrowth: data.workCountGrowth,
    totalMeasureGrowth: data.totalMeasureGrowth,
    activeDaysGrowth: data.activeDaysGrowth,
    avgPerDayGrowth: data.avgPerDayGrowth,
    rewashRateGrowth: data.rewashRateGrowth,
    pickupCountGrowth: data.pickupCountGrowth,
    deliveryCountGrowth: data.deliveryCountGrowth,
    ordersCreatedGrowth: data.ordersCreatedGrowth,
    revenueGrowth: data.revenueGrowth,
    conversionRateGrowth: data.conversionRateGrowth,
    cancelRateGrowth: data.cancelRateGrowth,
    cashCollectedGrowth: data.cashCollectedGrowth,
    onTimeRateGrowth: data.onTimeRateGrowth,
    tripsGrowth: data.tripsGrowth,
  };

  // Pul foizi faqat pul bloklari ko'rinsa hisobga olinadi — aks holda
  // kartochkalarda birorta foiz yo'q-u, «Taqqoslash: …» yozuvi turardi.
  const hasGrowth =
    (withPay && data.earnedGrowth != null) ||
    Object.values(growth).some((v) => v != null);

  // Foizlar qaysi oraliqqa nisbatan — qisqa («28–30 sentabr») va faqat
  // taqqoslash BOR bo'lsa, «Ish natijasi» sarlavhasi yonida. Ilgari
  // sahifa tepasida ikki oraliqni sanab o'tadigan uzun jumla turardi.
  const compare =
    hasGrowth && data.prevFrom && data.prevTo
      ? compactRange(formatDateAbsolute(data.prevFrom), formatDateAbsolute(data.prevTo))
      : null;
  // Davrda umuman ish bo'lmasa o'nta bo'sh blok o'rniga BITTA holat.
  // Faqat ishi kunlik grafikda sanaladigan rollarda (sex — ish yozuvlari,
  // haydovchi — safarlar): kassirning ishi to'lov, operatorniki qo'ng'iroq
  // ham — ularda kunlik son 0 bo'lsa ham statistika bo'sh emas.
  const idle =
    !withPay &&
    (isProduction || !!driverScorecard) &&
    (data.dailyTrend ?? []).every((d) => !(Number(d.count) > 0));
  if (idle) {
    return <EmptyState icon={CalendarDays} title={t('reports.workforce.noWorkInPeriod')} />;
  }

  return (
    <div className="space-y-8">

      {/* 1. Ish haqi */}
      {!withPay ? null : data.payBreakdown ? (
        <WorkerPayBreakdown
          data={data.payBreakdown}
          earnedGrowth={data.earnedGrowth}
          trailing={
            isProduction ? (
              <MetricCard
                label={t('reports.workforce.activeDays')}
                value={data.activeDays}
                icon={CalendarDays}
                tone="violet"
                sub={
                  data.activeDaysGrowth != null ? (
                    <GrowthPill value={data.activeDaysGrowth} />
                  ) : undefined
                }
              />
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-3">
          <SectionHeading>{t('payBreakdown.accrualTitle')}</SectionHeading>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            <MetricCard
              label={t('reports.workforce.pay')}
              value={formatMoney(data.earned)}
              icon={Wallet}
              tone="green"
              sub={
                data.earnedGrowth != null ? (
                  <GrowthPill value={data.earnedGrowth} />
                ) : undefined
              }
            />
            <MetricCard
              label={t('reports.workforce.base')}
              value={formatMoney(data.baseAmount)}
              icon={Coins}
              tone="blue"
            />
            <MetricCard
              label={t('reports.workforce.variable')}
              value={formatMoney(data.variableAmount)}
              icon={TrendingUp}
              tone="teal"
            />
            {Number(data.bonusAmount ?? 0) > 0 ? (
              <MetricCard
                label={t('payroll.summary.bonus')}
                value={formatMoney(data.bonusAmount ?? 0)}
                icon={Gift}
                tone="green"
              />
            ) : null}
            {Number(data.penaltyAmount ?? 0) > 0 ? (
              <MetricCard
                label={t('payroll.summary.penalty')}
                value={formatMoney(data.penaltyAmount ?? 0)}
                icon={TriangleAlert}
                tone="red"
              />
            ) : null}
            {isProduction ? (
              <MetricCard
                label={t('reports.workforce.activeDays')}
                value={data.activeDays}
                icon={CalendarDays}
                tone="violet"
                sub={
                  data.activeDaysGrowth != null ? (
                    <GrowthPill value={data.activeDaysGrowth} />
                  ) : undefined
                }
              />
            ) : null}
          </div>
        </div>
      )}

      {/* 2. Manba — qaysi buyurtmadan haq */}
      {withPay ? (
        <WorkerSourceOrders
          totalEarned={data.sourceOrders.totalEarned}
          orders={data.sourceOrders.orders}
          workerId={workerId}
          range={range}
          linkOrders={linkOrders}
        />
      ) : null}

      {/* 3. Ish natijasi */}
      <WorkerScorecard
        scorecard={data.scorecard}
        growth={growth}
        compare={compare}
        onRewashClick={() => setLinesFilter({ rewash: true })}
        onTopRewashClick={(serviceId) =>
          setLinesFilter({ rewash: true, serviceId })
        }
      />

      {/* 4. Xizmatlar — sex ishi; haydovchi/operatorda bo'sh bo'lsa chizilmaydi
          («Ma'lumot yo'q» bloki unga taalluqli bo'lmagan savolga javob edi). */}
      {isProduction || data.serviceBreakdown.length > 0 ? (
        <WorkerServiceBreakdown
          rows={data.serviceBreakdown}
          withPay={withPay}
          workerId={workerId}
          range={range}
          linkOrders={linkOrders}
        />
      ) : null}

      {/* 5. Kunlik / grafik */}
      {isProduction ? (
        <WorkerProductivityCharts
          dailyTrend={data.dailyTrend}
          dailyMeasureByService={data.dailyMeasureByService}
          dailySqmByService={data.dailySqmByService}
          rewashReasons={data.rewashReasons}
          showMeasures
          withPay={withPay}
          workerId={workerId}
          range={range}
          linkOrders={linkOrders}
        />
      ) : null}

      {operatorScorecard ? (
        <div className="space-y-3">
          <SectionHeading>{t('myReports.sectionWork')}</SectionHeading>
          <OperatorProductivityCharts
            dailyTrend={data.dailyTrend}
            scorecard={operatorScorecard}
            withPay={withPay}
            workerId={workerId}
            range={range}
            linkOrders={linkOrders}
          />
        </div>
      ) : null}

      {driverScorecard ? (
        <div className="space-y-3">
          <SectionHeading>{t('myReports.sectionWork')}</SectionHeading>
          <DriverProductivityCharts
            dailyTrend={data.dailyTrend}
            scorecard={driverScorecard}
            withPay={withPay}
            workerId={workerId}
            range={range}
            linkOrders={linkOrders}
          />
        </div>
      ) : null}

      {/* 6. Qayta yuvish */}
      {isProduction ? (
        <WorkerRewashLines
          workerId={workerId}
          range={range}
          variant={rewashVariant}
          linkOrders={linkOrders}
        />
      ) : null}

      <WorkerWorkLinesDialog
        open={!!linesFilter}
        onOpenChange={(open) => {
          if (!open) setLinesFilter(null);
        }}
        workerId={workerId}
        range={range}
        filter={linesFilter}
        rewashVariant={rewashVariant}
        linkOrders={linkOrders}
      />
    </div>
  );
}

/** «28 sentabr 2026» + «30 sentabr 2026» → «28–30 sentabr» (yil va oy takrorlanmaydi). */
function compactRange(from: string, to: string): string {
  const a = from.split(' ');
  const b = to.split(' ');
  if (a.length !== 3 || b.length !== 3) return `${from} — ${to}`;
  if (a[1] === b[1] && a[2] === b[2]) return `${a[0]}–${b[0]} ${b[1]}`;
  if (a[2] === b[2]) return `${a[0]} ${a[1]} – ${b[0]} ${b[1]}`;
  return `${from} — ${to}`;
}
