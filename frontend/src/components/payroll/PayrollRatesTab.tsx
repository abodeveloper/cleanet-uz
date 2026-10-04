import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CalendarClock,
  Droplets,
  Headphones,
  RefreshCw,
  Scale,
  Truck,
} from 'lucide-react';
import { useOnValueChange } from '@/hooks/useOnValueChange';
import {
  SectionHeader,
  InfoCallout,
  LoadingState,
} from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  RateInput,
  SettingsFieldRow,
  SettingsPanel,
  SettingsPanelHead,
} from './settings-form-parts';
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
  useRateCorrectable,
  type PayrollSettings,
  type ServiceRateRow,
  type UpdatePayrollSettingsInput,
} from '@/modules/payroll';
import { rateFieldsForScope } from '@/modules/services';
import {
  DEFAULT_RATE_EFFECTIVE,
  isNumberReduced,
  rateEffectiveValue,
  type RateEffectiveState,
} from '@/modules/payroll';
import { RateEffectivePicker } from './RateEffectivePicker';
import { PendingRateChanges, useRateChangeToast } from './PendingRateChanges';
import { useTranslation } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { normalizeNumberInputValue } from '@/lib/number-format';

type RateField = 'washerRate' | 'packagerRate' | 'onSiteWasherRate';
type RateEdits = Record<string, Partial<Record<RateField, string>>>;

const rateToInput = (value: number) =>
  value > 0 ? normalizeNumberInputValue(value) : '';

const rateValue = (edits: RateEdits, row: ServiceRateRow, field: RateField) =>
  edits[row.serviceId]?.[field] ?? rateToInput(Number(row[field]) || 0);

type FormState = {
  driverPickupPercent: string;
  driverDeliveryPercent: string;
  driverPickupFee: string;
  driverDeliveryFee: string;
  operatorCommissionPercent: string;
  operatorPerOrder: string;
  operatorMinOrderAmount: string;
  payoutWeekday: string;
  payoutDay: string;
  workPayoutRhythm: SelectablePayoutRhythm;
};

const EMPTY: FormState = {
  driverPickupPercent: '',
  driverDeliveryPercent: '',
  driverPickupFee: '',
  driverDeliveryFee: '',
  operatorCommissionPercent: '',
  operatorPerOrder: '',
  operatorMinOrderAmount: '',
  payoutWeekday: '1',
  payoutDay: '5',
  workPayoutRhythm: 'weekly',
};

/** Ish TARIFI maydonlari — «Qachondan» faqat shular o'zgarganda so'raladi. */
const SETTINGS_RATE_KEYS = [
  'driverPickupPercent',
  'driverDeliveryPercent',
  'driverPickupFee',
  'driverDeliveryFee',
  'operatorCommissionPercent',
  'operatorPerOrder',
  'operatorMinOrderAmount',
] as const satisfies readonly (keyof FormState)[];

