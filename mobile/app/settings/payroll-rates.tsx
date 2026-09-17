import { useRouter } from 'expo-router';
import {
  ArrowRight,
  Headphones,
  Info,
  Percent,
  RefreshCw,
  Truck,
  Wrench,
} from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import type {
  PayModel,
  RewashPenaltyMode,
  ServiceRateRow,
} from '@/modules/payroll';
import {
  usePayrollSettings,
  useServiceRates,
  useUpdatePayrollSettings,
  useUpdateServiceRates,
} from '@/modules/payroll';
import {
  Button,
  Callout,
  Card,
  CardHeader,
  Divider,
  NumberField,
  Screen,
  ScreenHeader,
  SegmentedControl,
  Select,
  SkeletonList,
  Switch,
  Text,
} from '~/components/ui';
import { useLabels, useTranslation } from '~/i18n';
import { toNumberValue } from '~/lib/format';
import { useThemeColors } from '~/theme/ThemeProvider';

type Draft = Record<string, string>;

const REWASH_MODES: RewashPenaltyMode[] = [
  'per_return',
  'free_quota',
  'rate_threshold',
  'flat_if_any',
];

/**
 * Ish haqi tariflari — web `PayrollRatesTab` bilan bir xil maydonlar:
 * model, xizmat tariflari / foiz, haydovchi, operator, qayta yuvish rejimi + split.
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
  const [payModel, setPayModel] = useState<PayModel>('per_unit');
  const [penaltyEnabled, setPenaltyEnabled] = useState(false);
  const [penaltyMode, setPenaltyMode] =
    useState<RewashPenaltyMode>('per_return');
  const [rateDraft, setRateDraft] = useState<
    Record<string, { washer: string; packager: string; onSite: string }>
  >({});

  useEffect(() => {
    const data = settings.data;
    if (!data) return;
    setPayModel(data.payModel);
    setPenaltyEnabled(data.rewashPenaltyEnabled);
    setPenaltyMode(data.rewashPenaltyMode ?? 'per_return');
    setDraft({
      washerPercent: data.washerPercent,
      packagerPercent: data.packagerPercent,
      onSiteWasherPercent: data.onSiteWasherPercent,
      driverPickupPercent: data.driverPickupPercent,
      driverDeliveryPercent: data.driverDeliveryPercent,
      operatorCommissionPercent: data.operatorCommissionPercent,
      operatorPerOrder: data.operatorPerOrder,
      operatorMinOrderAmount: data.operatorMinOrderAmount,
      rewashPenaltyFixed: data.rewashPenaltyFixed,
      rewashFreeQuota: String(data.rewashFreeQuota ?? 0),
      rewashRateThresholdPercent: data.rewashRateThresholdPercent,
      rewashSplitInternalWasherPercent:
        data.rewashSplitInternalWasherPercent ?? '100',
      rewashSplitClientWasherPercent:
        data.rewashSplitClientWasherPercent ?? '60',
    });
  }, [settings.data]);

  useEffect(() => {
    const rows = rates.data?.rows;
    if (!rows) return;
    const next: typeof rateDraft = {};
    for (const row of rows) {
      next[row.serviceId] = {
        washer: String(row.washerRate ?? 0),
        packager: String(row.packagerRate ?? 0),
        onSite: String(row.onSiteWasherRate ?? 0),
      };
    }
    setRateDraft(next);
  }, [rates.data]);

  const set = (patch: Draft) => setDraft((prev) => ({ ...prev, ...patch }));
  const num = (key: string) => toNumberValue(draft[key] ?? '0') ?? 0;
  const packagerFrom = (washerPct: string) =>
    Math.max(0, 100 - (toNumberValue(washerPct) ?? 0));

  const handleSave = () => {
    if (!settings.data) return;

    const freeQuota =
      penaltyMode === 'flat_if_any'
        ? Math.max(1, num('rewashFreeQuota') || 1)
        : num('rewashFreeQuota');

    updateSettings.mutate({
      payModel,
      washerPercent: num('washerPercent'),
      packagerPercent: num('packagerPercent'),
      onSiteWasherPercent: num('onSiteWasherPercent'),
      driverPickupPercent: num('driverPickupPercent'),
      driverDeliveryPercent: num('driverDeliveryPercent'),
      operatorCommissionPercent: num('operatorCommissionPercent'),
      operatorPerOrder: num('operatorPerOrder'),
      operatorMinOrderAmount: num('operatorMinOrderAmount'),
      rewashPenaltyMode: penaltyMode,
      rewashPenaltyEnabled: penaltyEnabled,
      rewashPenaltyFixed: num('rewashPenaltyFixed'),
      rewashFreeQuota: freeQuota,
      rewashRateThresholdPercent: num('rewashRateThresholdPercent'),
      rewashSplitInternalWasherPercent: Math.min(
        100,
        Math.max(0, num('rewashSplitInternalWasherPercent')),
      ),
      rewashSplitClientWasherPercent: Math.min(
        100,
        Math.max(0, num('rewashSplitClientWasherPercent')),
      ),
    });

    if (payModel === 'per_unit') {
      const rows = rates.data?.rows ?? [];
      if (rows.length > 0) {
        updateRates.mutate(
          rows.map((row) => ({
            serviceId: row.serviceId,
            washerRate:
              toNumberValue(rateDraft[row.serviceId]?.washer ?? '0') ?? 0,
            packagerRate:
              toNumberValue(rateDraft[row.serviceId]?.packager ?? '0') ?? 0,
            onSiteWasherRate:
              toNumberValue(rateDraft[row.serviceId]?.onSite ?? '0') ?? 0,
          })),
        );
      }
    }
  };

  const isLoading = settings.isLoading || rates.isLoading;
  const isPerUnit = payModel === 'per_unit';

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

            <Card>
              <CardHeader
                title={t('payrollSettings.model.label')}
                icon={Percent}
              />
              <SegmentedControl<PayModel>
                value={payModel}
                onChange={setPayModel}
                options={[
                  {
                    value: 'per_unit',
                    label: t('payrollSettings.model.perUnit'),
                  },
                  {
                    value: 'percent',
                    label: t('payrollSettings.model.percent'),
                  },
                ]}
              />
              <Text variant="caption" tone="muted" className="leading-4">
                {isPerUnit
                  ? t('payrollSettings.model.perUnitHint')
                  : t('payrollSettings.model.percentHint')}
              </Text>

              {isPerUnit ? (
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
              ) : (
                <>
                  <NumberField
                    label={t('payrollSettings.washer')}
                    value={draft.washerPercent ?? ''}
                    onChangeValue={(value) => set({ washerPercent: value })}
                    suffixLabel="%"
                  />
                  <NumberField
                    label={t('payrollSettings.packager')}
                    value={draft.packagerPercent ?? ''}
                    onChangeValue={(value) => set({ packagerPercent: value })}
                    suffixLabel="%"
                  />
                  <NumberField
                    label={t('payrollSettings.onSiteWasher')}
                    value={draft.onSiteWasherPercent ?? ''}
                    onChangeValue={(value) =>
                      set({ onSiteWasherPercent: value })
                    }
                    suffixLabel="%"
                  />
                </>
              )}
            </Card>

            {isPerUnit ? (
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
            ) : null}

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

            <Card>
              <CardHeader
                title={t('payrollSettings.rewashPenalty')}
                subtitle={t('payrollSettings.rewashPenaltyHint')}
                icon={RefreshCw}
              />
              <View className="flex-row items-center justify-between rounded-xl bg-muted/50 px-3.5 py-3">
                <Text variant="bodyStrong" className="flex-1 pr-3">
                  {penaltyEnabled
                    ? t('payrollSettings.rewashPenaltyOn')
                    : t('payrollSettings.rewashPenaltyOff')}
                </Text>
                <Switch
                  value={penaltyEnabled}
                  onValueChange={setPenaltyEnabled}
                />
              </View>

              {penaltyEnabled ? (
                <View className="gap-4">
                  <Select
                    value={penaltyMode}
                    onChange={setPenaltyMode}
                    placeholder={t('payrollSettings.rewashPenalty')}
                    hint={t(`payrollSettings.rewashModes.${penaltyMode}Hint`)}
                    options={REWASH_MODES.map((mode) => ({
                      value: mode,
                      label: t(`payrollSettings.rewashModes.${mode}`),
                      description: t(
                        `payrollSettings.rewashModes.${mode}Hint`,
                      ),
                    }))}
                  />

                  <NumberField
                    label={t('payrollSettings.rewashAmount')}
                    value={draft.rewashPenaltyFixed ?? ''}
                    onChangeValue={(value) =>
                      set({ rewashPenaltyFixed: value })
                    }
                    suffixLabel="so'm"
                  />

                  {penaltyMode === 'free_quota' ? (
                    <NumberField
                      label={t('payrollSettings.rewashFreeQuota')}
                      suffixLabel={t('payrollSettings.rewashFreeQuotaSuffix')}
                      value={draft.rewashFreeQuota ?? ''}
                      onChangeValue={(value) =>
                        set({ rewashFreeQuota: value })
                      }
                    />
                  ) : null}

                  {penaltyMode === 'flat_if_any' ? (
                    <NumberField
                      label={t('payrollSettings.rewashFlatMinCount')}
                      suffixLabel={t('payrollSettings.rewashFreeQuotaSuffix')}
                      value={
                        draft.rewashFreeQuota === '0'
                          ? '1'
                          : (draft.rewashFreeQuota ?? '1')
                      }
                      onChangeValue={(value) =>
                        set({ rewashFreeQuota: value })
                      }
                    />
                  ) : null}

                  {penaltyMode === 'rate_threshold' ? (
                    <NumberField
                      label={t('payrollSettings.rewashRateThreshold')}
                      suffixLabel="%"
                      value={draft.rewashRateThresholdPercent ?? ''}
                      onChangeValue={(value) =>
                        set({ rewashRateThresholdPercent: value })
                      }
                    />
                  ) : null}

                  <View className="gap-3 rounded-xl border border-border/80 bg-muted/30 p-3.5">
                    <View className="gap-1">
                      <Text variant="bodyStrong">
                        {t('payrollSettings.rewashSplitTitle')}
                      </Text>
                      <Text
                        variant="caption"
                        tone="muted"
                        className="leading-4"
                      >
                        {t('payrollSettings.rewashSplitHint')}
                      </Text>
                    </View>
                    <NumberField
                      label={t('payrollSettings.rewashSplitInternalWasher')}
                      suffixLabel="%"
                      value={draft.rewashSplitInternalWasherPercent ?? ''}
                      onChangeValue={(value) =>
                        set({ rewashSplitInternalWasherPercent: value })
                      }
                      hint={t('payrollSettings.rewashSplitPackagerHint', {
                        pct: packagerFrom(
                          draft.rewashSplitInternalWasherPercent ?? '100',
                        ),
                      })}
                    />
                    <NumberField
                      label={t('payrollSettings.rewashSplitClientWasher')}
                      suffixLabel="%"
                      value={draft.rewashSplitClientWasherPercent ?? ''}
                      onChangeValue={(value) =>
                        set({ rewashSplitClientWasherPercent: value })
                      }
                      hint={t('payrollSettings.rewashSplitPackagerHint', {
                        pct: packagerFrom(
                          draft.rewashSplitClientWasherPercent ?? '60',
                        ),
                      })}
                    />
                  </View>
                </View>
              ) : null}
            </Card>

            <Callout
              tone="info"
              icon={Info}
              title={t('payrollSettings.baseHint')}
              description={t('payrollSettings.note')}
            />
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
