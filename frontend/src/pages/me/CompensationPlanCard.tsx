import { CalendarDays, Coins, Percent, Tags, Truck } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import type { CompensationPlan } from '@/modules/payroll';
import { formatMoney, cn } from '@/lib/utils';
import { useTranslation } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { compensationPlanLines } from '@/pages/me/compensationPlanLines';

/** Ish haqim — ixcham tarif kartasi. */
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
      <Card className={cn(className)}>
        <CardContent className="space-y-1 p-3.5">
          <p className="text-sm font-semibold">{t('myPay.planTitle')}</p>
          <p className="text-xs text-muted-foreground">
            {t('myReports.planAskAdmin')}
          </p>
        </CardContent>
      </Card>
    );
  }

  const r = plan.resolved;
  const allLines = compensationPlanLines(plan, t);
  const workLines = allLines.slice(1);
  const rates = plan.serviceRates ?? [];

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
    plan.workerRole === 'driver'
      ? Truck
      : plan.workerRole === 'operator'
        ? Percent
        : Tags;

  return (
    <Card className={cn('overflow-hidden', className)}>
      <CardContent className="space-y-3 p-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-sm font-semibold leading-none">
              {t('myPay.planTitle')}
            </p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              {t('myPay.planCardHint')}
            </p>
          </div>
          {roleLabel ? (
            <Badge
              variant="muted"
              className="shrink-0 rounded-md px-1.5 py-0 text-[10px] font-normal"
            >
              {roleLabel}
            </Badge>
          ) : null}
        </div>

        <div className="flex items-center gap-2.5 rounded-md bg-muted/50 px-2.5 py-2">
          <div className="flex size-7 shrink-0 items-center justify-center rounded-md bg-sky-100 text-sky-600 dark:bg-sky-950/40 dark:text-sky-400">
            {r.wageType === 'daily' ? (
              <CalendarDays className="size-3.5" />
            ) : (
              <Coins className="size-3.5" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] text-muted-foreground">{baseLabel}</p>
            <p className="text-base font-semibold tabular-nums leading-tight">
              {baseValue ?? '—'}
              {baseValue ? (
                <span className="ml-1 text-[11px] font-normal text-muted-foreground">
                  {baseSuffix}
                </span>
              ) : null}
            </p>
          </div>
        </div>

        {workLines.length > 0 ? (
          <div className="space-y-1">
            <div className="flex items-center gap-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
              <WorkIcon className="size-3" />
              {t('myPay.planWorkTitle')}
            </div>
            <ul className="space-y-0.5">
              {workLines.map((line) => (
                <li
                  key={line}
                  className="border-l-2 border-primary/40 pl-2 text-xs leading-snug text-foreground/90"
                >
                  {line}
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {rates.length > 0 ? (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                <Tags className="size-3" />
                {t('myPay.serviceRatesTitle')}
              </div>
              <span className="text-[11px] text-muted-foreground">
                {t('myPay.serviceRatesCount', { count: rates.length })}
              </span>
            </div>
            <ul className="max-h-36 divide-y divide-border/60 overflow-y-auto rounded-md border border-border">
              {rates.map((row) => {
                const unit = serviceUnits[row.unitType] ?? row.unitType;
                return (
                  <li
                    key={row.serviceId}
                    className="flex items-center justify-between gap-2 px-2.5 py-1.5 text-xs"
                  >
                    <span className="min-w-0 truncate font-medium">
                      {row.serviceName}
                    </span>
                    <span className="shrink-0 tabular-nums text-muted-foreground">
                      <span className="font-semibold text-foreground">
                        {formatMoney(row.rate)}
                      </span>
                      /{unit}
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