function formFromSettings(settings: PayrollSettings): FormState {
  return {
    driverPickupPercent: normalizeNumberInputValue(
      settings.driverPickupPercent,
    ),
    driverDeliveryPercent: normalizeNumberInputValue(
      settings.driverDeliveryPercent,
    ),
    driverPickupFee: normalizeNumberInputValue(settings.driverPickupFee ?? 0),
    driverDeliveryFee: normalizeNumberInputValue(
      settings.driverDeliveryFee ?? 0,
    ),
    operatorCommissionPercent: normalizeNumberInputValue(
      settings.operatorCommissionPercent,
    ),
    operatorPerOrder: normalizeNumberInputValue(settings.operatorPerOrder),
    operatorMinOrderAmount: normalizeNumberInputValue(
      settings.operatorMinOrderAmount,
    ),
    payoutWeekday: String(settings.payoutWeekday ?? 1),
    payoutDay: String(settings.payoutDay ?? 5),
    workPayoutRhythm:
      // Eski «oyda ikki marta» — oyda bir marta (backend bilan bir xil).
      settings.workPayoutRhythm === 'semi_monthly'
        ? 'monthly'
        : settings.workPayoutRhythm &&
            settings.workPayoutRhythm !== 'on_demand'
          ? settings.workPayoutRhythm
          : 'weekly',
  };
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
      <LoadingState bare />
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
    driverPickupPercent: Number(state.driverPickupPercent) || 0,
    driverDeliveryPercent: Number(state.driverDeliveryPercent) || 0,
    driverPickupFee: Number(state.driverPickupFee) || 0,
    driverDeliveryFee: Number(state.driverDeliveryFee) || 0,
    operatorCommissionPercent: Number(state.operatorCommissionPercent) || 0,
    operatorPerOrder: Number(state.operatorPerOrder) || 0,
    operatorMinOrderAmount: Number(state.operatorMinOrderAmount) || 0,
    // Server ham tozalaydi (`normalizePayoutSchedule`) — bu yerdagisi
    // faqat bo'sh maydon 0 bo'lib ketmasligi uchun.
    payoutWeekday: Math.min(7, Math.max(1, Number(state.payoutWeekday) || 1)),
    payoutDay: Math.min(31, Math.max(1, Number(state.payoutDay) || 5)),
    workPayoutRhythm: state.workPayoutRhythm,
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

  // Ish TARIFI o'zgardimi — faqat shunda «Qachondan» so'raladi. To'lov
  // jadvali va qayta yuvish jarimasi tarif emas, ular darhol saqlanadi.
  const saved = data ? formFromSettings(data) : null;
  const settingsRateChanged =
    !!saved &&
    SETTINGS_RATE_KEYS.some(
      (k) => (Number(saved[k]) || 0) !== (Number(form[k]) || 0),
    );
  const settingsRateReduced =
    !!saved &&
    SETTINGS_RATE_KEYS.some((k) =>
      k === 'operatorMinOrderAmount'
        ? isNumberReduced(form[k], saved[k])
        : isNumberReduced(saved[k], form[k]),
    );
  const pendingRates = changedRates();
  const serviceRatesReduced = pendingRates.some((r) => {
    const row = rateRows.find((x) => x.serviceId === r.serviceId);
    return (
      !!row &&
      (isNumberReduced(row.washerRate, r.washerRate) ||
        isNumberReduced(row.packagerRate, r.packagerRate) ||
        isNumberReduced(row.onSiteWasherRate ?? 0, r.onSiteWasherRate))
    );
  });
  const rateDirty = settingsRateChanged || pendingRates.length > 0;
  // Ikkala manba ham pasaysa — ikkalasida ham tuzatish bo'lishi shart
  // (server har manbani alohida tekshiradi).
  const settingsCorrectable = useRateCorrectable('settings', {
    enabled: settingsRateReduced,
  }).data;
  const serviceCorrectable = useRateCorrectable('service_rates', {
    enabled: serviceRatesReduced,
  }).data;
  const rateCorrectable =
    (!settingsRateReduced || !!settingsCorrectable) &&
    (!serviceRatesReduced || !!serviceCorrectable);
  const [effective, setEffective] = useState<RateEffectiveState>(
    DEFAULT_RATE_EFFECTIVE,
  );
  const rateToast = useRateChangeToast();

  const handleSave = async () => {
    const rates = changedRates();
    const rateEffectiveFrom = rateEffectiveValue(effective);
    if (rates.length) {
      try {
        const res = await updateRates.mutateAsync({ rates, rateEffectiveFrom });
        setRateEdits({});
        rateToast(res.rateChange);
      } catch {
        return;
      }
    }
    update.mutate(
      { ...toSettingsPayload(form), rateEffectiveFrom },
      {
        onSuccess: (res) => {
          rateToast(res.rateChange);
          setEffective(DEFAULT_RATE_EFFECTIVE);
          // Forma AMALDAGI qiymatga qaytadi — rejalashtirilgani tepadagi
          // ro'yxatda. Server bir xil javob qaytarsa react-query eski
          // obyektni saqlaydi va `useOnValueChange` ishlamaydi: forma yangi
          // qiymatni ushlab qolib, keyingi saqlashda uni qayta yuborardi.
          setForm(formFromSettings(res));
        },
      },
    );
  };

  if (isLoading) {
    return <LoadingState />;
  }

  const isSaving = update.isPending || updateRates.isPending;

  return (
    <div className="space-y-5">
      <PendingRateChanges sources={['settings', 'service_rates']} />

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
            <Button variant="outline" size="sm" asChild>
              <Link to="/services">
                {t('payrollSettings.serviceRatesManage')}
                <ArrowRight className="size-3.5" />
              </Link>
            </Button>
          }
        />
        {/* Sex ishi — FAQAT birlik tarifi (m²/dona/kg). «Narx ulushi»
            (foiz) olib tashlangan: chegirma xodim haqini kamaytirar, narx
            o'zgarishi esa tarif o'zgarishi tizimini chetlab o'tardi. */}
        <CardContent>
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
        </CardContent>
      </Card>

      {/* TO'LOV JADVALI — HAMMAGA bitta: asosiy maosh (kunlik stavka) ham,
          ish haqi ham shu kuni beriladi, xodim hisobi ham shu davr bo'yicha.
          Hafta kuni — faqat haftalikda, oy sanasi — faqat oylikda. */}
      <Card>
        <SectionHeader
          icon={CalendarClock}
          title={t('payrollSettings.payoutSchedule')}
          description={t('payrollSettings.payoutScheduleHint')}
        />
        <CardContent>
          <SettingsPanel>
            <div className="divide-y divide-border/50 dark:divide-white/10">
              <SettingsFieldRow
                label={t('payrollSettings.workPayout')}
                hint={t('payrollSettings.workPayoutHint')}
              >
                <Select
                  value={form.workPayoutRhythm}
                  onValueChange={(v) =>
                    set({ workPayoutRhythm: v as SelectablePayoutRhythm })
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
              {form.workPayoutRhythm === 'weekly' ? (
                <SettingsFieldRow
                  label={t('payrollSettings.payoutWeekday')}
                  // Hafta DOIM dushanba–yakshanba: tanlangan kun o'tgan haftani
                  // to'laydi. Kechikish oldindan ko'rinsin — yakshanba tanlansa
                  // hafta shu kuni tugaydi va to'lov bir hafta keyinga suriladi.
                  hint={
                    form.payoutWeekday === '1'
                      ? t('payrollSettings.payoutWeekdayHint.monday')
                      : t('payrollSettings.payoutWeekdayHint.other', {
                          day: t(`payrollSettings.weekday.${form.payoutWeekday}`),
                          lag: Number(form.payoutWeekday) - 1,
                        })
                  }
                >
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
              ) : null}
              {form.workPayoutRhythm === 'monthly' ? (
                <SettingsFieldRow
                  label={t('payrollSettings.payoutDay')}
                  hint={t('payrollSettings.payoutDayClampHint')}
                >
                  <RateInput
                    value={form.payoutDay}
                    onChange={(v) => set({ payoutDay: v })}
                    suffix={t('payrollSettings.dayOfMonthSuffix')}
                  />
                </SettingsFieldRow>
              ) : null}
            </div>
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
              <SettingsFieldRow label={t('payrollSettings.driverPickupFee')}>
                <RateInput
                  value={form.driverPickupFee}
                  onChange={(v) => set({ driverPickupFee: v })}
                  suffix={t('payrollSettings.sumPerOrder')}
                />
              </SettingsFieldRow>
              <SettingsFieldRow label={t('payrollSettings.driverDeliveryFee')}>
                <RateInput
                  value={form.driverDeliveryFee}
                  onChange={(v) => set({ driverDeliveryFee: v })}
                  suffix={t('payrollSettings.sumPerOrder')}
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

      {/* Qayta yuvish qoidasi o'z sahifasida — natijasi bilan bir joyda. */}
      <Link
        to="/rewash"
        className="flex items-center gap-3 rounded-xl border border-border/60 bg-card p-4 transition-colors hover:bg-muted/40"
      >
        <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <RefreshCw className="size-4" strokeWidth={1.75} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold">
            {t('payrollSettings.rewashPenalty')}
          </span>
          <span className="block text-sm text-muted-foreground">
            {t('payrollSettings.rewashMoved')}
          </span>
        </span>
        <ArrowRight className="size-4 shrink-0 text-muted-foreground" />
      </Link>

      {rateDirty ? (
        <RateEffectivePicker
          value={effective}
          onChange={setEffective}
          reduction={settingsRateReduced || serviceRatesReduced}
          correctable={rateCorrectable}
        />
      ) : null}

      <Button onClick={handleSave} disabled={isSaving}>
        {isSaving ? t('common.actions.saving') : t('common.actions.save')}
      </Button>
    </div>
  );
}
