import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Coins,
  Headphones,
  Info,
  Percent,
  RefreshCw,
  Truck,
  TriangleAlert,
  type LucideIcon,
} from 'lucide-react';
import { useOnValueChange } from '@/hooks/useOnValueChange';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { MoneyInput } from '@/components/ui/money-input';
import { Switch } from '@/components/ui/switch';
import {
  usePayrollSettings,
  useServiceRates,
  useUpdatePayrollSettings,
  useUpdateServiceRates,
  type PayModel,
  type RewashPenaltyMode,
  type ServiceRateRow,
} from '@/modules/payroll';
import { useTranslation } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { normalizeNumberInputValue } from '@/lib/number-format';
import { cn } from '@/lib/utils';

type RateField = 'washerRate' | 'packagerRate' | 'onSiteWasherRate';
type RateEdits = Record<string, Partial<Record<RateField, string>>>;

const rateToInput = (value: number) =>
  value > 0 ? normalizeNumberInputValue(value) : '';

const rateValue = (edits: RateEdits, row: ServiceRateRow, field: RateField) =>
  edits[row.serviceId]?.[field] ?? rateToInput(Number(row[field]) || 0);

type FormState = {
  payModel: PayModel;
  washerPercent: string;
  packagerPercent: string;
  driverPickupPercent: string;
  driverDeliveryPercent: string;
  operatorCommissionPercent: string;
  operatorPerOrder: string;
  operatorMinOrderAmount: string;
  rewashPenaltyMode: RewashPenaltyMode;
  rewashPenaltyEnabled: boolean;
  rewashPenaltyFixed: string;
  rewashFreeQuota: string;
  rewashRateThresholdPercent: string;
  rewashSplitInternalWasherPercent: string;
  rewashSplitClientWasherPercent: string;
};

const EMPTY: FormState = {
  payModel: 'per_unit',
  washerPercent: '',
  packagerPercent: '',
  driverPickupPercent: '',
  driverDeliveryPercent: '',
  operatorCommissionPercent: '',
  operatorPerOrder: '',
  operatorMinOrderAmount: '',
  rewashPenaltyMode: 'per_return',
  rewashPenaltyEnabled: false,
  rewashPenaltyFixed: '',
  rewashFreeQuota: '0',
  rewashRateThresholdPercent: '0',
  rewashSplitInternalWasherPercent: '100',
  rewashSplitClientWasherPercent: '60',
};

const REWASH_MODES: RewashPenaltyMode[] = [
  'per_return',
  'free_quota',
  'rate_threshold',
  'flat_if_any',
];

