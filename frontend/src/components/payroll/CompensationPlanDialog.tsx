import { useState, type ReactNode } from 'react';
import {
  Check,
  Coins,
  Percent,
  Scale,
  Truck,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { useOnValueChange } from '@/hooks/useOnValueChange';
import {
  InfoCallout,
  LoadingState,
  segmentTabsShell,
  segmentTabsList,
  segmentTabsTrigger,
} from '@/components/common';
import { Button } from '@/components/ui/button';
import { MoneyInput } from '@/components/ui/money-input';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import {
  useCompensationPlan,
  useUpdateCompensationPlan,
  useServiceRates,
  rolePayFor,
  type CompensationPlan,
  type CompensationServiceRate,
  type WageType,
  type PayModel,
  type ServiceRateRow,
} from '@/modules/payroll';
import { useTranslation } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { normalizeNumberInputValue, formatNumber } from '@/lib/number-format';
import { cn } from '@/lib/utils';

type FormState = {
  wageType: WageType;
  baseMonthly: string;
  dailyRate: string;
  inheritRates: boolean;
  payModel: PayModel;
  percent: string;
  driverPickupPercent: string;
  driverDeliveryPercent: string;
  operatorCommissionPercent: string;
  operatorPerOrder: string;
  operatorMinOrderAmount: string;
};

function companyRateForRole(
  row: ServiceRateRow,
  role: string | undefined,
): number {
  if (role === 'packager') return Number(row.packagerRate) || 0;
  if (role === 'on_site_washer') {
    const onSite = Number(row.onSiteWasherRate) || 0;
    return onSite > 0 ? onSite : Number(row.washerRate) || 0;
  }
  return Number(row.washerRate) || 0;
}

function ratesFromPlan(plan: CompensationPlan): {
  wash: Record<string, string>;
  pack: Record<string, string>;
} {
  const wash: Record<string, string> = {};
  const pack: Record<string, string> = {};
  for (const row of plan.serviceRates ?? []) {
    wash[row.serviceId] =
      row.rate > 0 ? normalizeNumberInputValue(row.rate) : '';
    if (row.packRate != null && row.packRate > 0) {
      pack[row.serviceId] = normalizeNumberInputValue(row.packRate);
    }
  }
  return { wash, pack };
}

function formFromPlan(
  plan: CompensationPlan,
  allowWageNone: boolean,
): FormState {
  let wageType = plan.wageType ?? 'none';
  if (!allowWageNone && wageType === 'none') wageType = 'monthly';
  return {
    wageType,
    baseMonthly: normalizeNumberInputValue(plan.baseMonthly),
    dailyRate: normalizeNumberInputValue(plan.dailyRate),
    inheritRates: plan.inheritRates !== false,
    payModel: plan.payModel ?? plan.resolved?.payModel ?? 'per_unit',
    percent: normalizeNumberInputValue(plan.percent),
    driverPickupPercent: normalizeNumberInputValue(plan.driverPickupPercent),
    driverDeliveryPercent: normalizeNumberInputValue(plan.driverDeliveryPercent),
    operatorCommissionPercent: normalizeNumberInputValue(
      plan.operatorCommissionPercent,
    ),
    operatorPerOrder: normalizeNumberInputValue(plan.operatorPerOrder),
    operatorMinOrderAmount: normalizeNumberInputValue(
      plan.operatorMinOrderAmount,
    ),
  };
}

function ChoiceCard({
  active,
  icon: Icon,
  title,
  hint,
  onClick,
}: {
  active: boolean;
  icon: LucideIcon;
  title: string;
  hint: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'flex w-full items-center gap-3 rounded-xl border px-3.5 py-3 text-left transition-colors',
        active
          ? 'border-primary/40 bg-primary/10'
          : 'border-border/60 bg-muted/20 hover:bg-muted/35',
      )}
    >
      <div
        className={cn(
          'flex size-9 shrink-0 items-center justify-center rounded-lg',
          active
            ? 'bg-primary text-primary-foreground'
            : 'bg-primary/10 text-primary',
        )}
      >
        <Icon className="size-4" strokeWidth={1.75} />
      </div>
      <div className="min-w-0 flex-1 space-y-0.5">
        <p className="text-sm font-medium leading-snug">{title}</p>
        <p className="text-xs leading-relaxed text-muted-foreground">{hint}</p>
      </div>
      {active ? (
        <span
          className="flex size-5 shrink-0 items-center justify-center rounded-full border-2 border-primary bg-primary text-primary-foreground"
          aria-hidden
        >
          <Check className="size-3 stroke-3" />
        </span>
      ) : null}
    </button>
  );
}

