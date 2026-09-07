import { Coins, Gift, Scale, TrendingUp, TriangleAlert, Wallet } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { Link, useRouter } from 'expo-router';
import {
  compensationPlanWorkItems,
  rewashApplicableForRole,
  useMyCompensationPlan,
  useMyPayBreakdown,
} from '@/modules/payroll';
import {
  useMyLiabilitiesSummary,
  useMyWaiversPendingCount,
} from '@/modules/payments';
import { useMyWorkforceDetail } from '@/modules/reports';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  FilterBar,
  Screen,
  ScreenHeader,
  SkeletonList,
  StatRow,
  Text,
} from '~/components/ui';
import { PenaltyGroups } from '~/features/payroll/PenaltyGroups';
import { useLabels, useTranslation } from '~/i18n';
import { formatMoney, formatNumber } from '~/lib/format';

/**
 * «Ish haqim» — faqat davrda hisoblangan summa va u qanday chiqqani.
 * Qoldiq/avans «Hisobim» da: ikkalasini aralashtirish xodimni chalg'itadi
 * (web'dagi bilan bir xil ajratish).
 */
export default function MyPayScreen() {
  const { t } = useTranslation();
  const labels = useLabels();
  // Ikki tayyor davr o'rniga to'liq oraliq — web'da ham shunday.
  // «O'tgan chorak» kabi savol telefonda ham tez-tez chiqadi.
  const [range, setRange] = useState({
    period: 'thisMonth',
    dateFrom: '',
    dateTo: '',
  });

  const workforce = useMyWorkforceDetail(range);
  const plan = useMyCompensationPlan();

  const data = workforce.data;

  /*
   * `payBreakdown` har doim ham kelmaydi (eski davrlar, ba'zi rollar).
   * Web u yo'q bo'lganda alohida endpointdan oladi — mobil buni
   * qilmagani uchun ekranda hamma narsa 0 bo'lib turardi.
   */
  const fromIso = data?.from ? `${String(data.from).slice(0, 10)}T00:00:00` : '';
  const toIso = data?.to ? `${String(data.to).slice(0, 10)}T23:59:59` : '';
  const fallback = useMyPayBreakdown(
    fromIso,
    toIso,
    Boolean(fromIso && toIso && !data?.payBreakdown),
  );

  const pay = data?.payBreakdown ?? fallback.data;
  const composition = pay?.composition;
  const earned = Number(composition?.earned ?? data?.earned ?? 0);
  const base = Number(composition?.baseAmount ?? data?.baseAmount ?? 0);
  const variable = Number(
    composition?.variableAmount ?? data?.variableAmount ?? 0,
  );
  const rewashPenalty = Number(
    composition?.rewashPenalty ?? data?.penaltyAmount ?? 0,
  );
  const bonus = Number(composition?.payrollBonus ?? data?.bonusAmount ?? 0);

  const penaltyLines = rewashApplicableForRole(
    pay?.role ?? data?.role,
    pay?.rewashApplicable,
  )
    ? (pay?.penaltyLines ?? [])
    : [];

  const workerRole = pay?.role ?? data?.role;
  const showLiabilities =
    workerRole === 'driver' ||
    workerRole === 'on_site_washer' ||
    workerRole === 'washer' ||
    workerRole === 'packager';
  const summary = useMyLiabilitiesSummary(showLiabilities);
  const pendingWaivers = useMyWaiversPendingCount(showLiabilities);
  const openLiabilityTotal = summary.data?.openTotal ?? 0;
  const pendingWaiverCount = pendingWaivers.data ?? 0;
  const showWaiverCta =
    showLiabilities && (openLiabilityTotal > 0 || pendingWaiverCount > 0);
  const router = useRouter();

  const services = (data?.serviceBreakdown ?? [])
    .filter((row) => Number(row.earned) > 0)
    .sort((a, b) => Number(b.earned) - Number(a.earned));
  const sourceOrders = data?.sourceOrders?.orders ?? [];

  return (
    <>
      <ScreenHeader title={t('nav.myPay')} />

      <Screen
        onRefresh={() => void workforce.refetch()}
        refreshing={workforce.isRefetching}
      >
        <FilterBar
          dateRange={range}
          onDateRangeChange={setRange}
          dateLabel={t('common.dateFilter.byDone')}
        />

        {workforce.isLoading || (!pay && fallback.isLoading) ? (
          <SkeletonList count={3} />
        ) : (
          <>
            <Card tone="primary">
              <Text variant="label" tone="muted">
                {t('myReports.earned')}
              </Text>
              <Text variant="display" tone="primary" adjustsFontSizeToFit numberOfLines={1}>
                {formatMoney(earned)}
              </Text>
              <Text variant="caption" tone="muted">
                {t('myReports.earnedHint')}
              </Text>
            </Card>

            <Card>
              <CardHeader title={t('myReports.sectionPay')} icon={Wallet} />
              <StatRow
                label={t('payBreakdown.base')}
                value={formatMoney(base)}
                icon={Coins}
              />
              <StatRow
                label={t('payBreakdown.variable')}
                value={`+ ${formatMoney(variable)}`}
                icon={TrendingUp}
                tone="success"
              />
              {rewashPenalty > 0 ? (
                <StatRow
                  label={t('payBreakdown.rewashPenalty')}
                  value={`− ${formatMoney(rewashPenalty)}`}
                  icon={TriangleAlert}
                  tone="destructive"
                />
              ) : null}
              {bonus > 0 ? (
                <StatRow
                  label={t('payBreakdown.payrollBonus')}
                  value={`+ ${formatMoney(bonus)}`}
                  icon={Gift}
                  tone="success"
                />
              ) : null}
              <View className="mt-2 border-t border-divider pt-2">
                <StatRow
                  label={t('common.fields.total')}
                  value={formatMoney(earned)}
                  tone="primary"
                />
              </View>
              <Text variant="caption" tone="muted">
                {t('myReports.payPeriodNote')}
              </Text>
            </Card>

            {plan.data ? (
              <Card>
                <CardHeader
                  title={t('myReports.sectionPay')}
                  subtitle={labels.roles[plan.data.workerRole] ?? undefined}
                />
                {compensationPlanWorkItems(plan.data, t).map((item) => (
                  <Text key={item.text} variant="body" className="py-1">
                    • {item.text}
                  </Text>
                ))}
                {(plan.data.serviceRates ?? []).length > 0 ? (
                  <View className="mt-2 border-t border-divider pt-2">
                    {(plan.data.serviceRates ?? []).map((rate) => (
                      <StatRow
                        key={rate.serviceId}
                        label={rate.serviceName}
                        value={`${formatMoney(rate.rate)} / ${
                          labels.serviceUnits[rate.unitType] ?? rate.unitType
                        }`}
                      />
                    ))}
                  </View>
                ) : null}
              </Card>
            ) : null}

            {services.length > 0 ? (
              <Card>
                <CardHeader title={t('myReports.sectionWork')} />
                {services.map((row) => (
                  <StatRow
                    key={row.serviceId}
                    label={`${row.serviceName} · ${formatNumber(row.itemCount)}`}
                    value={formatMoney(row.earned)}
                  />
                ))}
              </Card>
            ) : null}

            {penaltyLines.length > 0 ? (
              <PenaltyGroups lines={penaltyLines} />
            ) : null}

            {showWaiverCta ? (
              <Card tone="warning">
                <CardHeader
                  title={t('myPay.waiversCtaTitle')}
                  icon={Scale}
                  iconTone="warning"
                />
                <Text variant="caption" tone="muted" className="mb-3">
                  {openLiabilityTotal > 0
                    ? t('myPay.waiversCtaBodyLiability', {
                        amount: formatMoney(openLiabilityTotal),
                      })
                    : t('myPay.waiversCtaBodyPending', {
                        count: String(pendingWaiverCount),
                      })}
                </Text>
                <Button
                  label={t('myPay.waiversCtaOpen')}
                  variant="outline"
                  onPress={() => router.push('/my-penalties')}
                />
              </Card>
            ) : null}

            {sourceOrders.length > 0 ? (
              <Card>
                <CardHeader title={t('nav.orders')} />
                {sourceOrders.slice(0, 20).map((order) => (
                  <View
                    key={`${order.orderId}-${order.kind}`}
                    className="flex-row items-center justify-between gap-2 py-1.5"
                  >
                    <View className="flex-1 flex-row items-center gap-2">
                      <Text variant="body" tone="muted">
                        #{order.orderNumber}
                      </Text>
                      <Badge
                        label={
                          order.kind === 'service'
                            ? t('common.fields.service')
                            : t(`reports.workforce.src_${order.kind}`)
                        }
                      />
                    </View>
                    <Text variant="bodyStrong">{formatMoney(order.earned)}</Text>
                  </View>
                ))}
              </Card>
            ) : null}
          </>
        )}
      </Screen>
    </>
  );
}
