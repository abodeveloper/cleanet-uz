import { useRouter } from 'expo-router';
import {
  ArrowRight,
  Headphones,
  Info,
  RefreshCw,
  Truck,
  Wrench,
} from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import type { ServiceRateRow } from '@/modules/payroll';
import {
  DEFAULT_RATE_EFFECTIVE,
  isNumberReduced,
  rateEffectiveValue,
  usePayrollSettings,
  useServiceRates,
  useUpdatePayrollSettings,
  useUpdateServiceRates,
  useRateCorrectable,
  type RateEffectiveState,
} from '@/modules/payroll';
import {
  Button,
  Callout,
  Card,
  ListRow,
  CardHeader,
  Divider,
  NumberField,
  Screen,
  ScreenHeader,
  SkeletonList,
  Text,
} from '~/components/ui';
import { useLabels, useTranslation } from '~/i18n';
import {
  RateEffectivePicker,
  useRateChangeToast,
} from '~/components/payroll/RateEffectivePicker';
import { toNumberValue } from '~/lib/format';
import { useThemeColors } from '~/theme/ThemeProvider';

type Draft = Record<string, string>;

/** Ish TARIFI maydonlari — «Qachondan» faqat shular o'zgarganda so'raladi. */
const SETTINGS_RATE_KEYS = [
  'driverPickupPercent',
  'driverDeliveryPercent',
  'driverPickupFee',
  'driverDeliveryFee',
  'operatorCommissionPercent',
  'operatorPerOrder',
  'operatorMinOrderAmount',
] as const;

/**
 * Ish haqi tariflari — web `PayrollRatesTab` bilan bir xil maydonlar:
 * xizmat tariflari (sex ishi faqat BIRLIK tarifida — «Narx ulushi» olib
 * tashlangan), haydovchi, operator. Qayta yuvish qoidasi — `/rewash` (web'da
 * tahrirlanadi, mobil faqat o'qiydi).
 */
