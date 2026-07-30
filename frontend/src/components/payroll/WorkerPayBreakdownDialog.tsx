import { Link } from 'react-router-dom';
import {
  HandCoins,
  Wallet,
  Coins,
  TrendingUp,
  Gift,
  TriangleAlert,
  type LucideIcon,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogBody,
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

function AccrualBody({
  data,
  unpaidOnly,
}: {
  data: WorkerPayBreakdownApi;
  unpaidOnly?: boolean;
}) {
  const { t } = useTranslation();
  const { roles } = useLabels();
  const c = data.composition;
  const b = data.base;
  const showRewash = rewashApplicableForRole(data.role, data.rewashApplicable);
  const hasRewashAmount = showRewash && Number(c.rewashPenalty) > 0;
  const penaltyLines = showRewash ? (data.penaltyLines ?? []) : [];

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

  return (
    <div className="space-y-4">
      {unpaidOnly ? (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:bg-amber-950/40 dark:text-amber-100">
          {t('payBreakdown.unpaidOnlyNote')}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold">{t('payBreakdown.accrualTitle')}</p>
        <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">
          {roles[data.role] ?? data.role}
        </span>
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
        <PenaltyPeriodGroups lines={penaltyLines} variant="list" />
      ) : null}
    </div>
  );
}

/** Faqat modal — davrda hisoblangan ish haqi (yopish tarkibi). */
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
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            {periodLabel
              ? `${t('payBreakdown.accrualTitle')} · ${periodLabel}`
              : t('payBreakdown.accrualTitle')}
          </DialogDescription>
        </DialogHeader>

        <DialogBody>
          {isLoading ? (
            <p className="py-6 text-sm text-muted-foreground">
              {t('common.loading')}
            </p>
          ) : isError || !data ? (
            <p className="py-6 text-sm text-destructive">
              {t('common.error.generic')}
            </p>
          ) : (
            <AccrualBody data={data} unpaidOnly={!includePaid} />
          )}
        </DialogBody>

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
