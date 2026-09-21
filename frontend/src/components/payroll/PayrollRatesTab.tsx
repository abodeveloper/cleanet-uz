import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CalendarClock,
  Check,
  Coins,
  Droplets,
  Headphones,
  Percent,
  RefreshCw,
  RotateCcw,
  Scale,
  Truck,
  type LucideIcon,
} from 'lucide-react';
import { useOnValueChange } from '@/hooks/useOnValueChange';
import {
  SectionHeader,
  InfoCallout,
  ListLoadingState,
  LoadingState,
} from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { MoneyInput } from '@/components/ui/money-input';
import { Switch } from '@/components/ui/switch';
import {
  PAYOUT_RHYTHMS,
  type SelectablePayoutRhythm,
} from '@/modules/payroll/payout-rhythm';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  usePayrollSettings,
  useServiceRates,
  useUpdatePayrollSettings,
  useUpdateServiceRates,
  type PayModel,
  type PayrollSettings,
  type RewashPenaltyMode,
  type ServiceRateRow,
  type UpdatePayrollSettingsInput,
} from '@/modules/payroll';
import { rateFieldsForScope } from '@/modules/services';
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
  onSiteWasherPercent: string;
  driverPickupPercent: string;
  driverDeliveryPercent: string;
  operatorCommissionPercent: string;
  operatorPerOrder: string;
  operatorMinOrderAmount: string;
  payoutWeekday: string;
  payoutDay: string;
  workOnlyPayoutRhythm: SelectablePayoutRhythm;
  closeReminderEnabled: boolean;
  autoCloseEnabled: boolean;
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
  onSiteWasherPercent: '',
  driverPickupPercent: '',
  driverDeliveryPercent: '',
  operatorCommissionPercent: '',
  operatorPerOrder: '',
  operatorMinOrderAmount: '',
  payoutWeekday: '1',
  payoutDay: '5',
  workOnlyPayoutRhythm: 'monthly',
  closeReminderEnabled: true,
  autoCloseEnabled: false,
  rewashPenaltyMode: 'per_return',
  rewashPenaltyEnabled: false,
  rewashPenaltyFixed: '',
  rewashFreeQuota: '0',
  rewashRateThresholdPercent: '0',
  rewashSplitInternalWasherPercent: '100',
  rewashSplitClientWasherPercent: '60',
};

function formFromSettings(settings: PayrollSettings): FormState {
  return {
    payModel: settings.payModel,
    washerPercent: normalizeNumberInputValue(settings.washerPercent),
    packagerPercent: normalizeNumberInputValue(settings.packagerPercent),
    onSiteWasherPercent: normalizeNumberInputValue(
      settings.onSiteWasherPercent,
    ),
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
    payoutWeekday: String(settings.payoutWeekday ?? 1),
    payoutDay: String(settings.payoutDay ?? 5),
    workOnlyPayoutRhythm:
      settings.workOnlyPayoutRhythm &&
      settings.workOnlyPayoutRhythm !== 'on_demand'
        ? settings.workOnlyPayoutRhythm
        : 'monthly',
    closeReminderEnabled: settings.closeReminderEnabled ?? true,
    autoCloseEnabled: settings.autoCloseEnabled ?? false,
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
  };
}

/**
 * Tanlanadigan rejimlar. `rate_threshold` ATAYLAB yo'q: qaytarish foizi
 * keyingi ishga qarab o'zgaradi, ya'ni allaqachon yozilgan jarimani
 * qaytarib olish kerak bo'lardi. Jarima endi qaytarish PAYTIDA
 * yoziladi, shuning uchun qoida orqaga o'zgarmasligi shart. Foiz
 * hisobotda sifat ko'rsatkichi bo'lib qoladi.
 */
const REWASH_MODES: {
  id: RewashPenaltyMode;
  icon: LucideIcon;
}[] = [
  { id: 'per_return', icon: RotateCcw },
  { id: 'free_quota', icon: Scale },
  { id: 'flat_if_any', icon: Coins },
];

/** «Ish qoidalari» dagi SlotSettingsPanel bilan bir xil. */
function SettingsPanel({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'overflow-hidden rounded-xl border border-border/60 bg-muted/20',
        className,
      )}
    >
      {children}
    </div>
  );
}

