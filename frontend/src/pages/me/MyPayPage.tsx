import { useState } from 'react';
import {
  Coins,
  Gift,
  TriangleAlert,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import {
  PageHeader,
  LoadingState,
  DateRangeActiveBanner,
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
  rewashApplicableForRole,
  useMyCompensationPlan,
  useMyPayBreakdown,
} from '@/modules/payroll';
import { useMyWorkforceDetail } from '@/modules/reports';
import { formatMoney } from '@/lib/utils';
import { useTranslation } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { CompensationPlanCard } from './CompensationPlanCard';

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
    dateTo: '',
  });

  const workforce = useMyWorkforceDetail(range);
  const planQ = useMyCompensationPlan();

  const fromIso = workforce.data?.from
    ? `${String(workforce.data.from).slice(0, 10)}T00:00:00`
    : '';
  const toIso = workforce.data?.to
    ? `${String(workforce.data.to).slice(0, 10)}T23:59:59`
    : '';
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

  const showRewash = rewashApplicableForRole(
    pay?.role ?? data?.role,
    pay?.rewashApplicable,
  );
  const penaltyLines = showRewash ? (pay?.penaltyLines ?? []) : [];

  const baseHint = pay
    ? pay.base.wageType === 'daily'
      ? t('payBreakdown.baseDailyHint', {
          rate: formatMoney(pay.base.dailyRate),
          days: pay.base.workDays,
        })
      : t('payBreakdown.baseMonthlyHint', {
          monthly: formatMoney(pay.base.baseMonthly),
          periodDays: pay.base.periodDays,
          daysInMonth: pay.base.daysInMonth,
        })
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

      <DateRangeActiveBanner
        value={range}
        onClear={() => setRange({ period: '', dateFrom: '', dateTo: '' })}
        className="mb-4"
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
            {showRewash ? (
              <FinanceSummaryCard
                icon={TriangleAlert}
                label={t('payBreakdown.rewashPenalty')}
                value={
                  penalty > 0 ? `−${formatMoney(penalty)}` : formatMoney(0)
                }
                tone={penalty > 0 ? 'red' : 'default'}
                hint={
                  pay?.rewashPenaltyMode
                    ? t('payBreakdown.rewashPenaltyHint', {
                        mode: t(
                          `payrollSettings.rewashModes.${pay.rewashPenaltyMode}`,
                        ),
                        amount: formatMoney(pay.rewashPenaltyFixed ?? 0),
                        count: pay.rewashCount ?? '0',
                      })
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
            {showRewash ? t('myPay.formulaRewash') : t('myPay.formula')}
          </p>

          <div className="max-w-md">
            <CompensationPlanCard
              plan={plan}
              roleLabel={
                data.role ? (roles[data.role] ?? data.role) : undefined
              }
            />
          </div>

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
        </div>
      )}
    </div>
  );
}
