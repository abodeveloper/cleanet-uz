import {
  Wallet,
  Coins,
  TrendingUp,
  Gift,
  TriangleAlert,
  HandCoins,
  Ban,
  ArrowDownLeft,
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { MetricCard, SectionHeading } from '@/pages/dashboard/_components';
import { cn, formatMoney } from '@/lib/utils';
import { useTranslation, useFormatDate } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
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
  adjustments?: {
    id: string;
    type: 'bonus' | 'penalty';
    amount: string;
    note: string | null;
    recordedAt: string;
    paidInCash: boolean;
  }[];
  payments?: {
    id: string;
    type: 'advance' | 'settlement' | 'reimbursement';
    amount: string;
    note: string | null;
    paidAt: string;
  }[];
};

type Props = {
  data: WorkerPayBreakdownData;
  showCashMovements?: boolean;
  className?: string;
};

/** Sahifa uchun — MetricCard + ikonlar + jadvallar */
export function WorkerPayBreakdown({
  data,
  showCashMovements = true,
  className,
}: Props) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const { roles } = useLabels();
  const c = data.composition;
  const b = data.base;
  const showRewash = rewashApplicableForRole(data.role, data.rewashApplicable);
  const hasRewashAmount = showRewash && Number(c.rewashPenalty) > 0;
  const hasBonus = Number(c.payrollBonus) > 0;

  const baseHint =
    b.wageType === 'daily'
      ? t('payBreakdown.baseDailyHint', {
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
    : showRewash
      ? t('payBreakdown.rewashNoneHint')
      : undefined;

  const penaltyLines = showRewash ? (data.penaltyLines ?? []) : [];
  const adjustments = data.adjustments ?? [];
  const payments = data.payments ?? [];

  const cashCards: {
    key: string;
    label: string;
    value: string;
    icon: typeof Wallet;
    tone: 'green' | 'red' | 'amber' | 'blue' | 'teal';
  }[] = [];
  if (showCashMovements) {
    if (Number(c.adjustmentBonus) > 0) {
      cashCards.push({
        key: 'adjBonus',
        label: t('payBreakdown.adjustmentBonus'),
        value: formatMoney(c.adjustmentBonus),
        icon: Gift,
        tone: 'green',
      });
    }
    if (Number(c.adjustmentPenalty) > 0) {
      cashCards.push({
        key: 'adjPenalty',
        label: t('payBreakdown.adjustmentPenalty'),
        value: `−${formatMoney(c.adjustmentPenalty)}`,
        icon: Ban,
        tone: 'red',
      });
    }
    if (Number(c.paidAdvance) > 0) {
      cashCards.push({
        key: 'advance',
        label: t('payBreakdown.paidAdvance'),
        value: formatMoney(c.paidAdvance),
        icon: HandCoins,
        tone: 'amber',
      });
    }
    if (Number(c.paidSettlement) > 0) {
      cashCards.push({
        key: 'settlement',
        label: t('payBreakdown.paidSettlement'),
        value: formatMoney(c.paidSettlement),
        icon: ArrowDownLeft,
        tone: 'blue',
      });
    }
    if (Number(c.paidReimbursement) > 0) {
      cashCards.push({
        key: 'reimb',
        label: t('payBreakdown.paidReimbursement'),
        value: formatMoney(c.paidReimbursement),
        icon: HandCoins,
        tone: 'teal',
      });
    }
  }

  const metricCols =
    3 + (hasBonus ? 1 : 0) + (showRewash ? 1 : 0); /* earned+base+var + optional */

  return (
    <div className={cn('space-y-6', className)}>
      <p className="rounded-lg border border-border/60 bg-muted/40 px-3 py-2.5 text-xs leading-relaxed text-muted-foreground sm:text-sm">
        {t('payBreakdown.modelIntro')}
      </p>

      <div className="space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <SectionHeading>{t('payBreakdown.accrualTitle')}</SectionHeading>
            <p className="mt-1 text-xs text-muted-foreground">
              {t('payBreakdown.accrualHint')}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {showRewash
                ? t('payBreakdown.formulaRewash')
                : t('payBreakdown.formula')}
            </p>
          </div>
          {data.role ? (
            <span className="rounded-full bg-muted px-2.5 py-1 text-xs text-muted-foreground">
              {roles[data.role] ?? data.role}
            </span>
          ) : null}
        </div>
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
            hint={t('payBreakdown.earnedHint')}
          />
          <MetricCard
            label={t('payBreakdown.base')}
            value={formatMoney(c.baseAmount)}
            icon={Coins}
            tone="blue"
            sub={baseHint}
            hint={baseHint}
          />
          <MetricCard
            label={t('payBreakdown.variable')}
            value={formatMoney(c.variableAmount)}
            icon={TrendingUp}
            tone="teal"
            sub={t('payBreakdown.variableHint')}
            hint={t('payBreakdown.variableHint')}
          />
          {hasBonus ? (
            <MetricCard
              label={t('payBreakdown.payrollBonus')}
              value={formatMoney(c.payrollBonus)}
              icon={Gift}
              tone="green"
              sub={t('payBreakdown.payrollBonusHint')}
              hint={t('payBreakdown.payrollBonusHint')}
            />
          ) : null}
          {showRewash ? (
            <MetricCard
              label={t('payBreakdown.rewashPenalty')}
              value={
                hasRewashAmount
                  ? `−${formatMoney(c.rewashPenalty)}`
                  : formatMoney(0)
              }
              icon={TriangleAlert}
              tone="red"
              sub={penaltyHint}
              hint={penaltyHint}
            />
          ) : null}
        </div>
      </div>

      {penaltyLines.length > 0 ? (
        <PenaltyPeriodGroups lines={penaltyLines} variant="table" />
      ) : null}

      {cashCards.length > 0 ||
      (showCashMovements &&
        (adjustments.length > 0 || payments.length > 0)) ? (
        <div className="space-y-4 border-t border-dashed border-border/70 pt-6">
          <div>
            <SectionHeading>{t('payBreakdown.cashTitle')}</SectionHeading>
            <p className="mt-1 text-xs text-muted-foreground">
              {t('payBreakdown.cashHint')}
            </p>
          </div>

          {cashCards.length > 0 ? (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {cashCards.map((card) => (
                <MetricCard
                  key={card.key}
                  label={card.label}
                  value={card.value}
                  icon={card.icon}
                  tone={card.tone}
                />
              ))}
            </div>
          ) : null}

          {showCashMovements && adjustments.length > 0 ? (
            <Card>
              <CardContent className="space-y-3 p-4 sm:p-5">
                <p className="text-sm font-medium">
                  {t('payBreakdown.adjustmentsTitle')}
                </p>
                <div className="overflow-x-auto rounded-md border border-border/50">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>{t('payroll.penalties.date')}</TableHead>
                        <TableHead>{t('payBreakdown.type')}</TableHead>
                        <TableHead>{t('payBreakdown.note')}</TableHead>
                        <TableHead className="text-right">
                          {t('payroll.penalties.amount')}
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {adjustments.map((a) => (
                        <TableRow key={a.id}>
                          <TableCell className="whitespace-nowrap text-muted-foreground">
                            {formatDateTime(a.recordedAt)}
                          </TableCell>
                          <TableCell>
                            {a.type === 'bonus'
                              ? t('payroll.adjustment.bonus')
                              : t('payroll.adjustment.penalty')}
                            {a.paidInCash
                              ? ` · ${t('payBreakdown.paidInCash')}`
                              : ''}
                          </TableCell>
                          <TableCell className="max-w-[220px] truncate text-muted-foreground">
                            {a.note ?? '—'}
                          </TableCell>
                          <TableCell
                            className={cn(
                              'whitespace-nowrap text-right tabular-nums',
                              a.type === 'bonus'
                                ? 'text-emerald-600'
                                : 'text-red-600',
                            )}
                          >
                            {a.type === 'bonus' ? '+' : '−'}
                            {formatMoney(a.amount)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          ) : null}

          {showCashMovements && payments.length > 0 ? (
            <Card>
              <CardContent className="space-y-3 p-4 sm:p-5">
                <p className="text-sm font-medium">
                  {t('payBreakdown.paymentsTitle')}
                </p>
                <div className="overflow-x-auto rounded-md border border-border/50">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>{t('payroll.penalties.date')}</TableHead>
                        <TableHead>{t('payBreakdown.type')}</TableHead>
                        <TableHead>{t('payBreakdown.note')}</TableHead>
                        <TableHead className="text-right">
                          {t('payroll.penalties.amount')}
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {payments.map((p) => (
                        <TableRow key={p.id}>
                          <TableCell className="whitespace-nowrap text-muted-foreground">
                            {formatDateTime(p.paidAt)}
                          </TableCell>
                          <TableCell>
                            {t(`payroll.accounts.${p.type}`)}
                          </TableCell>
                          <TableCell className="max-w-[220px] truncate text-muted-foreground">
                            {p.note ?? '—'}
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-right tabular-nums text-sky-600">
                            {formatMoney(p.amount)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          ) : null}
        </div>
      ) : null}

      <p className="rounded-lg border border-emerald-200/80 bg-emerald-50/60 px-3 py-2.5 text-xs leading-relaxed text-emerald-900 dark:border-emerald-900/40 dark:bg-emerald-950/30 dark:text-emerald-100 sm:text-sm">
        {t('payBreakdown.balanceCue')}
      </p>
    </div>
  );
}