function SettingsPanelHead({
  title,
  hint,
  icon: Icon,
  trailing,
}: {
  title: string;
  hint?: string;
  icon?: LucideIcon;
  trailing?: React.ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-border/50 px-4 py-3.5 dark:border-white/10">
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

function SettingsFieldRow({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0 space-y-1 sm:max-w-[58%]">
        <p className="text-sm font-medium leading-snug">{label}</p>
        {hint ? (
          <p className="text-xs leading-relaxed text-muted-foreground">{hint}</p>
        ) : null}
      </div>
      <div className="w-full sm:w-44">{children}</div>
    </div>
  );
}

function RateClosed({ label }: { label: string }) {
  return (
    <div
      className="flex h-10 items-center justify-center rounded-md border border-dashed border-border/60 bg-muted/30 px-2 text-xs text-muted-foreground"
      title={label}
    >
      {label}
    </div>
  );
}

function RateInput({
  value,
  onChange,
  suffix,
  placeholder,
  warnUnset,
}: {
  value: string;
  onChange: (v: string) => void;
  suffix: string;
  placeholder?: string;
  warnUnset?: boolean;
}) {
  const isUnset = warnUnset && !Number(value);
  return (
    <div className="relative">
      <MoneyInput
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        className={cn(
          'h-10 border-border/80 bg-card pr-14 font-semibold tabular-nums shadow-none',
          isUnset &&
            'border-amber-400 bg-amber-50/50 dark:border-amber-700 dark:bg-amber-950/20',
        )}
      />
      <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs tabular-nums text-muted-foreground">
        {suffix}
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
      <div className="p-4">
        <ListLoadingState rows={4} variant="table" bare />
      </div>
    );
  }

  const missing = rows.filter((row) => {
    const fields = rateFieldsForScope(row.fulfillmentScope);
    if (fields.washer && !Number(rateValue(edits, row, 'washerRate'))) {
      return true;
    }
    if (fields.packager && !Number(rateValue(edits, row, 'packagerRate'))) {
      return true;
    }
    if (
      fields.onSiteWasher &&
      row.fulfillmentScope === 'on_site' &&
      !Number(rateValue(edits, row, 'onSiteWasherRate'))
    ) {
      return true;
    }
    return false;
  }).length;

  const closedWorkshopLabel = t('payrollSettings.rateWorkshopOnly');
  const closedOnSiteLabel = t('payrollSettings.rateOnSiteOnly');

  return (
    <div className="space-y-3 p-4">
      {missing > 0 ? (
        <InfoCallout tone="warning">
          {t('payrollSettings.serviceRatesMissing', { count: missing })}
        </InfoCallout>
      ) : null}

      {rows.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border/70 px-4 py-8 text-center text-sm text-muted-foreground">
          {t('payrollSettings.serviceRatesEmpty')}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border bg-card">
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/50 text-left text-xs text-muted-foreground">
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
                const fields = rateFieldsForScope(row.fulfillmentScope);
                return (
                  <tr
                    key={row.serviceId}
                    className="border-b border-border/70 last:border-b-0 hover:bg-muted/30"
                  >
                    <td className="px-3.5 py-2.5 align-middle">
                      <div className="font-medium leading-snug whitespace-nowrap">
                        {row.serviceName}
                      </div>
                      <div className="mt-0.5 text-[11px] text-muted-foreground">
                        {unit}
                      </div>
                    </td>
                    <td className="px-3.5 py-2">
                      {fields.washer ? (
                        <RateInput
                          value={rateValue(edits, row, 'washerRate')}
                          onChange={(v) =>
                            onChange(row.serviceId, 'washerRate', v)
                          }
                          suffix={`/${unit}`}
                          placeholder="—"
                          warnUnset
                        />
                      ) : (
                        <RateClosed label={closedOnSiteLabel} />
                      )}
                    </td>
                    <td className="px-3.5 py-2">
                      {fields.packager ? (
                        <RateInput
                          value={rateValue(edits, row, 'packagerRate')}
                          onChange={(v) =>
                            onChange(row.serviceId, 'packagerRate', v)
                          }
                          suffix={`/${unit}`}
                          placeholder="—"
                          warnUnset
                        />
                      ) : (
                        <RateClosed label={closedOnSiteLabel} />
                      )}
                    </td>
                    <td className="px-3.5 py-2">
                      {fields.onSiteWasher ? (
                        <RateInput
                          value={rateValue(edits, row, 'onSiteWasherRate')}
                          onChange={(v) =>
                            onChange(row.serviceId, 'onSiteWasherRate', v)
                          }
                          suffix={`/${unit}`}
                          placeholder="—"
                          warnUnset={row.fulfillmentScope === 'on_site'}
                        />
                      ) : (
                        <RateClosed label={closedWorkshopLabel} />
                      )}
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

function toSettingsPayload(state: FormState): UpdatePayrollSettingsInput {
  return {
    payModel: state.payModel,
    washerPercent: Number(state.washerPercent) || 0,
    packagerPercent: Number(state.packagerPercent) || 0,
    onSiteWasherPercent: Number(state.onSiteWasherPercent) || 0,
    driverPickupPercent: Number(state.driverPickupPercent) || 0,
    driverDeliveryPercent: Number(state.driverDeliveryPercent) || 0,
    operatorCommissionPercent: Number(state.operatorCommissionPercent) || 0,
    operatorPerOrder: Number(state.operatorPerOrder) || 0,
    operatorMinOrderAmount: Number(state.operatorMinOrderAmount) || 0,
    // Server ham tozalaydi (`normalizePayoutSchedule`) — bu yerdagisi
    // faqat bo'sh maydon 0 bo'lib ketmasligi uchun.
    payoutWeekday: Math.min(7, Math.max(1, Number(state.payoutWeekday) || 1)),
    payoutDay: Math.min(31, Math.max(1, Number(state.payoutDay) || 5)),
    workOnlyPayoutRhythm: state.workOnlyPayoutRhythm,
    closeReminderEnabled: state.closeReminderEnabled,
    autoCloseEnabled: state.autoCloseEnabled,
    rewashPenaltyMode: state.rewashPenaltyMode,
    rewashPenaltyEnabled: state.rewashPenaltyEnabled,
    rewashPenaltyFixed: Number(state.rewashPenaltyFixed) || 0,
    rewashFreeQuota:
      state.rewashPenaltyMode === 'flat_if_any'
        ? Math.max(1, Number(state.rewashFreeQuota) || 1)
        : Number(state.rewashFreeQuota) || 0,
    rewashRateThresholdPercent: Number(state.rewashRateThresholdPercent) || 0,
    rewashSplitInternalWasherPercent: Math.min(
      100,
      Math.max(0, Number(state.rewashSplitInternalWasherPercent) || 0),
    ),
    rewashSplitClientWasherPercent: Math.min(
      100,
      Math.max(0, Number(state.rewashSplitClientWasherPercent) || 0),
    ),
  };
}

export function PayrollRatesTab() {
  const { t } = useTranslation();
  const { data, isLoading } = usePayrollSettings();
  const update = useUpdatePayrollSettings();
  const { data: serviceRates, isLoading: ratesLoading } = useServiceRates();
  const updateRates = useUpdateServiceRates();
  const [form, setForm] = useState<FormState>(() =>
    data ? formFromSettings(data) : EMPTY,
  );
  const [rateEdits, setRateEdits] = useState<RateEdits>({});

  const rateRows = serviceRates?.rows ?? [];

  useOnValueChange(data, (settings) => {
    if (settings) setForm(formFromSettings(settings));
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
    update.mutate(toSettingsPayload(form));
  };

  /** Yoqish/o‘chirish — darhol saqlanadi (switch «Saqlash»siz ishlashi kerak). */
  const handleRewashEnabledChange = (enabled: boolean) => {
    if (enabled === form.rewashPenaltyEnabled || update.isPending) return;
    const previous = form.rewashPenaltyEnabled;
    const next = { ...form, rewashPenaltyEnabled: enabled };
    set({ rewashPenaltyEnabled: enabled });
    update.mutate(toSettingsPayload(next), {
      onError: () => set({ rewashPenaltyEnabled: previous }),
    });
  };

  if (isLoading) {
    return <LoadingState />;
  }

  const isPerUnit = form.payModel === 'per_unit';
  const isSaving = update.isPending || updateRates.isPending;
  const packagerFrom = (washerPct: string) =>
    Math.max(0, 100 - (Number(washerPct) || 0));

  return (
    <div className="space-y-5">
      <InfoCallout>
        <p>{t('payrollSettings.completedOnlyRule')}</p>
        <p>
          {t('payrollSettings.baseHint')} {t('payrollSettings.note')}
        </p>
      </InfoCallout>

      <Card>
        <SectionHeader
          icon={Droplets}
          title={t('payrollSettings.workshop')}
          description={t('payrollSettings.workshopHint')}
          action={
            isPerUnit ? (
              <Button variant="outline" size="sm" asChild>
                <Link to="/services">
                  {t('payrollSettings.serviceRatesManage')}
                  <ArrowRight className="size-3.5" />
                </Link>
              </Button>
            ) : undefined
          }
        />
        <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            {(
              [
                {
                  id: 'per_unit' as const,
                  icon: Coins,
                  title: t('payrollSettings.model.perUnit'),
                  hint: t('payrollSettings.model.perUnitHint'),
                },
                {
                  id: 'percent' as const,
                  icon: Percent,
                  title: t('payrollSettings.model.percent'),
                  hint: t('payrollSettings.model.percentHint'),
                },
              ] as const
            ).map(({ id, icon: Icon, title, hint }) => {
              const active = form.payModel === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => set({ payModel: id })}
                  className={cn(
                    'flex w-full items-center gap-3 rounded-xl border px-4 py-3.5 text-left transition-colors',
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
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="text-sm font-medium leading-snug">{title}</p>
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      {hint}
                    </p>
                  </div>
                  {active ? (
                    <span
                      className="flex size-5 shrink-0 items-center justify-center rounded-full border-2 border-primary bg-primary text-primary-foreground"
                      aria-hidden
                    >
                      <Check className="size-3 stroke-[3]" />
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>

          {isPerUnit ? (
            <SettingsPanel>
              <SettingsPanelHead
                icon={Scale}
                title={t('payrollSettings.serviceRatesTitle')}
                hint={t('payrollSettings.serviceRatesHint')}
              />
              <ServiceRatesPanel
                rows={rateRows}
                edits={rateEdits}
                onChange={setRate}
                isLoading={ratesLoading}
              />
            </SettingsPanel>
          ) : (
            <SettingsPanel>
              <SettingsPanelHead
                icon={Percent}
                title={t('payrollSettings.model.percent')}
                hint={t('payrollSettings.model.percentHint')}
              />
              <div className="divide-y divide-border/50 dark:divide-white/10">
                <SettingsFieldRow label={t('payrollSettings.washer')}>
                  <RateInput
                    value={form.washerPercent}
                    onChange={(v) => set({ washerPercent: v })}
                    suffix="%"
                  />
                </SettingsFieldRow>
                <SettingsFieldRow label={t('payrollSettings.packager')}>
                  <RateInput
                    value={form.packagerPercent}
                    onChange={(v) => set({ packagerPercent: v })}
                    suffix="%"
                  />
                </SettingsFieldRow>
                <SettingsFieldRow label={t('payrollSettings.onSiteWasher')}>
                  <RateInput
                    value={form.onSiteWasherPercent}
                    onChange={(v) => set({ onSiteWasherPercent: v })}
                    suffix="%"
                  />
                </SettingsFieldRow>
              </div>
            </SettingsPanel>
          )}
        </CardContent>
      </Card>

      {/* TO'LOV KUNI — korxonada, RITM esa xodim rejasida. Bir sexda
          odatda bitta to'lov kuni bo'ladi; uni har bir xodimga qayta
          yozdirish bekorga ish bo'lardi. */}
      <Card>
        <SectionHeader
          icon={CalendarClock}
          title={t('payrollSettings.payoutSchedule')}
          description={t('payrollSettings.payoutScheduleHint')}
        />
        <CardContent>
          <SettingsPanel>
            <div className="divide-y divide-border/50 dark:divide-white/10">
              {/* Kunlik va oylik xodimda javob tabiiy (har kuni / oyda bir),
                  «faqat ish» xodimida esa korxonaga qarab har xil. */}
              <SettingsFieldRow label={t('payrollSettings.workOnlyPayout')}>
                <Select
                  value={form.workOnlyPayoutRhythm}
                  onValueChange={(v) =>
                    set({ workOnlyPayoutRhythm: v as SelectablePayoutRhythm })
                  }
                >
                  <SelectTrigger className="w-44">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PAYOUT_RHYTHMS.map((r) => (
                      <SelectItem key={r} value={r}>
                        {t(`compensationPlan.rhythm.${r}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </SettingsFieldRow>
              <SettingsFieldRow label={t('payrollSettings.payoutWeekday')}>
                <Select
                  value={form.payoutWeekday}
                  onValueChange={(v) => set({ payoutWeekday: v })}
                >
                  <SelectTrigger className="w-44">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {[1, 2, 3, 4, 5, 6, 7].map((d) => (
                      <SelectItem key={d} value={String(d)}>
                        {t(`payrollSettings.weekday.${d}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </SettingsFieldRow>
              <SettingsFieldRow label={t('payrollSettings.payoutDay')}>
                <RateInput
                  value={form.payoutDay}
                  onChange={(v) => set({ payoutDay: v })}
                  suffix={t('payrollSettings.dayOfMonthSuffix')}
                />
              </SettingsFieldRow>
            </div>
            <p className="px-4 pb-3 text-xs leading-relaxed text-muted-foreground">
              {t('payrollSettings.payoutDayClampHint')}
            </p>
            {/* YOPISH — to'lovdan boshqa narsa: buxgalteriya muhri.
                Eslatma zararsiz, shuning uchun yoqilgan turadi; avtomatik
                yopish esa moliyaviy yozuv yaratadi va OPT-IN. */}
            <div className="divide-y divide-border/50 border-t border-border/50 dark:divide-white/10">
              <SettingsFieldRow label={t('payrollSettings.closeReminder')}>
                <Switch
                  checked={form.closeReminderEnabled}
                  onCheckedChange={(v) => set({ closeReminderEnabled: v })}
                />
              </SettingsFieldRow>
              <SettingsFieldRow label={t('payrollSettings.autoClose')}>
                <Switch
                  checked={form.autoCloseEnabled}
                  onCheckedChange={(v) => set({ autoCloseEnabled: v })}
                />
              </SettingsFieldRow>
            </div>
            <p className="px-4 pb-3 text-xs leading-relaxed text-muted-foreground">
              {t('payrollSettings.autoCloseHint')}
            </p>
          </SettingsPanel>
        </CardContent>
      </Card>

      <Card>
        <SectionHeader
          icon={Truck}
          title={t('payrollSettings.driver')}
          description={t('payrollSettings.driverHint')}
        />
        <CardContent>
          <SettingsPanel>
            <div className="divide-y divide-border/50 dark:divide-white/10">
              <SettingsFieldRow label={t('payrollSettings.driverPickup')}>
                <RateInput
                  value={form.driverPickupPercent}
                  onChange={(v) => set({ driverPickupPercent: v })}
                  suffix="%"
                />
              </SettingsFieldRow>
              <SettingsFieldRow label={t('payrollSettings.driverDelivery')}>
                <RateInput
                  value={form.driverDeliveryPercent}
                  onChange={(v) => set({ driverDeliveryPercent: v })}
                  suffix="%"
                />
              </SettingsFieldRow>
            </div>
          </SettingsPanel>
        </CardContent>
      </Card>

      <Card>
        <SectionHeader
          icon={Headphones}
          title={t('payrollSettings.operator')}
          description={t('payrollSettings.operatorHint')}
        />
        <CardContent>
          <SettingsPanel>
            <div className="divide-y divide-border/50 dark:divide-white/10">
              <SettingsFieldRow label={t('payrollSettings.operatorCommission')}>
                <RateInput
                  value={form.operatorCommissionPercent}
                  onChange={(v) => set({ operatorCommissionPercent: v })}
                  suffix="%"
                />
              </SettingsFieldRow>
              <SettingsFieldRow label={t('payrollSettings.operatorPerOrder')}>
                <RateInput
                  value={form.operatorPerOrder}
                  onChange={(v) => set({ operatorPerOrder: v })}
                  suffix={t('payrollSettings.sumPerOrder')}
                />
              </SettingsFieldRow>
              <SettingsFieldRow
                label={t('payrollSettings.operatorMinOrder')}
                hint={t('payrollSettings.operatorMinOrderHint')}
              >
                <RateInput
                  value={form.operatorMinOrderAmount}
                  onChange={(v) => set({ operatorMinOrderAmount: v })}
                  suffix="so'm"
                />
              </SettingsFieldRow>
            </div>
          </SettingsPanel>
        </CardContent>
      </Card>

      <Card>
        <SectionHeader
          icon={RefreshCw}
          title={t('payrollSettings.rewashPenalty')}
          description={t('payrollSettings.rewashPenaltyHint')}
          action={
            <Switch
              checked={form.rewashPenaltyEnabled}
              onCheckedChange={handleRewashEnabledChange}
              disabled={update.isPending}
              aria-label={t('payrollSettings.rewashPenalty')}
            />
          }
        />
        <CardContent
          className={cn(
            'space-y-4',
            !form.rewashPenaltyEnabled && 'pointer-events-none opacity-50',
          )}
        >
          <div className="space-y-2">
            {REWASH_MODES.map(({ id: mode, icon: Icon }) => {
              const active = form.rewashPenaltyMode === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  disabled={!form.rewashPenaltyEnabled}
                  onClick={() => set({ rewashPenaltyMode: mode })}
                  className={cn(
                    'flex w-full items-center gap-3 rounded-xl border p-3.5 text-left transition-all',
                    active
                      ? 'border-primary bg-card shadow-sm dark:border-primary/60 dark:bg-elevated'
                      : 'border-transparent bg-muted/55 hover:bg-muted dark:bg-muted/35 dark:hover:bg-muted/55',
                  )}
                >
                  <span
                    className={cn(
                      'flex size-10 shrink-0 items-center justify-center rounded-full transition-colors',
                      active
                        ? 'bg-primary/15 text-primary'
                        : 'bg-card text-muted-foreground dark:bg-background',
                    )}
                  >
                    <Icon className="size-4" strokeWidth={1.75} />
                  </span>
                  <span className="min-w-0 flex-1 pt-0.5">
                    <span className="block text-sm font-semibold text-foreground">
                      {t(`payrollSettings.rewashModes.${mode}`)}
                    </span>
                    <span className="mt-0.5 block text-sm text-muted-foreground">
                      {t(`payrollSettings.rewashModes.${mode}Hint`)}
                    </span>
                  </span>
                  {active ? (
                    <span
                      className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border-2 border-primary bg-primary text-primary-foreground"
                      aria-hidden
                    >
                      <Check className="size-3 stroke-[3]" />
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>

          <SettingsPanel>
            <div className="divide-y divide-border/50 dark:divide-white/10">
              <SettingsFieldRow label={t('payrollSettings.rewashAmount')}>
                <RateInput
                  value={form.rewashPenaltyFixed}
                  onChange={(v) => set({ rewashPenaltyFixed: v })}
                  suffix="so'm"
                />
              </SettingsFieldRow>
              {form.rewashPenaltyMode === 'free_quota' ? (
                <SettingsFieldRow label={t('payrollSettings.rewashFreeQuota')}>
                  <RateInput
                    value={form.rewashFreeQuota}
                    onChange={(v) => set({ rewashFreeQuota: v })}
                    suffix={t('payrollSettings.rewashFreeQuotaSuffix')}
                  />
                </SettingsFieldRow>
              ) : null}
              {form.rewashPenaltyMode === 'flat_if_any' ? (
                <SettingsFieldRow
                  label={t('payrollSettings.rewashFlatMinCount')}
                >
                  <RateInput
                    value={
                      form.rewashFreeQuota === '0' ? '1' : form.rewashFreeQuota
                    }
                    onChange={(v) => set({ rewashFreeQuota: v })}
                    suffix={t('payrollSettings.rewashFreeQuotaSuffix')}
                  />
                </SettingsFieldRow>
              ) : null}
            </div>
          </SettingsPanel>

          <SettingsPanel>
            <SettingsPanelHead
              icon={Scale}
              title={t('payrollSettings.rewashSplitTitle')}
              hint={t('payrollSettings.rewashSplitHint')}
            />
            <div className="divide-y divide-border/50 dark:divide-white/10">
              <SettingsFieldRow
                label={t('payrollSettings.rewashSplitInternalWasher')}
                hint={t('payrollSettings.rewashSplitPackagerHint', {
                  pct: packagerFrom(form.rewashSplitInternalWasherPercent),
                })}
              >
                <RateInput
                  value={form.rewashSplitInternalWasherPercent}
                  onChange={(v) =>
                    set({ rewashSplitInternalWasherPercent: v })
                  }
                  suffix="%"
                />
              </SettingsFieldRow>
              <SettingsFieldRow
                label={t('payrollSettings.rewashSplitClientWasher')}
                hint={t('payrollSettings.rewashSplitPackagerHint', {
                  pct: packagerFrom(form.rewashSplitClientWasherPercent),
                })}
              >
                <RateInput
                  value={form.rewashSplitClientWasherPercent}
                  onChange={(v) => set({ rewashSplitClientWasherPercent: v })}
                  suffix="%"
                />
              </SettingsFieldRow>
            </div>
          </SettingsPanel>
        </CardContent>
      </Card>

      <Button onClick={handleSave} disabled={isSaving}>
        {isSaving ? t('common.actions.saving') : t('common.actions.save')}
      </Button>
    </div>
  );
}