function Panel({ children }: { children: ReactNode }) {
  return (
    <div className="overflow-hidden rounded-xl border border-border/60 bg-muted/20">
      {children}
    </div>
  );
}

function PanelHead({
  icon: Icon,
  title,
  hint,
  trailing,
}: {
  icon?: LucideIcon;
  title: string;
  hint?: string;
  trailing?: ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-border/50 px-4 py-3.5 dark:border-white/10">
      <div className="flex min-w-0 items-start gap-2.5">
        {Icon ? (
          <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Icon className="size-4" strokeWidth={1.75} />
          </span>
        ) : null}
        <div className="min-w-0 space-y-1">
          <p className="text-sm font-medium leading-snug tracking-tight">
            {title}
          </p>
          {hint ? (
            <p className="text-xs leading-relaxed text-muted-foreground">
              {hint}
            </p>
          ) : null}
        </div>
      </div>
      {trailing ? <div className="shrink-0 pt-0.5">{trailing}</div> : null}
    </div>
  );
}

function FieldRow({
  label,
  hint,
  suffix,
  value,
  onChange,
}: {
  label: string;
  hint?: string;
  suffix?: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0 space-y-1 sm:max-w-[55%]">
        <p className="text-sm font-medium leading-snug">{label}</p>
        {hint ? (
          <p className="text-xs leading-relaxed text-muted-foreground">{hint}</p>
        ) : null}
      </div>
      <div className="relative w-full sm:w-44">
        <MoneyInput
          value={value}
          onChange={onChange}
          className={suffix ? 'pr-12' : undefined}
        />
        {suffix ? (
          <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-muted-foreground">
            {suffix}
          </span>
        ) : null}
      </div>
    </div>
  );
}

