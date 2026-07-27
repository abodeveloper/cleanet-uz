import { Link } from 'react-router-dom';
import {
  HandCoins,
  Wallet,
  Coins,
  TrendingUp,
  Gift,
  TriangleAlert,
  Ban,
  ArrowDownLeft,
  type LucideIcon,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { cn, formatMoney } from '@/lib/utils';
import { useTranslation, useFormatDate } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import {
  useMyPayBreakdown,
  useWorkerPayBreakdown,
  rewashApplicableForRole,
  type WorkerPayBreakdownApi,
} from '@/modules/payroll';
import { PenaltyPeriodGroups } from '@/components/payroll/PenaltyPeriodGroups';

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  fromIso: string;
  toIso: string;
  /** Admin/kassir: boshqa xodim. `selfMode` da shart emas. */
  workerId?: string;
  workerName?: string;
  /** Xodim o‘z hisobi — `/payroll/me/breakdown` */
  selfMode?: boolean;
  /** Allaqachon xodim hisobida bo‘lsa — havolani yashirish */
  hideAccountLink?: boolean;
  /**
   * false — yopish oldidan: faqat hali hisobga olinmagan haq (jadval bilan bir xil).
   * true (default) — davrdagi to‘liq haq (yopilganidan keyin tafsilot uchun).
   */
  includePaid?: boolean;
};

function IconLine({
  icon: Icon,
  label,
  value,
  hint,
  tone = 'neutral',
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  hint?: string;
  tone?: 'plus' | 'minus' | 'total' | 'neutral';
}) {
  const box =
    tone === 'plus'
      ? 'bg-emerald-100 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400'
      : tone === 'minus'
        ? 'bg-red-100 text-red-600 dark:bg-red-950/40 dark:text-red-400'
        : tone === 'total'
          ? 'bg-primary/15 text-primary'
          : 'bg-muted text-muted-foreground';
  const valueClass =
    tone === 'plus'
      ? 'text-emerald-600'
      : tone === 'minus'
        ? 'text-red-600'
        : tone === 'total'
          ? 'font-semibold text-foreground'
          : 'text-foreground';

  return (
    <div className="flex items-start gap-3 py-2.5">
      <div
        className={cn(
          'flex size-9 shrink-0 items-center justify-center rounded-lg',
          box,
        )}
      >
        <Icon className="size-4" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <p className="text-sm text-muted-foreground">{label}</p>
          <p className={cn('shrink-0 text-sm tabular-nums', valueClass)}>
            {value}
          </p>
        </div>
        {hint ? (
          <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground/80">
            {hint}
          </p>
        ) : null}
      </div>
    </div>
  );
}

function StepBadge({ n }: { n: 1 | 2 }) {
  return (
    <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary/15 text-xs font-semibold text-primary">
      {n}
    </span>
  );
}

