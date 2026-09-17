import {
  Briefcase,
  CalendarDays,
  Coins,
  Headphones,
  Info,
  Percent,
  Tags,
  Truck,
  type LucideIcon,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import type { CompensationPlan } from '@/modules/payroll';
import { formatMoney, formatNumber, cn } from '@/lib/utils';
import { useTranslation } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import {
  compensationPlanWorkItems,
  type PlanWorkKind,
} from '@/modules/payroll';

const WORK_ICONS: Record<PlanWorkKind, LucideIcon> = {
  percent: Percent,
  fixed: Coins,
  service: Tags,
  info: Info,
};

/** Ish haqim — to‘liq kenglikdagi tarif kartasi (barcha rollar). */
export function CompensationPlanCard({
  plan,
  roleLabel,
  title,
  hint,
  actions,
  className,
}: {
  plan: CompensationPlan | null | undefined;
  roleLabel?: string;
  /** Admin sahifasida «Ish haqi rejasi» deb yozish uchun. */
  title?: string;
  hint?: string;
  actions?: ReactNode;
  className?: string;
}) {
  const { t } = useTranslation();
  const { serviceUnits } = useLabels();

  if (!plan) {
    return (
      <Card className={cn('overflow-hidden', className)}>
        <CardContent className="space-y-3 p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <p className="text-sm font-semibold">
                {title ?? t('myPay.planTitle')}
              </p>
              <p className="text-xs text-muted-foreground">
                {hint ?? t('myReports.planAskAdmin')}
              </p>
            </div>
            {actions}
          </div>
        </CardContent>
      </Card>
    );
  }

  const r = plan.resolved;
  const workItems = compensationPlanWorkItems(plan, t);
  const rates = plan.serviceRates ?? [];
  const role = plan.workerRole;
  const inherits = plan.inheritRates !== false;

  const workOnly = r.wageType === 'none';
  const baseLabel = workOnly
    ? t('myPay.planBaseNone')
    : r.wageType === 'daily'
      ? t('myPay.planBaseDaily')
      : t('myPay.planBaseMonthly');
  const baseValue = workOnly
    ? null
    : r.wageType === 'daily'
      ? r.dailyRate > 0
        ? formatMoney(r.dailyRate)
        : null
      : r.baseMonthly > 0
        ? formatMoney(r.baseMonthly)
        : null;
  const baseSuffix =
    r.wageType === 'daily' ? t('myPay.planPerDay') : t('myPay.planPerMonth');
  const baseDisplay = workOnly
    ? t('myPay.planBaseNoneValue')
    : (baseValue ?? '—');

  const WorkIcon =
    role === 'driver'
      ? Truck
      : role === 'operator'
        ? Headphones
        : Tags;

  const showCompletedNote =
    role === 'operator' ||
    role === 'driver' ||
    role === 'washer' ||
    role === 'packager' ||
    role === 'on_site_washer' ||
    role === 'manager';

  return (
    <Card className={cn('overflow-hidden', className)}>
      <CardContent className="space-y-5 p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-base font-semibold tracking-tight">
                {title ?? t('myPay.planTitle')}
              </p>
              {roleLabel ? (
                <Badge
                  variant="muted"
                  className="rounded-md px-1.5 py-0 text-[10px] font-normal"
                >
                  {roleLabel}
                </Badge>
              ) : null}
              <Badge
                variant={inherits ? 'muted' : 'outline'}
                className="rounded-md px-1.5 py-0 text-[10px] font-normal"
              >
                {inherits
                  ? t('compensationPlan.inheritBadge')
                  : t('compensationPlan.customBadge')}
              </Badge>
            </div>
            {hint ? (
              <p className="text-xs text-muted-foreground">{hint}</p>
            ) : null}
          </div>
          {actions}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-border/50 bg-muted/25 px-4 py-3.5">
            <div className="flex items-center gap-3">
              <div
                className={cn(
                  'flex size-9 shrink-0 items-center justify-center rounded-lg',
                  workOnly
                    ? 'bg-muted text-muted-foreground'
                    : 'bg-sky-100 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300',
                )}
              >
                {workOnly ? (
                  <Briefcase className="size-4" />
                ) : r.wageType === 'daily' ? (
                  <CalendarDays className="size-4" />
                ) : (
                  <Coins className="size-4" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                  {baseLabel}
                </p>
                <p
                  className={cn(
                    'mt-0.5 leading-snug',
                    workOnly
                      ? 'text-sm font-medium text-muted-foreground'
                      : 'text-lg font-semibold tabular-nums tracking-tight',
                  )}
                >
                  {baseDisplay}
                  {!workOnly && baseValue ? (
                    <span className="ml-1.5 text-xs font-normal text-muted-foreground">
                      {baseSuffix}
                    </span>
                  ) : null}
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-border/50 bg-muted/25 px-4 py-3.5">
            <div className="mb-2 flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
              <WorkIcon className="size-3.5" />
              {t('myPay.planWorkTitle')}
            </div>
            {workItems.length > 0 ? (
              <ul className="space-y-1.5">
                {workItems.map((item) => {
                  const ItemIcon = WORK_ICONS[item.kind];
                  return (
                    <li
                      key={`${item.kind}-${item.text}`}
                      className="flex items-start gap-2 text-sm leading-snug"
                    >
                      <ItemIcon
                        className={cn(
                          'mt-0.5 size-3.5 shrink-0',
                          item.kind === 'percent' &&
                            'text-emerald-600 dark:text-emerald-400',
                          item.kind === 'fixed' &&
                            'text-amber-600 dark:text-amber-400',
                          item.kind === 'service' && 'text-primary/70',
                          item.kind === 'info' && 'text-muted-foreground',
                        )}
                      />
                      <span>{item.text}</span>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">—</p>
            )}
          </div>
        </div>

        {showCompletedNote ? (
          <p className="flex gap-2 text-[11px] leading-relaxed text-muted-foreground">
            <Info className="mt-0.5 size-3.5 shrink-0 opacity-70" />
            <span>{t('payBreakdown.completedOnlyNote')}</span>
          </p>
        ) : null}

        {rates.length > 0 ? (
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                {t('myPay.serviceRatesTitle')}
              </p>
              <span className="text-[11px] text-muted-foreground">
                {t('myPay.serviceRatesCount', { count: rates.length })}
              </span>
            </div>
            <ul className="divide-y divide-border/50 overflow-hidden rounded-xl border border-border/50">
              {rates.map((row) => {
                const unit = serviceUnits[row.unitType] ?? row.unitType;
                const differs =
                  !inherits &&
                  row.companyRate != null &&
                  row.companyRate > 0 &&
                  Math.abs(row.rate - row.companyRate) > 0.001;
                const packDiffers =
                  !inherits &&
                  row.companyPackRate != null &&
                  row.companyPackRate > 0 &&
                  row.packRate != null &&
                  Math.abs(row.packRate - row.companyPackRate) > 0.001;
                const showPack = row.packRate != null || row.companyPackRate != null;
                return (
                  <li
                    key={row.serviceId}
                    className="flex items-center justify-between gap-3 bg-background/80 px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">
                        {row.serviceName}
                      </p>
                      {differs ? (
                        <p className="text-[11px] text-muted-foreground">
                          {t('compensationPlan.companyRateHint', {
                            rate: formatNumber(row.companyRate!),
                            unit,
                          })}
                        </p>
                      ) : null}
                    </div>
                    <div className="shrink-0 text-right tabular-nums">
                      <p className="text-sm font-semibold tracking-tight">
                        {formatMoney(row.rate)}
                        <span className="text-xs font-normal text-muted-foreground">
                          /{unit}
                        </span>
                      </p>
                      {showPack ? (
                        <p className="text-[11px] text-muted-foreground">
                          {t('compensationPlan.sidePack')}:{' '}
                          <span className="font-medium text-foreground">
                            {formatMoney(row.packRate ?? 0)}
                          </span>
                          /{unit}
                          {packDiffers ? (
                            <span className="ml-1 opacity-70">
                              (
                              {t('compensationPlan.companyRateHint', {
                                rate: formatNumber(row.companyPackRate!),
                                unit,
                              })}
                              )
                            </span>
                          ) : null}
                        </p>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
