import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Coins,
  Gift,
  Scale,
  TriangleAlert,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import {
  PageHeader,
  LoadingState
} from '@/components/common';
import {
  DateRangeFilter,
  type DateRangeValue,
} from '@/components/common/DateRangeFilter';
import { FinanceSummaryCard } from '@/pages/finance/FinanceSummaryCard';
import {
  WorkerSourceOrders,
  WorkerServiceBreakdown,
} from '@/components/reports';
import { PenaltyPeriodGroups } from '@/components/payroll/PenaltyPeriodGroups';
import {
  useMyBaseRateHistory,
  useMyCompensationPlan,
  useMyPayBreakdown,
} from '@/modules/payroll';
import { useMyWorkforceDetail } from '@/modules/reports';
import {
  useMyLiabilitiesSummary,
  useMyWaiversPendingCount,
} from '@/modules/payments';
import { Button } from '@/components/ui/button';
import { formatMoney } from '@/lib/utils';
import { useTranslation } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { CompensationPlanCard } from './CompensationPlanCard';
import { toDateLocalValue } from '@/lib/format-date';

/**
 * Ish haqim — faqat «shu davrda qancha hisoblandi».
 * Qoldiq / avans / to‘lov → Hisobim (aralashtirilmaydi).
 */
export function MyPayPage() {
  const { t } = useTranslation();
  const { roles } = useLabels();
  const [range, setRange] = useState<DateRangeValue>({
    period: 'thisMonth',
    dateFrom: '',
    dateTo: ''});

  const workforce = useMyWorkforceDetail(range);
  const planQ = useMyCompensationPlan();
  // Xodim o'z tarifi QACHON va NIMADAN NIMAGA o'zgarganini ko'rsin —
  // ilgari bu javob faqat rahbarning tahrir oynasida bor edi.
  const myRates = useMyBaseRateHistory();

  // Serverga kalendar kuni ketadi; chegarani biznes mintaqasida server
  // hisoblaydi. Xom `slice(0, 10)` UTC sanasini olardi va davr boshini bir
  // kun orqaga surardi (31-avgust 19:00Z = 1-sentabr 00:00 Toshkent).
  const fromIso = toDateLocalValue(workforce.data?.from);
  const toIso = toDateLocalValue(workforce.data?.to);
  const fallback = useMyPayBreakdown(
    fromIso,
    toIso,
    !!fromIso && !!toIso && !workforce.data?.payBreakdown,
  );

  const data = workforce.data;
  const pay = data?.payBreakdown ?? fallback.data;
  const plan = planQ.data;
  const c = pay?.composition;

  const earned = Number(c?.earned ?? data?.earned ?? 0);
  const base = Number(c?.baseAmount ?? data?.baseAmount ?? 0);
  const variable = Number(c?.variableAmount ?? data?.variableAmount ?? 0);
  const bonus = Number(c?.payrollBonus ?? data?.bonusAmount ?? 0);
  const penalty = Number(c?.rewashPenalty ?? data?.penaltyAmount ?? 0);

  const penaltyLines = penalty > 0 ? (pay?.penaltyLines ?? []) : [];
  const workerRole = pay?.role ?? data?.role;
  const showLiabilities =
    workerRole === 'driver' || workerRole === 'on_site_washer';
  // Menejer pul/kechish oqimiga aralashmaydi — faqat o‘z ish haqi/jarimasi.
  const summaryQ = useMyLiabilitiesSummary(showLiabilities);
  const pendingWaiversQ = useMyWaiversPendingCount(showLiabilities);
  const openLiabilityTotal = summaryQ.data?.openTotal ?? 0;
  const pendingWaiverCount = pendingWaiversQ.data ?? 0;
  const showWaiverCta =
    showLiabilities && (openLiabilityTotal > 0 || pendingWaiverCount > 0);

  const baseHint = pay
    ? pay.base.wageType === 'daily'
      ? t('payBreakdown.baseDailyHint', {
          rate: formatMoney(pay.base.dailyRate),
          days: pay.base.workDays})
      : t('payBreakdown.baseMonthlyHint', {
          monthly: formatMoney(pay.base.baseMonthly),
          periodDays: pay.base.periodDays,
          daysInMonth: pay.base.daysInMonth})
    : undefined;

  const loading =
    workforce.isLoading ||
    !data ||
    (!pay && (fallback.isLoading || !fromIso));

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('nav.myPay')}
        description={t('myPay.description')}
        icon={Wallet}
        action={
          <DateRangeFilter value={range} onChange={setRange} variant="solid" />
        }
      />
{loading ? (
        <LoadingState />
      ) : (
        <div className="space-y-6">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <FinanceSummaryCard
              icon={Wallet}
              label={t('myPay.earnedTitle')}
              value={formatMoney(earned)}
              tone="green"
              hint={t('myPay.earnedHint')}
            />
            <FinanceSummaryCard
              icon={Coins}
              label={t('payBreakdown.base')}
              value={formatMoney(base)}
              tone="blue"
              hint={baseHint}
            />
            <FinanceSummaryCard
              icon={TrendingUp}
              label={t('payBreakdown.variable')}
              value={formatMoney(variable)}
              tone="teal"
              hint={t('payBreakdown.variableHint')}
            />
            {/* Jarima kartasi faqat SUMMASI bo'lganda — ya'ni eski,
                ish haqidan ushlangan davrlarda. Yangi davrlarda jarima
                hisobdan ayiriladi va bu sahifaga kirmaydi; nol turgan
                karta «jarima yo'q» deb yolg'on ko'rsatardi. */}
            {penalty > 0 ? (
              <FinanceSummaryCard
                icon={TriangleAlert}
                label={t('payBreakdown.rewashPenalty')}
                value={`−${formatMoney(penalty)}`}
                tone="red"
                hint={
                  pay?.rewashPenaltyMode
                    ? t('payBreakdown.rewashPenaltyHint', {
                        mode: t(
                          `payrollSettings.rewashModes.${pay.rewashPenaltyMode}`,
                        ),
                        amount: formatMoney(pay.rewashPenaltyFixed ?? 0),
                        count: pay.rewashCount ?? '0'})
                    : t('myPay.penaltyHint')
                }
              />
            ) : (
              <FinanceSummaryCard
                icon={Gift}
                label={t('payBreakdown.payrollBonus')}
                value={formatMoney(bonus)}
                tone={bonus > 0 ? 'green' : 'default'}
                hint={t('payBreakdown.payrollBonusHint')}
              />
            )}
          </div>

          <p className="text-xs text-muted-foreground">
            {penalty > 0 ? t('myPay.formulaRewash') : t('myPay.formula')}
          </p>

          <CompensationPlanCard
            plan={plan}
            baseRates={myRates.data?.rates}
            roleLabel={
              data.role ? (roles[data.role] ?? data.role) : undefined
            }
          />

          <WorkerServiceBreakdown
            rows={data.serviceBreakdown ?? []}
            workerId="me"
            range={range}
            linkOrders
          />

          <WorkerSourceOrders
            totalEarned={
              data.sourceOrders?.totalEarned ?? String(variable)
            }
            orders={data.sourceOrders?.orders ?? []}
            linkOrders
            workerId="me"
            range={range}
          />

          {penaltyLines.length > 0 ? (
            <PenaltyPeriodGroups lines={penaltyLines} variant="table" />
          ) : null}

          {showWaiverCta ? (
            <div className="flex flex-col gap-3 rounded-xl border border-amber-200/80 bg-amber-50/90 px-4 py-3 sm:flex-row sm:items-center sm:justify-between dark:border-amber-800/50 dark:bg-amber-950/35">
              <div className="flex min-w-0 items-start gap-3">
                <Scale className="mt-0.5 size-4 shrink-0 text-amber-700 dark:text-amber-300" />
                <div className="min-w-0 space-y-0.5">
                  <p className="text-sm font-medium text-amber-950 dark:text-amber-100">
                    {t('myPay.waiversCtaTitle')}
                  </p>
                  <p className="text-xs text-amber-800/90 dark:text-amber-200/85">
                    {openLiabilityTotal > 0
                      ? t('myPay.waiversCtaBodyLiability', {
                          amount: formatMoney(openLiabilityTotal),
                        })
                      : t('myPay.waiversCtaBodyPending', {
                          count: String(pendingWaiverCount),
                        })}
                  </p>
                </div>
              </div>
              <Button asChild size="sm" variant="outline" className="shrink-0">
                <Link to="/my-penalties">{t('myPay.waiversCtaOpen')}</Link>
              </Button>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