function ModalBody({
  data,
  unpaidOnly,
}: {
  data: WorkerPayBreakdownApi;
  unpaidOnly?: boolean;
}) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const { roles } = useLabels();
  const c = data.composition;
  const b = data.base;
  const showRewash = rewashApplicableForRole(data.role, data.rewashApplicable);
  const hasRewashAmount = showRewash && Number(c.rewashPenalty) > 0;
  const penaltyLines = showRewash ? (data.penaltyLines ?? []) : [];
  const adjustments = data.adjustments ?? [];
  const payments = data.payments ?? [];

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

  const accountSummary: {
    key: string;
    icon: LucideIcon;
    label: string;
    value: string;
    tone: 'plus' | 'minus';
  }[] = [];
  if (Number(c.adjustmentBonus) > 0) {
    accountSummary.push({
      key: 'adjBonus',
      icon: Gift,
      label: t('payBreakdown.adjustmentBonus'),
      value: `+ ${formatMoney(c.adjustmentBonus)}`,
      tone: 'plus',
    });
  }
  if (Number(c.adjustmentPenalty) > 0) {
    accountSummary.push({
      key: 'adjPenalty',
      icon: Ban,
      label: t('payBreakdown.adjustmentPenalty'),
      value: `− ${formatMoney(c.adjustmentPenalty)}`,
      tone: 'minus',
    });
  }
  if (Number(c.paidAdvance) > 0) {
    accountSummary.push({
      key: 'advance',
      icon: HandCoins,
      label: t('payBreakdown.paidAdvance'),
      value: `− ${formatMoney(c.paidAdvance)}`,
      tone: 'minus',
    });
  }
  if (Number(c.paidSettlement) > 0) {
    accountSummary.push({
      key: 'settlement',
      icon: ArrowDownLeft,
      label: t('payBreakdown.paidSettlement'),
      value: `− ${formatMoney(c.paidSettlement)}`,
      tone: 'minus',
    });
  }
  if (Number(c.paidReimbursement) > 0) {
    accountSummary.push({
      key: 'reimb',
      icon: HandCoins,
      label: t('payBreakdown.paidReimbursement'),
      value: `− ${formatMoney(c.paidReimbursement)}`,
      tone: 'minus',
    });
  }

  const hasAccountBlock =
    accountSummary.length > 0 ||
    adjustments.length > 0 ||
    payments.length > 0;

  return (
    <div className="space-y-5">
      <p className="rounded-lg border border-border/60 bg-muted/40 px-3 py-2.5 text-xs leading-relaxed text-muted-foreground">
        {t('payBreakdown.modelIntro')}
      </p>

      {unpaidOnly ? (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:bg-amber-950/40 dark:text-amber-100">
          {t('payBreakdown.unpaidOnlyNote')}
        </p>
      ) : null}

      {/* 1 — Davrda hisoblangan ish haqi */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-start gap-2">
          <StepBadge n={1} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold">
                {t('payBreakdown.accrualTitle')}
              </p>
              <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">
                {roles[data.role] ?? data.role}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {t('payBreakdown.accrualHint')}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {showRewash
                ? t('payBreakdown.formulaRewash')
                : t('payBreakdown.formula')}
            </p>
          </div>
        </div>

        <div className="divide-y divide-border/50 rounded-xl border border-border/60 px-3">
          <IconLine
            icon={Coins}
            label={t('payBreakdown.base')}
            value={formatMoney(c.baseAmount)}
            hint={baseHint}
          />
          <IconLine
            icon={TrendingUp}
            label={t('payBreakdown.variable')}
            value={formatMoney(c.variableAmount)}
            tone={Number(c.variableAmount) > 0 ? 'plus' : 'neutral'}
            hint={t('payBreakdown.variableHint')}
          />
          {Number(c.payrollBonus) > 0 ? (
            <IconLine
              icon={Gift}
              label={t('payBreakdown.payrollBonus')}
              value={`+ ${formatMoney(c.payrollBonus)}`}
              tone="plus"
              hint={t('payBreakdown.payrollBonusHint')}
            />
          ) : null}
          {showRewash ? (
            <IconLine
              icon={TriangleAlert}
              label={t('payBreakdown.rewashPenalty')}
              value={
                hasRewashAmount
                  ? `− ${formatMoney(c.rewashPenalty)}`
                  : formatMoney(0)
              }
              tone={hasRewashAmount ? 'minus' : 'neutral'}
              hint={
                hasRewashAmount
                  ? t('payBreakdown.rewashPenaltyHint', {
                      mode: modeLabel,
                      amount: formatMoney(data.rewashPenaltyFixed ?? 0),
                      count: data.rewashCount ?? '0',
                    })
                  : t('payBreakdown.rewashNoneHint')
              }
            />
          ) : null}
          <IconLine
            icon={Wallet}
            label={t('payBreakdown.earned')}
            value={formatMoney(c.earned)}
            tone="total"
            hint={t('payBreakdown.earnedHint')}
          />
        </div>

        {penaltyLines.length > 0 ? (
          <div className="pl-0 sm:pl-8">
            <PenaltyPeriodGroups lines={penaltyLines} variant="list" />
          </div>
        ) : null}
      </section>

      {/* 2 — Xodim hisobi (yopishga kirmaydi) */}
      {hasAccountBlock ? (
        <section className="space-y-3 border-t border-dashed border-border/70 pt-5">
          <div className="flex flex-wrap items-start gap-2">
            <StepBadge n={2} />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">
                {t('payBreakdown.cashTitle')}
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {t('payBreakdown.cashHint')}
              </p>
            </div>
          </div>

          {accountSummary.length > 0 ? (
            <div className="divide-y divide-border/50 rounded-xl border border-sky-200/70 bg-sky-50/40 px-3 dark:border-sky-900/40 dark:bg-sky-950/20">
              {accountSummary.map((item) => (
                <IconLine
                  key={item.key}
                  icon={item.icon}
                  label={item.label}
                  value={item.value}
                  tone={item.tone}
                />
              ))}
            </div>
          ) : null}

          {adjustments.length > 0 ? (
            <div className="space-y-2">
              <p className="text-xs font-medium text-muted-foreground">
                {t('payBreakdown.adjustmentsTitle')}
              </p>
              <ul className="space-y-2">
                {adjustments.map((a) => (
                  <li
                    key={a.id}
                    className="flex items-start justify-between gap-2 rounded-lg bg-muted/40 px-3 py-2.5 text-sm"
                  >
                    <div className="min-w-0">
                      <p>
                        {a.type === 'bonus'
                          ? t('payroll.adjustment.bonus')
                          : t('payroll.adjustment.penalty')}
                        {a.paidInCash
                          ? ` · ${t('payBreakdown.paidInCash')}`
                          : ''}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {formatDateTime(a.recordedAt)}
                        {a.note ? ` · ${a.note}` : ''}
                      </p>
                    </div>
                    <span
                      className={cn(
                        'shrink-0 font-medium tabular-nums',
                        a.type === 'bonus'
                          ? 'text-emerald-600'
                          : 'text-red-600',
                      )}
                    >
                      {a.type === 'bonus' ? '+' : '−'}
                      {formatMoney(a.amount)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {payments.length > 0 ? (
            <div className="space-y-2">
              <p className="text-xs font-medium text-muted-foreground">
                {t('payBreakdown.paymentsTitle')}
              </p>
              <ul className="space-y-2">
                {payments.map((p) => (
                  <li
                    key={p.id}
                    className="flex items-start justify-between gap-2 rounded-lg bg-muted/40 px-3 py-2.5 text-sm"
                  >
                    <div className="min-w-0">
                      <p>{t(`payroll.accounts.${p.type}`)}</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {formatDateTime(p.paidAt)}
                        {p.note ? ` · ${p.note}` : ''}
                      </p>
                    </div>
                    <span className="shrink-0 font-medium tabular-nums text-sky-600">
                      {formatMoney(p.amount)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </section>
      ) : null}

      <p className="rounded-lg border border-emerald-200/80 bg-emerald-50/60 px-3 py-2.5 text-xs leading-relaxed text-emerald-900 dark:border-emerald-900/40 dark:bg-emerald-950/30 dark:text-emerald-100">
        {t('payBreakdown.balanceCue')}
      </p>
    </div>
  );
}

/** Faqat modal — sahifa MetricCard laridan mustaqil */
export function WorkerPayBreakdownDialog({
  open,
  onOpenChange,
  workerId = '',
  workerName = '',
  fromIso,
  toIso,
  selfMode = false,
  hideAccountLink = false,
  includePaid = true,
}: Props) {
  const { t } = useTranslation();
  const { formatDate } = useFormatDate();
  const enabled = open && !!fromIso && !!toIso;

  const adminQ = useWorkerPayBreakdown(
    workerId,
    fromIso,
    toIso,
    enabled && !selfMode && !!workerId,
    includePaid,
  );
  const selfQ = useMyPayBreakdown(fromIso, toIso, enabled && selfMode);

  const { data, isLoading, isError } = selfMode ? selfQ : adminQ;
  const title =
    workerName || data?.workerName || t('payBreakdown.title');

  const periodLabel =
    fromIso && toIso ? `${formatDate(fromIso)} — ${formatDate(toIso)}` : '';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            {periodLabel
              ? `${t('payBreakdown.title')} · ${periodLabel}`
              : t('payBreakdown.title')}
          </DialogDescription>
        </DialogHeader>

        {isLoading ? (
          <p className="py-6 text-sm text-muted-foreground">
            {t('common.loading')}
          </p>
        ) : isError || !data ? (
          <p className="py-6 text-sm text-destructive">
            {t('common.error.generic')}
          </p>
        ) : (
          <ModalBody data={data} unpaidOnly={!includePaid} />
        )}

        {!selfMode && workerId ? (
          <DialogFooter className="gap-2 sm:justify-start">
            <Button variant="outline" asChild>
              <Link to={`/reports/workforce/${workerId}`}>
                {t('nav.reportsWorkforce')}
              </Link>
            </Button>
            {!hideAccountLink ? (
              <Button variant="outline" asChild>
                <Link to={`/payroll/accounts/${workerId}`}>
                  <HandCoins className="size-4" />
                  {t('payBreakdown.openAccount')}
                </Link>
              </Button>
            ) : null}
          </DialogFooter>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