export default function PayrollRatesScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const colors = useThemeColors();

  const settings = usePayrollSettings();
  const rates = useServiceRates();
  const updateSettings = useUpdatePayrollSettings();
  const updateRates = useUpdateServiceRates();

  const [draft, setDraft] = useState<Draft>({});
  const [rateDraft, setRateDraft] = useState<
    Record<string, { washer: string; packager: string; onSite: string }>
  >({});

  // Saqlashdan keyin ham chaqiriladi: server bir xil javob qaytarsa
  // react-query eski obyektni saqlaydi va effekt ishlamaydi — forma
  // rejalashtirilgan qiymatni ushlab qolib, uni qayta yuborardi.
  const hydrate = (data: NonNullable<typeof settings.data>) => {
    setDraft({
      driverPickupPercent: data.driverPickupPercent,
      driverDeliveryPercent: data.driverDeliveryPercent,
      driverPickupFee: data.driverPickupFee ?? '0',
      driverDeliveryFee: data.driverDeliveryFee ?? '0',
      operatorCommissionPercent: data.operatorCommissionPercent,
      operatorPerOrder: data.operatorPerOrder,
      operatorMinOrderAmount: data.operatorMinOrderAmount,
    });
  };

  useEffect(() => {
    if (settings.data) hydrate(settings.data);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.data]);

  const hydrateRates = (rows: ServiceRateRow[]) => {
    const next: typeof rateDraft = {};
    for (const row of rows) {
      next[row.serviceId] = {
        washer: String(row.washerRate ?? 0),
        packager: String(row.packagerRate ?? 0),
        onSite: String(row.onSiteWasherRate ?? 0),
      };
    }
    setRateDraft(next);
  };

  useEffect(() => {
    if (rates.data?.rows) hydrateRates(rates.data.rows);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rates.data]);

  const set = (patch: Draft) => setDraft((prev) => ({ ...prev, ...patch }));
  const num = (key: string) => toNumberValue(draft[key] ?? '0') ?? 0;

  // Ish TARIFI o'zgardimi — faqat shunda «Qachondan» so'raladi (web
  // `PayrollRatesTab` bilan bir xil qoida).
  const [effective, setEffective] = useState<RateEffectiveState>(
    DEFAULT_RATE_EFFECTIVE,
  );
  const rateToast = useRateChangeToast();
  const saved = settings.data;
  const settingsChanged =
    !!saved &&
    SETTINGS_RATE_KEYS.some((k) => (Number(saved[k]) || 0) !== num(k));
  const settingsReduced =
    !!saved &&
    SETTINGS_RATE_KEYS.some((k) =>
      k === 'operatorMinOrderAmount'
        ? isNumberReduced(num(k), saved[k])
        : isNumberReduced(saved[k], num(k)),
    );
  const changedRateRows = (rates.data?.rows ?? []).flatMap((row) => {
    const next = {
      serviceId: row.serviceId,
      washerRate: toNumberValue(rateDraft[row.serviceId]?.washer ?? '0') ?? 0,
      packagerRate:
        toNumberValue(rateDraft[row.serviceId]?.packager ?? '0') ?? 0,
      onSiteWasherRate:
        toNumberValue(rateDraft[row.serviceId]?.onSite ?? '0') ?? 0,
    };
    const same =
      next.washerRate === (Number(row.washerRate) || 0) &&
      next.packagerRate === (Number(row.packagerRate) || 0) &&
      next.onSiteWasherRate === (Number(row.onSiteWasherRate) || 0);
    return same ? [] : [{ row, next }];
  });
  const serviceReduced = changedRateRows.some(
    ({ row, next }) =>
      isNumberReduced(row.washerRate, next.washerRate) ||
      isNumberReduced(row.packagerRate, next.packagerRate) ||
      isNumberReduced(row.onSiteWasherRate ?? 0, next.onSiteWasherRate),
  );
  const rateDirty = settingsChanged || changedRateRows.length > 0;
  const rateReduced = settingsReduced || serviceReduced;
  // «Hozirdan» pasaytirish — faqat bugungi tarifni tuzatishda (server).
  const settingsCorrectable = useRateCorrectable('settings', {
    enabled: settingsReduced,
  }).data;
  const serviceCorrectable = useRateCorrectable('service_rates', {
    enabled: serviceReduced,
  }).data;
  const rateCorrectable =
    (!settingsReduced || !!settingsCorrectable) &&
    (!serviceReduced || !!serviceCorrectable);

  const handleSave = () => {
    if (!settings.data) return;
    const rateEffectiveFrom = rateEffectiveValue(effective);

    updateSettings.mutate({
      driverPickupPercent: num('driverPickupPercent'),
      driverDeliveryPercent: num('driverDeliveryPercent'),
      driverPickupFee: num('driverPickupFee'),
      driverDeliveryFee: num('driverDeliveryFee'),
      operatorCommissionPercent: num('operatorCommissionPercent'),
      operatorPerOrder: num('operatorPerOrder'),
      operatorMinOrderAmount: num('operatorMinOrderAmount'),
      rateEffectiveFrom,
    }, {
      onSuccess: (res) => {
        rateToast(res.rateChange);
        setEffective(DEFAULT_RATE_EFFECTIVE);
        hydrate(res);
      },
    });

    if (changedRateRows.length > 0) {
      updateRates.mutate(
        {
          rates: changedRateRows.map(({ next }) => next),
          rateEffectiveFrom,
        },
        {
          onSuccess: (res) => {
            rateToast(res.rateChange);
            hydrateRates(res.rows);
          },
        },
      );
    }
  };

  const isLoading = settings.isLoading || rates.isLoading;

  return (
    <>
      <ScreenHeader
        title={t('payrollSettings.title')}
        subtitle={t('payrollSettings.description')}
      />

      <Screen
        onRefresh={() => {
          void settings.refetch();
          void rates.refetch();
        }}
        refreshing={settings.isRefetching || rates.isRefetching}
        footer={
          <Button
            label={t('common.actions.save')}
            size="lg"
            fullWidth
            haptic="success"
            loading={updateSettings.isPending || updateRates.isPending}
            disabled={!settings.data}
            onPress={handleSave}
          />
        }
      >
        {isLoading ? (
          <SkeletonList count={3} />
        ) : (
          <>
            <Callout
              tone="info"
              icon={Info}
              title={t('payrollSettings.completedOnlyRule')}
            />

            <ServiceRatesCard
              rows={rates.data?.rows ?? []}
              missing={rates.data?.missing ?? 0}
              draft={rateDraft}
              onChange={(serviceId, key, value) =>
                setRateDraft((prev) => ({
                  ...prev,
                  [serviceId]: { ...prev[serviceId], [key]: value },
                }))
              }
            />

            <Pressable
              accessibilityRole="button"
              onPress={() => router.push('/services')}
              className="flex-row items-center justify-between rounded-xl border border-border bg-muted/40 px-3.5 py-3.5 active:bg-muted"
            >
              <Text variant="bodyStrong">
                {t('payrollSettings.serviceRatesManage')}
              </Text>
              <ArrowRight size={18} color={colors.mutedForeground} />
            </Pressable>

            <Card>
              <CardHeader
                title={t('payrollSettings.driver')}
                subtitle={t('payrollSettings.driverHint')}
                icon={Truck}
              />
              <NumberField
                label={t('payrollSettings.driverPickup')}
                value={draft.driverPickupPercent ?? ''}
                onChangeValue={(value) => set({ driverPickupPercent: value })}
                suffixLabel="%"
              />
              <NumberField
                label={t('payrollSettings.driverDelivery')}
                value={draft.driverDeliveryPercent ?? ''}
                onChangeValue={(value) =>
                  set({ driverDeliveryPercent: value })
                }
                suffixLabel="%"
              />
              <NumberField
                label={t('payrollSettings.driverPickupFee')}
                value={draft.driverPickupFee ?? ''}
                onChangeValue={(value) => set({ driverPickupFee: value })}
                suffixLabel={t('payrollSettings.sumPerOrder')}
              />
              <NumberField
                label={t('payrollSettings.driverDeliveryFee')}
                value={draft.driverDeliveryFee ?? ''}
                onChangeValue={(value) => set({ driverDeliveryFee: value })}
                suffixLabel={t('payrollSettings.sumPerOrder')}
              />
            </Card>

            <Card>
              <CardHeader
                title={t('payrollSettings.operator')}
                subtitle={t('payrollSettings.operatorHint')}
                icon={Headphones}
              />
              <NumberField
                label={t('payrollSettings.operatorCommission')}
                value={draft.operatorCommissionPercent ?? ''}
                onChangeValue={(value) =>
                  set({ operatorCommissionPercent: value })
                }
                suffixLabel="%"
              />
              <NumberField
                label={t('payrollSettings.operatorPerOrder')}
                value={draft.operatorPerOrder ?? ''}
                onChangeValue={(value) => set({ operatorPerOrder: value })}
                suffixLabel={t('payrollSettings.sumPerOrder')}
              />
              <NumberField
                label={t('payrollSettings.operatorMinOrder')}
                hint={t('payrollSettings.operatorMinOrderHint')}
                value={draft.operatorMinOrderAmount ?? ''}
                onChangeValue={(value) =>
                  set({ operatorMinOrderAmount: value })
                }
                suffixLabel="so'm"
              />
            </Card>

            {/* Qayta yuvish qoidasi o'z sahifasida — natijasi bilan bir joyda. */}
            <Card>
              <ListRow
                title={t('payrollSettings.rewashPenalty')}
                subtitle={t('payrollSettings.rewashMoved')}
                icon={RefreshCw}
                iconTone="primary"
                onPress={() => router.push('/rewash')}
              />
            </Card>

            <Callout
              tone="info"
              icon={Info}
              title={t('payrollSettings.baseHint')}
              description={t('payrollSettings.note')}
            />
            {rateDirty ? (
              <Card className="p-4">
                <RateEffectivePicker
                  value={effective}
                  onChange={setEffective}
                  reduction={rateReduced}
                  correctable={rateCorrectable}
                />
              </Card>
            ) : null}
          </>
        )}
      </Screen>
    </>
  );
}

