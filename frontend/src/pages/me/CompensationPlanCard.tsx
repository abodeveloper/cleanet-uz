import {
  CalendarDays,
  Coins,
  Headphones,
  Info,
  Percent,
  Tags,
  Truck,
  type LucideIcon,
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import type { CompensationPlan } from '@/modules/payroll';
import { formatMoney, cn } from '@/lib/utils';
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
  className,
}: {
  plan: CompensationPlan | null | undefined;
  roleLabel?: string;
  className?: string;
}) {
  const { t } = useTranslation();
  const { serviceUnits } = useLabels();

  if (!plan) {
    return (
      <Card className={cn('overflow-hidden', className)}>
        <CardContent className="space-y-2 p-4 sm:p-5">
          <p className="text-sm font-semibold">{t('myPay.planTitle')}</p>
          <p className="text-xs text-muted-foreground">
            {t('myReports.planAskAdmin')}
          </p>
        </CardContent>
      </Card>
    );
  }

  const r = plan.resolved;
  const workItems = compensationPlanWorkItems(plan, t);
  const rates = plan.serviceRates ?? [];
  const role = plan.workerRole;

  const baseLabel =
    r.wageType === 'daily'
      ? t('myPay.planBaseDaily')
      : t('myPay.planBaseMonthly');
  const baseValue =
    r.wageType === 'daily'
      ? r.dailyRate > 0
        ? formatMoney(r.dailyRate)
        : null
      : r.baseMonthly > 0
        ? formatMoney(r.baseMonthly)
        : null;
  const baseSuffix =
    r.wageType === 'daily' ? t('myPay.planPerDay') : t('myPay.planPerMonth');

  const WorkIcon =
    role === 'driver' ? Truck : role === 'operator' ? Headphones : Tags;

  return (
    <Card className={cn('overflow-hidden', className)}>
      <CardContent className="space-y-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-base font-semibold tracking-tight">
                {t('myPay.planTitle')}
              </p>
              {roleLabel ? (
                <Badge
                  variant="muted"
                  className="rounded-md px-1.5 py-0 text-[10px] font-normal"
                >
                  {roleLabel}
                </Badge>
              ) : null}
            </div>
            <p className="text-xs text-muted-foreground">
              {t('myPay.planCardHint')}
            </p>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="flex items-center gap-3 rounded-xl border border-border/60 bg-muted/35 px-3.5 py-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-sky-100 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300">
              {r.wageType === 'daily' ? (
                <CalendarDays className="size-4" />
              ) : (
                <Coins className="size-4" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                {baseLabel}
              </p>
              <p className="mt-0.5 text-xl font-semibold tabular-nums leading-tight">
                {baseValue ?? '—'}
                {baseValue ? (
                  <span className="ml-1.5 text-xs font-normal text-muted-foreground">
                    {baseSuffix}
                  </span>
                ) : null}
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-border/60 bg-muted/35 px-3.5 py-3">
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

        {role === 'operator' ||
        role === 'driver' ||
        role === 'washer' ||
        role === 'packager' ||
        role === 'manager' ? (
          <p className="flex gap-2 rounded-lg border border-sky-500/20 bg-sky-500/8 px-3 py-2 text-[11px] leading-relaxed text-sky-950 dark:text-sky-100">
            <Info className="mt-0.5 size-3.5 shrink-0 text-sky-600 dark:text-sky-400" />
            <span>{t('payBreakdown.completedOnlyNote')}</span>
          </p>
        ) : null}

        {rates.length > 0 ? (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                <Tags className="size-3.5" />
                {t('myPay.serviceRatesTitle')}
              </div>
              <span className="text-[11px] text-muted-foreground">
                {t('myPay.serviceRatesCount', { count: rates.length })}
              </span>
            </div>
            <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {rates.map((row) => {
                const unit = serviceUnits[row.unitType] ?? row.unitType;
                return (
                  <li
                    key={row.serviceId}
                    className="flex items-center justify-between gap-3 rounded-xl border border-border/60 bg-background/80 px-3 py-2.5"
                  >
                    <span className="min-w-0 truncate text-sm font-medium">
                      {row.serviceName}
                    </span>
                    <span className="shrink-0 text-sm tabular-nums">
                      <span className="font-semibold">
                        {formatMoney(row.rate)}
                      </span>
                      <span className="text-muted-foreground">/{unit}</span>
                    </span>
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
