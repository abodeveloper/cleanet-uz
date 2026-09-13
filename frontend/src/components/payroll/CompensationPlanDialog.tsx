import { useState } from 'react';
import { useOnValueChange } from '@/hooks/useOnValueChange';
import { LoadingState } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { MoneyInput } from '@/components/ui/money-input';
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
  type CompensationPlan,
  type WageType,
  type PayModel,
} from '@/modules/payroll';
import { useTranslation } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { normalizeNumberInputValue } from '@/lib/number-format';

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

function formFromPlan(plan: CompensationPlan): FormState {
  return {
    wageType: plan.wageType ?? 'monthly',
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

function Field({
  label,
  suffix,
  value,
  onChange,
}: {
  label: string;
  suffix?: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div>
      <label className="mb-1 block text-xs font-medium text-muted-foreground">
        {label}
      </label>
      <div className="relative">
        <MoneyInput
          value={value}
          onChange={onChange}
          className={suffix ? 'pr-14' : undefined}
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
  const { roles } = useLabels();
  const { data, isLoading } = useCompensationPlan(open ? workerId ?? undefined : undefined);
  const update = useUpdateCompensationPlan(workerId ?? '');
  const [form, setForm] = useState<FormState | null>(() =>
    data ? formFromPlan(data) : null,
  );

  // Serverdan reja kelganda forma to'ldiriladi.
  useOnValueChange(data, (plan) => {
    if (plan) setForm(formFromPlan(plan));
  });

  const set = (patch: Partial<FormState>) =>
    setForm((prev) => (prev ? { ...prev, ...patch } : prev));

  const role = data?.workerRole;
  const showUnit =
    role === 'washer' ||
    role === 'packager' ||
    role === 'on_site_washer' ||
    role === 'manager';
  const showDriver = role === 'driver';
  const showOperator = role === 'operator';

  const handleSave = async () => {
    if (!form || !workerId) return;
    await update.mutateAsync({
      wageType: form.wageType,
      baseMonthly: Number(form.baseMonthly) || 0,
      dailyRate: Number(form.dailyRate) || 0,
      inheritRates: form.inheritRates,
      payModel: form.inheritRates ? null : form.payModel,
      percent: Number(form.percent) || 0,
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
      <DialogContent className="sm:max-w-lg">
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
            <DialogBody className="space-y-5">
              <p className="rounded-lg border border-sky-500/25 bg-sky-500/10 px-3 py-2 text-xs leading-relaxed text-sky-950 dark:text-sky-100">
                {t('compensationPlan.completedOnlyNote')}
              </p>

              <div>
                <p className="mb-2 text-sm font-medium">
                  {t('compensationPlan.wageType')}
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {(['monthly', 'daily'] as WageType[]).map((wt) => (
                    <button
                      key={wt}
                      type="button"
                      onClick={() => set({ wageType: wt })}
                      className={`rounded-lg border px-3 py-2 text-sm ${
                        form.wageType === wt
                          ? 'border-primary bg-primary/5 ring-1 ring-primary'
                          : 'border-border hover:bg-muted/40'
                      }`}
                    >
                      {wt === 'monthly'
                        ? t('compensationPlan.monthly')
                        : t('compensationPlan.daily')}
                    </button>
                  ))}
                </div>
              </div>

              {form.wageType === 'monthly' ? (
                <Field
                  label={t('compensationPlan.baseMonthly')}
                  suffix="so'm"
                  value={form.baseMonthly}
                  onChange={(v) => set({ baseMonthly: v })}
                />
              ) : (
                <Field
                  label={t('compensationPlan.dailyRate')}
                  suffix="so'm"
                  value={form.dailyRate}
                  onChange={(v) => set({ dailyRate: v })}
                />
              )}

              <label className="flex items-start gap-2.5 text-sm select-none">
                <Checkbox
                  className="mt-0.5"
                  checked={form.inheritRates}
                  onChange={(e) => set({ inheritRates: e.target.checked })}
                />
                <span>
                  <span className="font-medium">
                    {t('compensationPlan.inheritRates')}
                  </span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">
                    {t('compensationPlan.inheritRatesHint')}
                  </span>
                </span>
              </label>

              {!form.inheritRates && showUnit ? (
                <div className="space-y-3 border-t pt-4">
                  <div className="grid grid-cols-2 gap-2">
                    {(['per_unit', 'percent'] as PayModel[]).map((pm) => (
                      <button
                        key={pm}
                        type="button"
                        onClick={() => set({ payModel: pm })}
                        className={`rounded-lg border px-3 py-2 text-sm ${
                          form.payModel === pm
                            ? 'border-primary bg-primary/5 ring-1 ring-primary'
                            : 'border-border hover:bg-muted/40'
                        }`}
                      >
                        {pm === 'per_unit'
                          ? t('payrollSettings.model.perUnit')
                          : t('payrollSettings.model.percent')}
                      </button>
                    ))}
                  </div>
                  {form.payModel === 'percent' ? (
                    <Field
                      label={t('compensationPlan.percent')}
                      suffix="%"
                      value={form.percent}
                      onChange={(v) => set({ percent: v })}
                    />
                  ) : (
                    <p className="rounded-lg border border-border/60 bg-muted/40 px-3 py-2.5 text-xs leading-relaxed text-muted-foreground">
                      {t('compensationPlan.unitRatesOnService')}
                    </p>
                  )}
                </div>
              ) : null}

              {!form.inheritRates && showDriver ? (
                <div className="grid gap-3 border-t pt-4 sm:grid-cols-2">
                  <Field
                    label={t('payrollSettings.driverPickup')}
                    suffix="%"
                    value={form.driverPickupPercent}
                    onChange={(v) => set({ driverPickupPercent: v })}
                  />
                  <Field
                    label={t('payrollSettings.driverDelivery')}
                    suffix="%"
                    value={form.driverDeliveryPercent}
                    onChange={(v) => set({ driverDeliveryPercent: v })}
                  />
                </div>
              ) : null}

              {showOperator ? (
                <div className="space-y-3 border-t pt-4">
                  {!form.inheritRates ? (
                    <div className="grid gap-3 sm:grid-cols-2">
                      <Field
                        label={t('payrollSettings.operatorCommission')}
                        suffix="%"
                        value={form.operatorCommissionPercent}
                        onChange={(v) => set({ operatorCommissionPercent: v })}
                      />
                      <Field
                        label={t('payrollSettings.operatorPerOrder')}
                        value={form.operatorPerOrder}
                        onChange={(v) => set({ operatorPerOrder: v })}
                      />
                    </div>
                  ) : null}
                  <Field
                    label={t('compensationPlan.minOrderAmount')}
                    suffix="so'm"
                    value={form.operatorMinOrderAmount}
                    onChange={(v) => set({ operatorMinOrderAmount: v })}
                  />
                  <p className="text-xs text-muted-foreground">
                    {t('compensationPlan.minOrderAmountHint')}
                  </p>
                </div>
              ) : null}

              <p className="rounded-lg bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
                {t('compensationPlan.bonusHint')}
              </p>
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