function ServiceRatesCard({
  rows,
  missing,
  draft,
  onChange,
}: {
  rows: ServiceRateRow[];
  missing: number;
  draft: Record<string, { washer: string; packager: string; onSite: string }>;
  onChange: (
    serviceId: string,
    key: 'washer' | 'packager' | 'onSite',
    value: string,
  ) => void;
}) {
  const { t } = useTranslation();
  const labels = useLabels();

  return (
    <Card padded={false}>
      <View className="gap-2 border-b border-divider p-4">
        <CardHeader
          title={t('payrollSettings.serviceRatesTitle')}
          subtitle={t('payrollSettings.serviceRatesHint')}
          icon={Wrench}
        />
        {missing > 0 ? (
          <Text variant="caption" tone="warning">
            {t('payrollSettings.serviceRatesMissing', { count: missing })}
          </Text>
        ) : null}
      </View>

      {rows.length === 0 ? (
        <View className="p-4">
          <Text variant="body" tone="muted">
            {t('payrollSettings.serviceRatesEmpty')}
          </Text>
        </View>
      ) : (
        rows.map((row, index) => (
          <View key={row.serviceId}>
            {index > 0 ? <Divider /> : null}
            <View className="gap-3 px-4 py-3.5">
              <Text variant="bodyStrong">
                {row.serviceName} ·{' '}
                {labels.serviceUnits[row.unitType] ?? row.unitType}
              </Text>
              <NumberField
                label={t('payrollSettings.washer')}
                value={draft[row.serviceId]?.washer ?? ''}
                onChangeValue={(value) =>
                  onChange(row.serviceId, 'washer', value)
                }
              />
              <NumberField
                label={t('payrollSettings.packager')}
                value={draft[row.serviceId]?.packager ?? ''}
                onChangeValue={(value) =>
                  onChange(row.serviceId, 'packager', value)
                }
              />
              <NumberField
                label={t('payrollSettings.onSiteWasher')}
                value={draft[row.serviceId]?.onSite ?? ''}
                onChangeValue={(value) =>
                  onChange(row.serviceId, 'onSite', value)
                }
              />
            </View>
          </View>
        ))
      )}
    </Card>
  );
}