function CardSection({
  icon: Icon,
  title,
  description,
  action,
  children,
}: {
  icon: LucideIcon;
  title: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Icon className="size-4" />
            </span>
            <div className="min-w-0">
              <CardTitle>{title}</CardTitle>
              {description ? (
                <CardDescription className="mt-1">{description}</CardDescription>
              ) : null}
            </div>
          </div>
          {action}
        </div>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

function RateField({
  label,
  suffix,
  value,
  onChange,
}: {
  label: string;
  suffix: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div>
      <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
        {label}
      </label>
      <div className="relative">
        <MoneyInput value={value} onChange={onChange} className="h-9 pr-14" />
        <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-muted-foreground">
          {suffix}
        </span>
      </div>
    </div>
  );
}

function RateCell({
  unit,
  value,
  onChange,
}: {
  unit: string;
  value: string;
  onChange: (v: string) => void;
}) {
  const isUnset = !Number(value);
  return (
    <div className="relative">
      <MoneyInput
        value={value}
        onChange={onChange}
        placeholder="—"
        className={cn(
          'h-9 border border-border/80 bg-card pr-16 shadow-none',
          'hover:border-border focus-visible:bg-card',
          isUnset &&
            'border-amber-400 bg-amber-50/50 dark:border-amber-700 dark:bg-amber-950/20',
        )}
      />
      <span className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center text-[11px] tabular-nums text-muted-foreground">
        /{unit}
      </span>
    </div>
  );
}

function ServiceRatesPanel({
  rows,
  edits,
  onChange,
  isLoading,
}: {
  rows: ServiceRateRow[];
  edits: RateEdits;
  onChange: (serviceId: string, field: RateField, value: string) => void;
  isLoading: boolean;
}) {
  const { t } = useTranslation();
  const { serviceUnits } = useLabels();

  if (isLoading) {
    return (
      <p className="text-sm text-muted-foreground">{t('common.loading')}</p>
    );
  }

  const missing = rows.filter(
    (row) =>
      !Number(rateValue(edits, row, 'washerRate')) ||
      !Number(rateValue(edits, row, 'packagerRate')),
  ).length;

  return (
    <div className="space-y-3">
      {missing > 0 ? (
        <div className="flex items-start gap-2 rounded-xl border border-amber-200/90 bg-amber-50/90 px-3.5 py-2.5 text-[13px] leading-relaxed text-amber-950 dark:border-amber-900/50 dark:bg-amber-950/35 dark:text-amber-100">
          <TriangleAlert className="mt-0.5 size-3.5 shrink-0" />
          <span>
            {t('payrollSettings.serviceRatesMissing', { count: missing })}
          </span>
        </div>
      ) : null}

      {rows.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border/70 px-4 py-8 text-center text-sm text-muted-foreground">
          {t('payrollSettings.serviceRatesEmpty')}
        </p>
      ) : (
        <div className="overflow-hidden rounded-xl border border-border bg-card">
          <table className="w-full min-w-[680px] text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/70 text-left text-xs text-muted-foreground">
                <th className="px-3.5 py-2.5 font-medium">
                  {t('payrollSettings.serviceRatesService')}
                </th>
                <th className="w-[22%] px-3.5 py-2.5 font-medium">
                  {t('payrollSettings.washer')}
                </th>
                <th className="w-[22%] px-3.5 py-2.5 font-medium">
                  {t('payrollSettings.packager')}
                </th>
                <th className="w-[22%] px-3.5 py-2.5 font-medium">
                  {t('payrollSettings.onSiteWasher')}
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const unit = serviceUnits[row.unitType] ?? row.unitType;
                return (
                  <tr
                    key={row.serviceId}
                    className="border-b border-border/70 last:border-b-0 transition-colors hover:bg-muted/30"
                  >
                    <td className="px-3.5 py-2.5 align-middle">
                      <div className="font-medium leading-snug text-foreground">
                        {row.serviceName}
                      </div>
                      <div className="mt-0.5 text-[11px] text-muted-foreground">
                        {unit}
                      </div>
                    </td>
                    <td className="px-3.5 py-2">
                      <RateCell
                        unit={unit}
                        value={rateValue(edits, row, 'washerRate')}
                        onChange={(v) =>
                          onChange(row.serviceId, 'washerRate', v)
                        }
                      />
                    </td>
                    <td className="px-3.5 py-2">
                      <RateCell
                        unit={unit}
                        value={rateValue(edits, row, 'packagerRate')}
                        onChange={(v) =>
                          onChange(row.serviceId, 'packagerRate', v)
                        }
                      />
                    </td>
                    <td className="px-3.5 py-2">
                      <RateCell
                        unit={unit}
                        value={rateValue(edits, row, 'onSiteWasherRate')}
                        onChange={(v) =>
                          onChange(row.serviceId, 'onSiteWasherRate', v)
                        }
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function PayrollRatesTab() {
  const { t } = useTranslation();
  const { data, isLoading } = usePayrollSettings();
  const update = useUpdatePayrollSettings();
  const { data: serviceRates, isLoading: ratesLoading } = useServiceRates();
  const updateRates = useUpdateServiceRates();
  const [form, setForm] = useState<FormState>(EMPTY);
  const [rateEdits, setRateEdits] = useState<RateEdits>({});

  const rateRows = serviceRates?.rows ?? [];

  // Serverdan sozlamalar kelganda forma to'ldiriladi.
  useOnValueChange(data, (settings) => {
    if (settings) {
      setForm({
        payModel: settings.payModel,
        washerPercent: normalizeNumberInputValue(settings.washerPercent),
        packagerPercent: normalizeNumberInputValue(settings.packagerPercent),
        driverPickupPercent: normalizeNumberInputValue(
          settings.driverPickupPercent,
        ),
        driverDeliveryPercent: normalizeNumberInputValue(
          settings.driverDeliveryPercent,
        ),
        operatorCommissionPercent: normalizeNumberInputValue(
          settings.operatorCommissionPercent,
        ),
        operatorPerOrder: normalizeNumberInputValue(settings.operatorPerOrder),
        operatorMinOrderAmount: normalizeNumberInputValue(
          settings.operatorMinOrderAmount,
        ),
        rewashPenaltyMode: settings.rewashPenaltyMode ?? 'per_return',
        rewashPenaltyEnabled: settings.rewashPenaltyEnabled ?? false,
        rewashPenaltyFixed: normalizeNumberInputValue(settings.rewashPenaltyFixed),
        rewashFreeQuota: normalizeNumberInputValue(
          String(settings.rewashFreeQuota ?? 0),
        ),
        rewashRateThresholdPercent: normalizeNumberInputValue(
          settings.rewashRateThresholdPercent,
        ),
        rewashSplitInternalWasherPercent: normalizeNumberInputValue(
          settings.rewashSplitInternalWasherPercent ?? '100',
        ),
        rewashSplitClientWasherPercent: normalizeNumberInputValue(
          settings.rewashSplitClientWasherPercent ?? '60',
        ),
      });
    }
  });

  const set = (patch: Partial<FormState>) =>
    setForm((prev) => ({ ...prev, ...patch }));

  const setRate = (serviceId: string, field: RateField, value: string) =>
    setRateEdits((prev) => ({
      ...prev,
      [serviceId]: { ...prev[serviceId], [field]: value },
    }));

  const changedRates = () =>
    rateRows.flatMap((row) => {
      const washerRate = Number(rateValue(rateEdits, row, 'washerRate')) || 0;
      const packagerRate =
        Number(rateValue(rateEdits, row, 'packagerRate')) || 0;
      const onSiteWasherRate =
        Number(rateValue(rateEdits, row, 'onSiteWasherRate')) || 0;
      const unchanged =
        washerRate === row.washerRate &&
        packagerRate === row.packagerRate &&
        onSiteWasherRate === (row.onSiteWasherRate ?? 0);
      return unchanged
        ? []
        : [
            {
              serviceId: row.serviceId,
              washerRate,
              packagerRate,
              onSiteWasherRate,
            },
          ];
    });

  const handleSave = async () => {
    const rates = changedRates();
    if (rates.length) {
      try {
        await updateRates.mutateAsync(rates);
        setRateEdits({});
      } catch {
        return;
      }
    }
    update.mutate({
      payModel: form.payModel,
      washerPercent: Number(form.washerPercent) || 0,
      packagerPercent: Number(form.packagerPercent) || 0,
      driverPickupPercent: Number(form.driverPickupPercent) || 0,
      driverDeliveryPercent: Number(form.driverDeliveryPercent) || 0,
      operatorCommissionPercent: Number(form.operatorCommissionPercent) || 0,
      operatorPerOrder: Number(form.operatorPerOrder) || 0,
      operatorMinOrderAmount: Number(form.operatorMinOrderAmount) || 0,
      rewashPenaltyMode: form.rewashPenaltyMode,
      rewashPenaltyEnabled: form.rewashPenaltyEnabled,
      rewashPenaltyFixed: Number(form.rewashPenaltyFixed) || 0,
      rewashFreeQuota:
        form.rewashPenaltyMode === 'flat_if_any'
          ? Math.max(1, Number(form.rewashFreeQuota) || 1)
          : Number(form.rewashFreeQuota) || 0,
      rewashRateThresholdPercent: Number(form.rewashRateThresholdPercent) || 0,
      rewashSplitInternalWasherPercent: Math.min(
        100,
        Math.max(0, Number(form.rewashSplitInternalWasherPercent) || 0),
      ),
      rewashSplitClientWasherPercent: Math.min(
        100,
        Math.max(0, Number(form.rewashSplitClientWasherPercent) || 0),
      ),
    });
  };

  if (isLoading) {
    return (
      <p className="text-sm text-muted-foreground">{t('common.loading')}</p>
    );
  }

  const isPerUnit = form.payModel === 'per_unit';
  const isSaving = update.isPending || updateRates.isPending;
  const packagerFrom = (washerPct: string) =>
    Math.max(0, 100 - (Number(washerPct) || 0));

  return (
    <div className="space-y-5">
      <div className="flex gap-3 rounded-xl border border-sky-500/25 bg-sky-500/10 px-3.5 py-3 text-sm text-sky-950 dark:text-sky-100">
        <Info className="mt-0.5 size-4 shrink-0 text-sky-600 dark:text-sky-400" />
        <p className="text-xs leading-relaxed opacity-95">
          {t('payrollSettings.completedOnlyRule')}
        </p>
      </div>

      <CardSection
        icon={Coins}
        title={t('payrollSettings.model.label')}
        description={t('payrollSettings.description')}
      >
        <div className="space-y-5">
          <div className="grid gap-2.5 sm:grid-cols-2">
            {(
              [
                {
                  id: 'per_unit' as const,
                  icon: Coins,
                  title: t('payrollSettings.model.perUnit'),
                  note: t('payrollSettings.model.perUnitHint'),
                },
                {
                  id: 'percent' as const,
                  icon: Percent,
                  title: t('payrollSettings.model.percent'),
                  note: t('payrollSettings.model.percentHint'),
                },
              ] as const
            ).map(({ id, icon: Icon, title, note }) => {
              const active = form.payModel === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => set({ payModel: id })}
                  className={cn(
                    'flex items-start gap-3 rounded-2xl border p-4 text-left transition-all',
                    active
                      ? 'border-primary bg-primary/[0.06] shadow-sm ring-1 ring-primary'
                      : 'border-border/70 hover:border-border hover:bg-muted/35',
                  )}
                >
                  <span
                    className={cn(
                      'flex size-9 shrink-0 items-center justify-center rounded-xl',
                      active
                        ? 'bg-primary text-primary-foreground'
                        : 'bg-muted text-muted-foreground',
                    )}
                  >
                    <Icon className="size-4" />
                  </span>
                  <span className="min-w-0 pt-0.5">
                    <span className="block text-sm font-semibold">{title}</span>
                    <span className="mt-0.5 block text-[13px] leading-relaxed text-muted-foreground">
                      {note}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>

          <div className="space-y-3 border-t border-border/50 pt-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-medium text-foreground">
                  {isPerUnit
                    ? t('payrollSettings.serviceRatesTitle')
                    : t('payrollSettings.model.percent')}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {isPerUnit
                    ? t('payrollSettings.serviceRatesHint')
                    : t('payrollSettings.model.percentHint')}
                </p>
              </div>
              {isPerUnit ? (
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8 shrink-0"
                  asChild
                >
                  <Link to="/services">
                    {t('payrollSettings.serviceRatesManage')}
                    <ArrowRight className="size-3.5" />
                  </Link>
                </Button>
              ) : null}
            </div>

            {isPerUnit ? (
              <ServiceRatesPanel
                rows={rateRows}
                edits={rateEdits}
                onChange={setRate}
                isLoading={ratesLoading}
              />
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                <RateField
                  label={t('payrollSettings.washer')}
                  suffix="%"
                  value={form.washerPercent}
                  onChange={(v) => set({ washerPercent: v })}
                />
                <RateField
                  label={t('payrollSettings.packager')}
                  suffix="%"
                  value={form.packagerPercent}
                  onChange={(v) => set({ packagerPercent: v })}
                />
              </div>
            )}
          </div>
        </div>
      </CardSection>

      <CardSection
        icon={Truck}
        title={t('payrollSettings.driver')}
        description={t('payrollSettings.driverHint')}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <RateField
            label={t('payrollSettings.driverPickup')}
            suffix="%"
            value={form.driverPickupPercent}
            onChange={(v) => set({ driverPickupPercent: v })}
          />
          <RateField
            label={t('payrollSettings.driverDelivery')}
            suffix="%"
            value={form.driverDeliveryPercent}
            onChange={(v) => set({ driverDeliveryPercent: v })}
          />
        </div>
      </CardSection>

      <CardSection
        icon={Headphones}
        title={t('payrollSettings.operator')}
        description={t('payrollSettings.operatorHint')}
      >
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <RateField
              label={t('payrollSettings.operatorCommission')}
              suffix="%"
              value={form.operatorCommissionPercent}
              onChange={(v) => set({ operatorCommissionPercent: v })}
            />
            <RateField
              label={t('payrollSettings.operatorPerOrder')}
              suffix={t('payrollSettings.sumPerOrder')}
              value={form.operatorPerOrder}
              onChange={(v) => set({ operatorPerOrder: v })}
            />
            <RateField
              label={t('payrollSettings.operatorMinOrder')}
              suffix="so'm"
              value={form.operatorMinOrderAmount}
              onChange={(v) => set({ operatorMinOrderAmount: v })}
            />
          </div>
          <p className="text-[13px] leading-relaxed text-muted-foreground">
            {t('payrollSettings.operatorMinOrderHint')}
          </p>
        </div>
      </CardSection>

      <CardSection
        icon={RefreshCw}
        title={t('payrollSettings.rewashPenalty')}
        description={t('payrollSettings.rewashPenaltyHint')}
        action={
          <div className="flex shrink-0 items-center gap-2 rounded-full border border-border/60 bg-muted/30 px-2.5 py-1">
            <span className="text-xs text-muted-foreground">
              {form.rewashPenaltyEnabled
                ? t('payrollSettings.rewashPenaltyOn')
                : t('payrollSettings.rewashPenaltyOff')}
            </span>
            <Switch
              checked={form.rewashPenaltyEnabled}
              onCheckedChange={(v) => set({ rewashPenaltyEnabled: v })}
              aria-label={t('payrollSettings.rewashPenalty')}
            />
          </div>
        }
      >
        <div
          className={cn(
            'space-y-4',
            !form.rewashPenaltyEnabled && 'pointer-events-none opacity-45',
          )}
        >
          <div className="grid gap-2 sm:grid-cols-2">
            {REWASH_MODES.map((mode) => {
              const active = form.rewashPenaltyMode === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  onClick={() => set({ rewashPenaltyMode: mode })}
                  disabled={!form.rewashPenaltyEnabled}
                  className={cn(
                    'rounded-2xl border px-3.5 py-3 text-left transition-all',
                    active
                      ? 'border-primary bg-primary/[0.06] shadow-sm ring-1 ring-primary'
                      : 'border-border/70 hover:bg-muted/35',
                  )}
                >
                  <span className="block text-sm font-medium">
                    {t(`payrollSettings.rewashModes.${mode}`)}
                  </span>
                  <span className="mt-1 block text-[13px] leading-relaxed text-muted-foreground">
                    {t(`payrollSettings.rewashModes.${mode}Hint`)}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <RateField
              label={t('payrollSettings.rewashAmount')}
              suffix="so'm"
              value={form.rewashPenaltyFixed}
              onChange={(v) => set({ rewashPenaltyFixed: v })}
            />
            {form.rewashPenaltyMode === 'free_quota' ? (
              <RateField
                label={t('payrollSettings.rewashFreeQuota')}
                suffix={t('payrollSettings.rewashFreeQuotaSuffix')}
                value={form.rewashFreeQuota}
                onChange={(v) => set({ rewashFreeQuota: v })}
              />
            ) : null}
            {form.rewashPenaltyMode === 'flat_if_any' ? (
              <RateField
                label={t('payrollSettings.rewashFlatMinCount')}
                suffix={t('payrollSettings.rewashFreeQuotaSuffix')}
                value={form.rewashFreeQuota === '0' ? '1' : form.rewashFreeQuota}
                onChange={(v) => set({ rewashFreeQuota: v })}
              />
            ) : null}
            {form.rewashPenaltyMode === 'rate_threshold' ? (
              <RateField
                label={t('payrollSettings.rewashRateThreshold')}
                suffix="%"
                value={form.rewashRateThresholdPercent}
                onChange={(v) => set({ rewashRateThresholdPercent: v })}
              />
            ) : null}
          </div>

          <div className="rounded-xl border border-border/60 bg-muted/20 p-4">
            <div className="mb-3">
              <p className="text-sm font-medium text-foreground">
                {t('payrollSettings.rewashSplitTitle')}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {t('payrollSettings.rewashSplitHint')}
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <RateField
                  label={t('payrollSettings.rewashSplitInternalWasher')}
                  suffix="%"
                  value={form.rewashSplitInternalWasherPercent}
                  onChange={(v) =>
                    set({ rewashSplitInternalWasherPercent: v })
                  }
                />
                <p className="mt-1.5 text-[11px] text-muted-foreground">
                  {t('payrollSettings.rewashSplitPackagerHint', {
                    pct: packagerFrom(form.rewashSplitInternalWasherPercent),
                  })}
                </p>
              </div>
              <div>
                <RateField
                  label={t('payrollSettings.rewashSplitClientWasher')}
                  suffix="%"
                  value={form.rewashSplitClientWasherPercent}
                  onChange={(v) => set({ rewashSplitClientWasherPercent: v })}
                />
                <p className="mt-1.5 text-[11px] text-muted-foreground">
                  {t('payrollSettings.rewashSplitPackagerHint', {
                    pct: packagerFrom(form.rewashSplitClientWasherPercent),
                  })}
                </p>
              </div>
            </div>
          </div>
        </div>
      </CardSection>

      <div className="flex gap-3 rounded-xl border border-border/60 bg-muted/30 px-4 py-3.5">
        <Info className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
        <div className="space-y-1 text-[13px] leading-relaxed text-muted-foreground">
          <p>{t('payrollSettings.baseHint')}</p>
          <p>{t('payrollSettings.note')}</p>
        </div>
      </div>

      <div className="flex justify-end">
        <Button onClick={handleSave} disabled={isSaving}>
          {isSaving ? t('common.actions.saving') : t('common.actions.save')}
        </Button>
      </div>
    </div>
  );
}
