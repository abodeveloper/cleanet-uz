import type { ReactNode } from 'react';
import {
  Wallet,
  Coins,
  TrendingUp,
  Gift,
  TriangleAlert,
  Info,
} from 'lucide-react';
import { MetricCard, SectionHeading } from '@/pages/dashboard/_components';
import { GrowthPill } from '@/components/charts';
import { cn, formatMoney } from '@/lib/utils';
import { useTranslation } from '@/i18n';
import { rewashApplicableForRole } from '@/modules/payroll';
import type {
  PayrollPenaltyLine,
  RewashPenaltyMode,
  WageType,
  WorkRole,
} from '@/modules/payroll';
import { PenaltyPeriodGroups } from '@/components/payroll/PenaltyPeriodGroups';

export type WorkerPayBreakdownData = {
  role?: WorkRole | string;
  rewashApplicable?: boolean;
  composition: {
    baseAmount: string;
    variableAmount: string;
    payrollBonus: string;
    rewashPenalty: string;
    earned: string;
    adjustmentBonus: string;
    adjustmentPenalty: string;
    paidAdvance: string;
    paidSettlement: string;
    paidReimbursement: string;
  };
  base: {
    wageType: WageType;
    baseMonthly: string;
    dailyRate: string;
    workDays: number;
    periodDays: number;
    daysInMonth: number;
    prorateRatio: string | null;
  };
  rewashPenaltyMode?: RewashPenaltyMode | null;
  rewashPenaltyFixed?: string | null;
  rewashFreeQuota?: number | null;
  rewashRateThresholdPercent?: string | null;
  rewashCount?: string;
  penaltyLines?: PayrollPenaltyLine[];
};

type Props = {
  data: WorkerPayBreakdownData;
  className?: string;
  /** Qo‘shimcha metric (masalan faol kunlar) */
  trailing?: ReactNode;
  /** Oldingi davrga nisbatan haq o‘sishi. */
  earnedGrowth?: number | null;
};

/** Hisobot / tafsilot — faqat davrda hisoblangan ish haqi. */
export function WorkerPayBreakdown({
  data,
  className,
  trailing,
  earnedGrowth,
}: Props) {
  const { t } = useTranslation();
  const c = data.composition;
  const b = data.base;
  const showRewash = rewashApplicableForRole(data.role, data.rewashApplicable);
  const hasRewashAmount = showRewash && Number(c.rewashPenalty) > 0;
  const hasBonus = Number(c.payrollBonus) > 0;
  const penaltyLines = hasRewashAmount ? (data.penaltyLines ?? []) : [];

  const baseHint =
    b.wageType === 'daily' || b.wageType === 'daily_fixed'
      ? t(b.wageType === 'daily_fixed' ? 'payBreakdown.baseDailyFixedHint' : 'payBreakdown.baseDailyHint', {
          rate: formatMoney(b.dailyRate),
          days: b.workDays,
        })
      : t('payBreakdown.baseMonthlyHint', {
          monthly: formatMoney(b.baseMonthly),
          periodDays: b.periodDays,
          daysInMonth: b.daysInMonth,
        });

  const modeLabel = data.rewashPenaltyMode
    ? t(`payrollSettings.rewashModes.${data.rewashPenaltyMode}`)
    : '—';

  const penaltyHint = hasRewashAmount
    ? t('payBreakdown.rewashPenaltyHint', {
        mode: modeLabel,
        amount: formatMoney(data.rewashPenaltyFixed ?? 0),
        count: data.rewashCount ?? '0',
      })
    : undefined;

  const metricCols =
    3 + (hasBonus ? 1 : 0) + (hasRewashAmount ? 1 : 0) + (trailing ? 1 : 0);

  return (
    <div className={cn('space-y-4', className)}>
      <div className="flex gap-2.5 rounded-xl border border-border/50 bg-muted/25 px-3 py-2.5">
        <Info className="mt-0.5 size-3.5 shrink-0 text-primary" />
        <p className="text-xs leading-relaxed text-muted-foreground">
          {t('payBreakdown.modelIntro')}
        </p>
      </div>

      <SectionHeading>{t('payBreakdown.accrualTitle')}</SectionHeading>

      <div
        className={cn(
          'grid gap-3 sm:grid-cols-2',
          metricCols >= 5
            ? 'lg:grid-cols-3 xl:grid-cols-5'
            : metricCols === 4
              ? 'lg:grid-cols-4'
              : 'lg:grid-cols-3',
        )}
      >
        <MetricCard
          label={t('payBreakdown.earned')}
          value={formatMoney(c.earned)}
          icon={Wallet}
          tone="green"
          sub={
            earnedGrowth != null ? (
              <GrowthPill value={earnedGrowth} />
            ) : undefined
          }
        />
        <MetricCard
          label={t('payBreakdown.base')}
          value={formatMoney(c.baseAmount)}
          icon={Coins}
          tone="blue"
          sub={baseHint}
        />
        <MetricCard
          label={t('payBreakdown.variable')}
          value={formatMoney(c.variableAmount)}
          icon={TrendingUp}
          tone="teal"
          sub={t('payBreakdown.variableHint')}
        />
        {hasBonus ? (
          <MetricCard
            label={t('payBreakdown.payrollBonus')}
            value={formatMoney(c.payrollBonus)}
            icon={Gift}
            tone="green"
          />
        ) : null}
        {/* Faqat SUMMASI bor bo'lsa — izohi uchun `WorkerPayBreakdownDialog`
            dagi bilan bir xil sabab. */}
        {hasRewashAmount ? (
          <MetricCard
            label={t('payBreakdown.rewashPenalty')}
            value={`−${formatMoney(c.rewashPenalty)}`}
            icon={TriangleAlert}
            tone="red"
            sub={penaltyHint}
          />
        ) : null}
        {trailing}
      </div>

      {penaltyLines.length > 0 ? (
        <PenaltyPeriodGroups lines={penaltyLines} variant="table" />
      ) : null}
    </div>
  );
}