export function CompensationPlanDialog({
  workerId,
  workerName,
  open,
  onOpenChange,
}: {
  workerId: string | null;
  workerName: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const { roles, serviceUnits } = useLabels();
  const { data, isLoading } = useCompensationPlan(
    open ? (workerId ?? undefined) : undefined,
  );
  const { data: companyRates } = useServiceRates();
  const update = useUpdateCompensationPlan(workerId ?? '');
  const role = data?.workerRole;
  const paySpec = rolePayFor(role);

  const [form, setForm] = useState<FormState | null>(() =>
    data ? formFromPlan(data, paySpec.allowWageNone) : null,
  );
  const [serviceRateEdits, setServiceRateEdits] = useState<
    Record<string, string>
  >(() => (data ? ratesFromPlan(data).wash : {}));
  const [packRateEdits, setPackRateEdits] = useState<Record<string, string>>(
    () => (data ? ratesFromPlan(data).pack : {}),
  );

  useOnValueChange(data, (plan) => {
    if (plan) {
      const spec = rolePayFor(plan.workerRole);
      setForm(formFromPlan(plan, spec.allowWageNone));
      const rates = ratesFromPlan(plan);
      setServiceRateEdits(rates.wash);
      setPackRateEdits(rates.pack);
    }
  });

  const set = (patch: Partial<FormState>) =>
    setForm((prev) => (prev ? { ...prev, ...patch } : prev));

  const showUnit = paySpec.unitLabor;
  const showDriver = paySpec.driver;
  const showOperator = paySpec.operator;
  const showWorkRates = showUnit || showDriver || showOperator;
  const dualLabor = paySpec.dualLabor;

  const roleHintKey =
    role === 'cashier'
      ? 'compensationPlan.roleHintCashier'
      : role === 'company_admin'
        ? 'compensationPlan.roleHintAdmin'
        : role === 'manager'
          ? 'compensationPlan.roleHintManager'
          : role === 'driver'
            ? 'compensationPlan.roleHintDriver'
            : role === 'operator'
              ? 'compensationPlan.roleHintOperator'
              : showUnit
                ? 'compensationPlan.roleHintUnit'
                : null;

  const customUnitRows: CompensationServiceRate[] = (() => {
    if (!form || form.inheritRates || form.payModel !== 'per_unit' || !showUnit) {
      return [];
    }
    const fromPlan = data?.serviceRates ?? [];
    if (fromPlan.length) {
      return fromPlan.map((row) => ({
        ...row,
        rate: Number(serviceRateEdits[row.serviceId] ?? row.rate) || 0,
        packRate:
          dualLabor
            ? Number(
                packRateEdits[row.serviceId] ??
                  row.packRate ??
                  row.companyPackRate ??
                  0,
              ) || 0
            : row.packRate,
      }));
    }
    const catalog = (companyRates?.rows ?? []).filter((row) => {
      if (role === 'on_site_washer') {
        return (
          row.fulfillmentScope === 'on_site' || row.fulfillmentScope === 'both'
        );
      }
      return (
        !row.fulfillmentScope ||
        row.fulfillmentScope === 'workshop' ||
        row.fulfillmentScope === 'both'
      );
    });
    return catalog.map((row) => {
      const companyRate = companyRateForRole(row, role);
      const edited = serviceRateEdits[row.serviceId];
      const packEdited = packRateEdits[row.serviceId];
      const companyPack = Number(row.packagerRate) || 0;
      return {
        serviceId: row.serviceId,
        serviceName: row.serviceName,
        unitType: row.unitType,
        companyRate,
        rate:
          edited != null && edited !== ''
            ? Number(edited) || 0
            : companyRate,
        overridden: edited != null && edited !== '',
        ...(dualLabor
          ? {
              companyPackRate: companyPack,
              packRate:
                packEdited != null && packEdited !== ''
                  ? Number(packEdited) || 0
                  : companyPack,
              packOverridden: packEdited != null && packEdited !== '',
            }
          : {}),
      };
    });
  })();

  const handleSave = async () => {
    if (!form || !workerId) return;
    const workOnly = form.wageType === 'none' && paySpec.allowWageNone;
    const customUnit =
      showUnit && !form.inheritRates && form.payModel === 'per_unit';
    const overrides = customUnit
      ? customUnitRows.flatMap((row) => {
          const washRate =
            Number(
              serviceRateEdits[row.serviceId] ??
                (row.rate > 0 ? row.rate : row.companyRate ?? 0),
            ) || 0;
          const items: {
            serviceId: string;
            rate: number;
            side?: 'wash' | 'pack' | 'on_site';
          }[] = [
            {
              serviceId: row.serviceId,
              rate: washRate,
              side:
                role === 'packager'
                  ? 'pack'
                  : role === 'on_site_washer'
                    ? 'on_site'
                    : 'wash',
            },
          ];
          if (dualLabor) {
            items.push({
              serviceId: row.serviceId,
              rate:
                Number(
                  packRateEdits[row.serviceId] ??
                    row.packRate ??
                    row.companyPackRate ??
                    0,
                ) || 0,
              side: 'pack',
            });
          }
          return items;
        })
      : undefined;

    await update.mutateAsync({
      wageType: workOnly
        ? 'none'
        : form.wageType === 'none'
          ? 'monthly'
          : form.wageType,
      baseMonthly: workOnly
        ? 0
        : form.wageType === 'monthly' ||
            (!paySpec.allowWageNone && form.wageType === 'none')
          ? Number(form.baseMonthly) || 0
          : 0,
      dailyRate: workOnly
        ? 0
        : form.wageType === 'daily'
          ? Number(form.dailyRate) || 0
          : 0,
      inheritRates: showWorkRates ? form.inheritRates : true,
      payModel: showWorkRates && !form.inheritRates ? form.payModel : null,
      percent: Number(form.percent) || 0,
      serviceRateOverrides: overrides,
      driverPickupPercent: Number(form.driverPickupPercent) || 0,
      driverDeliveryPercent: Number(form.driverDeliveryPercent) || 0,
      operatorCommissionPercent: Number(form.operatorCommissionPercent) || 0,
      operatorPerOrder: Number(form.operatorPerOrder) || 0,
      operatorMinOrderAmount: Number(form.operatorMinOrderAmount) || 0,
    });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{t('compensationPlan.title')}</DialogTitle>
          <DialogDescription>
            {workerName}
            {role ? ` · ${roles[role] ?? role}` : ''}
          </DialogDescription>
        </DialogHeader>

        {isLoading || !form ? (
          <DialogBody>
            <LoadingState bare />
          </DialogBody>
        ) : (
          <>
            <DialogBody className="space-y-4">
              <InfoCallout>{t('compensationPlan.completedOnlyNote')}</InfoCallout>
              {roleHintKey ? (
                <InfoCallout tone="primary">{t(roleHintKey)}</InfoCallout>
              ) : null}

              <div className="space-y-2">
                <p className="text-sm font-medium">
                  {t('compensationPlan.wageType')}
                </p>
                <div className={segmentTabsShell}>
                  <Tabs
                    value={form.wageType}
                    onValueChange={(v) => set({ wageType: v as WageType })}
                  >
                    <TabsList className={segmentTabsList}>
                      {paySpec.allowWageNone ? (
                        <TabsTrigger
                          value="none"
                          className={segmentTabsTrigger}
                        >
                          {t('compensationPlan.none')}
                        </TabsTrigger>
                      ) : null}
                      <TabsTrigger
                        value="monthly"
                        className={segmentTabsTrigger}
                      >
                        {t('compensationPlan.monthly')}
                      </TabsTrigger>
                      <TabsTrigger value="daily" className={segmentTabsTrigger}>
                        {t('compensationPlan.daily')}
                      </TabsTrigger>
                    </TabsList>
                  </Tabs>
                </div>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {form.wageType === 'none'
                    ? t('compensationPlan.noneHint')
                    : form.wageType === 'monthly'
                      ? t('compensationPlan.monthlyHint')
                      : t('compensationPlan.dailyHint')}
                </p>
              </div>

              {form.wageType !== 'none' ? (
              <Panel>
                <PanelHead
                  icon={Wallet}
                  title={
                    form.wageType === 'monthly'
                      ? t('compensationPlan.baseMonthly')
                      : t('compensationPlan.dailyRate')
                  }
                  hint={t('compensationPlan.basePanelHint')}
                />
                <div className="divide-y divide-border/50 dark:divide-white/10">
                  {form.wageType === 'monthly' ? (
                    <FieldRow
                      label={t('compensationPlan.baseMonthly')}
                      suffix="so'm"
                      value={form.baseMonthly}
                      onChange={(v) => set({ baseMonthly: v })}
                    />
                  ) : (
                    <FieldRow
                      label={t('compensationPlan.dailyRate')}
                      suffix="so'm"
                      value={form.dailyRate}
                      onChange={(v) => set({ dailyRate: v })}
                    />
                  )}
                </div>
              </Panel>
              ) : null}

              {showWorkRates ? (
                <Panel>
                  <PanelHead
                    icon={showDriver ? Truck : Scale}
                    title={t('compensationPlan.ratesTitle')}
                    hint={
                      form.inheritRates
                        ? t('compensationPlan.ratesCompanyHint')
                        : t('compensationPlan.ratesCustomHint')
                    }
                  />
                  <div className="space-y-0 divide-y divide-border/50 dark:divide-white/10">
                    <div className="flex items-start justify-between gap-3 px-4 py-3.5">
                      <div className="min-w-0 space-y-1 pr-2">
                        <p className="text-sm font-medium leading-snug">
                          {t('compensationPlan.inheritRates')}
                        </p>
                        <p className="text-xs leading-relaxed text-muted-foreground">
                          {t('compensationPlan.inheritRatesHint')}
                        </p>
                      </div>
                      <Switch
                        className="mt-0.5 shrink-0"
                        checked={form.inheritRates}
                        onCheckedChange={(v) => {
                          set({ inheritRates: v });
                          if (
                            !v &&
                            Object.keys(serviceRateEdits).length === 0 &&
                            companyRates?.rows?.length
                          ) {
                            const next: Record<string, string> = {};
                            const packNext: Record<string, string> = {};
                            for (const row of companyRates.rows) {
                              const rate = companyRateForRole(row, role);
                              if (rate > 0) {
                                next[row.serviceId] =
                                  normalizeNumberInputValue(rate);
                              }
                              if (dualLabor && Number(row.packagerRate) > 0) {
                                packNext[row.serviceId] =
                                  normalizeNumberInputValue(row.packagerRate);
                              }
                            }
                            setServiceRateEdits(next);
                            if (dualLabor) setPackRateEdits(packNext);
                          }
                        }}
                        aria-label={t('compensationPlan.inheritRates')}
                      />
                    </div>

                    {!form.inheritRates && showUnit ? (
                      <div className="space-y-3 px-4 py-3.5">
                        <div className="grid gap-2.5">
                          <ChoiceCard
                            active={form.payModel === 'per_unit'}
                            icon={Coins}
                            title={t('payrollSettings.model.perUnit')}
                            hint={t('payrollSettings.model.perUnitHint')}
                            onClick={() => set({ payModel: 'per_unit' })}
                          />
                          <ChoiceCard
                            active={form.payModel === 'percent'}
                            icon={Percent}
                            title={t('payrollSettings.model.percent')}
                            hint={t('payrollSettings.model.percentHint')}
                            onClick={() => set({ payModel: 'percent' })}
                          />
                        </div>
                        {form.payModel === 'percent' ? (
                          <div className="space-y-1.5">
                            <p className="text-xs font-medium text-muted-foreground">
                              {dualLabor
                                ? t('compensationPlan.percentWash')
                                : t('compensationPlan.percent')}
                            </p>
                            <div className="relative">
                              <MoneyInput
                                value={form.percent}
                                onChange={(v) => set({ percent: v })}
                                className="pr-12"
                              />
                              <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-muted-foreground">
                                %
                              </span>
                            </div>
                            {dualLabor ? (
                              <p className="text-[11px] leading-relaxed text-muted-foreground">
                                {t('compensationPlan.percentPackHint')}
                              </p>
                            ) : null}
                          </div>
                        ) : customUnitRows.length === 0 ? (
                          <p className="rounded-lg border border-border/50 bg-background/60 px-3 py-2.5 text-xs leading-relaxed text-muted-foreground">
                            {t('compensationPlan.unitRatesEmpty')}
                          </p>
                        ) : (
                          <div className="space-y-2">
                            <p className="text-xs leading-relaxed text-muted-foreground">
                              {dualLabor
                                ? t('compensationPlan.unitRatesDualHint')
                                : t('compensationPlan.unitRatesCustomHint')}
                            </p>
                            <div className="divide-y divide-border/50 overflow-hidden rounded-lg border border-border/50 dark:divide-white/10">
                              {customUnitRows.map((row) => {
                                const unit =
                                  serviceUnits[row.unitType] ?? row.unitType;
                                const value =
                                  serviceRateEdits[row.serviceId] ??
                                  (row.rate > 0
                                    ? normalizeNumberInputValue(row.rate)
                                    : '');
                                const packValue =
                                  packRateEdits[row.serviceId] ??
                                  (row.packRate != null && row.packRate > 0
                                    ? normalizeNumberInputValue(row.packRate)
                                    : '');
                                return (
                                  <div
                                    key={row.serviceId}
                                    className="space-y-2 px-3 py-2.5"
                                  >
                                    <p className="truncate text-sm font-medium">
                                      {row.serviceName}
                                    </p>
                                    <div
                                      className={cn(
                                        'grid gap-2',
                                        dualLabor
                                          ? 'sm:grid-cols-2'
                                          : 'sm:grid-cols-1',
                                      )}
                                    >
                                      <div className="space-y-1">
                                        {dualLabor ? (
                                          <p className="text-[11px] text-muted-foreground">
                                            {t('compensationPlan.sideWash')}
                                            {row.companyRate != null &&
                                            row.companyRate > 0
                                              ? ` · ${t(
                                                  'compensationPlan.companyRateHint',
                                                  {
                                                    rate: formatNumber(
                                                      row.companyRate,
                                                    ),
                                                    unit,
                                                  },
                                                )}`
                                              : ''}
                                          </p>
                                        ) : row.companyRate != null &&
                                          row.companyRate > 0 ? (
                                          <p className="text-[11px] text-muted-foreground">
                                            {t(
                                              'compensationPlan.companyRateHint',
                                              {
                                                rate: formatNumber(
                                                  row.companyRate,
                                                ),
                                                unit,
                                              },
                                            )}
                                          </p>
                                        ) : null}
                                        <div className="relative">
                                          <MoneyInput
                                            value={value}
                                            onChange={(v) =>
                                              setServiceRateEdits((prev) => ({
                                                ...prev,
                                                [row.serviceId]: v,
                                              }))
                                            }
                                            className="pr-14"
                                          />
                                          <span className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center text-[11px] text-muted-foreground">
                                            /{unit}
                                          </span>
                                        </div>
                                      </div>
                                      {dualLabor ? (
                                        <div className="space-y-1">
                                          <p className="text-[11px] text-muted-foreground">
                                            {t('compensationPlan.sidePack')}
                                            {row.companyPackRate != null &&
                                            row.companyPackRate > 0
                                              ? ` · ${t(
                                                  'compensationPlan.companyRateHint',
                                                  {
                                                    rate: formatNumber(
                                                      row.companyPackRate,
                                                    ),
                                                    unit,
                                                  },
                                                )}`
                                              : ''}
                                          </p>
                                          <div className="relative">
                                            <MoneyInput
                                              value={packValue}
                                              onChange={(v) =>
                                                setPackRateEdits((prev) => ({
                                                  ...prev,
                                                  [row.serviceId]: v,
                                                }))
                                              }
                                              className="pr-14"
                                            />
                                            <span className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center text-[11px] text-muted-foreground">
                                              /{unit}
                                            </span>
                                          </div>
                                        </div>
                                      ) : null}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    ) : null}

                    {!form.inheritRates && showDriver ? (
                      <div className="divide-y divide-border/50 dark:divide-white/10">
                        <FieldRow
                          label={t('payrollSettings.driverPickup')}
                          suffix="%"
                          value={form.driverPickupPercent}
                          onChange={(v) => set({ driverPickupPercent: v })}
                        />
                        <FieldRow
                          label={t('payrollSettings.driverDelivery')}
                          suffix="%"
                          value={form.driverDeliveryPercent}
                          onChange={(v) => set({ driverDeliveryPercent: v })}
                        />
                      </div>
                    ) : null}

                    {showOperator ? (
                      <div className="divide-y divide-border/50 dark:divide-white/10">
                        {!form.inheritRates ? (
                          <>
                            <FieldRow
                              label={t('payrollSettings.operatorCommission')}
                              suffix="%"
                              value={form.operatorCommissionPercent}
                              onChange={(v) =>
                                set({ operatorCommissionPercent: v })
                              }
                            />
                            <FieldRow
                              label={t('payrollSettings.operatorPerOrder')}
                              suffix="so'm"
                              value={form.operatorPerOrder}
                              onChange={(v) => set({ operatorPerOrder: v })}
                            />
                            <FieldRow
                              label={t('compensationPlan.minOrderAmount')}
                              hint={t('compensationPlan.minOrderAmountHint')}
                              suffix="so'm"
                              value={form.operatorMinOrderAmount}
                              onChange={(v) =>
                                set({ operatorMinOrderAmount: v })
                              }
                            />
                          </>
                        ) : (
                          <p className="px-4 py-3 text-xs leading-relaxed text-muted-foreground">
                            {t('compensationPlan.ratesCompanyHint')}
                          </p>
                        )}
                      </div>
                    ) : null}
                  </div>
                </Panel>
              ) : null}

              <InfoCallout tone="primary">
                {t('compensationPlan.bonusHint')}
              </InfoCallout>
            </DialogBody>

            <DialogFooter>
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                {t('common.actions.cancel')}
              </Button>
              <Button onClick={handleSave} disabled={update.isPending}>
                {update.isPending
                  ? t('common.actions.saving')
                  : t('common.actions.save')}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
