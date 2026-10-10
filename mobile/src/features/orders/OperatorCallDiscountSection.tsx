import { BadgePercent, Handshake, Plus, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import {
  percentFromPrice,
  priceFromPercent,
  ruleRowThreshold,
  type ServicePriceRuleRow,
} from '@/modules/orders/lib/discount-form';
import type { OrderFormService } from '@/modules/orders/types/order.types';
import {
  Button,
  IconButton,
  SegmentedControl,
  Select,
  Switch,
  Text,
  TextField,
} from '~/components/ui';
import { useLabels, useTranslation } from '~/i18n';
import { formatMoney, formatNumber } from '~/lib/format';
import { cn } from '~/lib/utils';
import { useThemeColors } from '~/theme/ThemeProvider';

export type { ServicePriceRuleRow as ServicePriceOverrideRow } from '@/modules/orders/lib/discount-form';

/** Tizim narxidan farq («  · −26,7%»); farq yo'q bo'lsa — bo'sh. */
function diffLabel(catalogPrice: string, price: string): string {
  const base = Number(catalogPrice) || 0;
  const value = Number(price);
  if (!base || !Number.isFinite(value)) return '';
  const diff = ((value - base) / base) * 100;
  if (Math.abs(diff) < 0.05) return '';
  const rounded = formatNumber(Math.abs(Math.round(diff * 10) / 10));
  return `  · ${diff > 0 ? '+' : '−'}${rounded}%`;
}

/**
 * Bitta kelishilgan narx qatori — web `ServicePriceOverrideRow` bilan bir
 * xil: xizmat, ixtiyoriy hajm sharti («50 m² dan») va narx so'mda yoki
 * tizim narxidan foizda (saqlanadigani so'm). Pastda qator BITTA jumla
 * bilan nima kelishilganini aytadi.
 */
function AgreedPriceRow({
  index,
  row,
  services,
  serviceOptions,
  canRemove,
  onChange,
  onRemove,
}: {
  index: number;
  row: ServicePriceRuleRow;
  services: OrderFormService[];
  serviceOptions: { value: string; label: string }[];
  canRemove: boolean;
  onChange: (row: ServicePriceRuleRow) => void;
  onRemove: () => void;
}) {
  const { t } = useTranslation();
  const labels = useLabels();
  const [mode, setMode] = useState<'amount' | 'percent'>('amount');
  const [percent, setPercent] = useState('');
  // Switch — forma qiymati: yoqilgan-u bo'sh shart validatsiyada ushlanadi
  // (jimgina «har doim» bo'lib saqlanmasin).
  const conditional = row.conditional ?? !!row.minQuantity;
  const catalog = services.find((s) => s.id === row.serviceId);
  const unit = catalog
    ? (labels.serviceUnits[catalog.unitType] ?? catalog.unitType)
    : '';
  const threshold = ruleRowThreshold(row);

  const applyPercent = (value: string, serviceId = row.serviceId) => {
    setPercent(value);
    const price = services.find((s) => s.id === serviceId)?.pricePerUnit;
    onChange({
      ...row,
      serviceId,
      unitPrice: price ? priceFromPercent(price, value) : '',
    });
  };

  return (
    <View className="gap-2 rounded-xl border border-border bg-muted/30 p-3">
      <View className="flex-row items-center justify-between">
        <Text variant="caption" tone="muted">
          {t('createOrder.item.label', { number: index + 1 })}
        </Text>
        {canRemove ? (
          <IconButton
            icon={Trash2}
            accessibilityLabel={t('createOrder.item.remove')}
            onPress={onRemove}
          />
        ) : null}
      </View>
      <Select
        label={t('common.fields.service')}
        value={row.serviceId}
        onChange={(serviceId) =>
          mode === 'percent'
            ? applyPercent(percent, serviceId)
            : onChange({ ...row, serviceId })
        }
        options={serviceOptions}
        searchable
      />
      <SegmentedControl
        value={mode}
        onChange={(next) => {
          setMode(next);
          // Kiritilgan narx yo'qolmasin — undan foiz chiqariladi.
          if (next === 'percent') {
            setPercent(percentFromPrice(catalog?.pricePerUnit, row.unitPrice));
          }
        }}
        options={[
          { value: 'amount', label: t('createOrder.discount.priceInAmount') },
          { value: 'percent', label: t('createOrder.discount.priceInPercent') },
        ]}
      />
      {mode === 'percent' ? (
        <TextField
          label={t('createOrder.discount.percentOffLabel')}
          value={percent}
          onChangeText={(value) => applyPercent(value)}
          keyboardType="decimal-pad"
          editable={!!catalog}
        />
      ) : (
        <TextField
          label={t('createOrder.discount.customPrice')}
          value={row.unitPrice}
          onChangeText={(unitPrice) => onChange({ ...row, unitPrice })}
          keyboardType="decimal-pad"
        />
      )}
      {/* Hajm sharti IXTIYORIY: odatiy kelishuv hajmdan qat'i nazar. */}
      <View className="flex-row items-center justify-between gap-3 py-1">
        <Text variant="body" className="flex-1">
          {t('createOrder.discount.conditionToggle')}
        </Text>
        <Switch
          value={conditional}
          onValueChange={(next) =>
            onChange({
              ...row,
              conditional: next,
              minQuantity: next ? row.minQuantity : '',
            })
          }
        />
      </View>
      {conditional ? (
        <TextField
          label={t('createOrder.discount.minQuantityLabel', { unit: unit || '—' })}
          value={row.minQuantity ?? ''}
          onChangeText={(minQuantity) => onChange({ ...row, minQuantity })}
          keyboardType="decimal-pad"
          error={
            !threshold ? t('createOrder.discount.thresholdMissing') : undefined
          }
        />
      ) : null}
      {catalog && row.unitPrice && !(conditional && !threshold) ? (
        // Kelishuv NARXLAR bilan (web `AgreedPriceResult` bilan bir xil):
        // shartli bo'lsa ikki pog'ona — «50 m² gacha» va «50 m² dan oshsa».
        <View className="gap-1 rounded-xl bg-primary/5 px-3 py-2">
          {conditional ? (
            <>
              <Text variant="caption" tone="muted">
                {`${t('createOrder.discount.tierBelow', {
                  min: formatNumber(threshold),
                  unit,
                })}: ${formatMoney(catalog.pricePerUnit)}/${unit}`}
              </Text>
              <Text variant="caption" className="font-semibold">
                {`${t('createOrder.discount.tierFrom', {
                  min: formatNumber(threshold),
                  unit,
                })}: ${formatMoney(row.unitPrice)}/${unit}`}
                {diffLabel(catalog.pricePerUnit, row.unitPrice)}
              </Text>
              <Text variant="caption" tone="muted">
                {t('createOrder.discount.wholeVolumeNote')}
              </Text>
            </>
          ) : (
            <Text variant="caption" className="font-semibold">
              {`${t('createOrder.discount.ruleAlways')}: ${formatMoney(
                catalog.pricePerUnit,
              )} → ${formatMoney(row.unitPrice)}/${unit}`}
              {diffLabel(catalog.pricePerUnit, row.unitPrice)}
            </Text>
          )}
        </View>
      ) : catalog && !row.unitPrice ? (
        <Text variant="caption" tone="muted">
          {t('createOrder.discount.catalogPrice', {
            price: `${formatMoney(catalog.pricePerUnit)}/${unit}`,
          })}
        </Text>
      ) : null}
    </View>
  );
}

function PricingToggleRow({
  title,
  hint,
  icon: Icon,
  enabled,
  onEnabledChange,
}: {
  title: string;
  hint: string;
  icon: typeof Handshake;
  enabled: boolean;
  onEnabledChange: (value: boolean) => void;
}) {
  const colors = useThemeColors();

  return (
    <View
      className={cn(
        'flex-row items-start justify-between gap-3 rounded-2xl border p-3.5',
        enabled ? 'border-primary/35 bg-primary/5' : 'border-border',
      )}
    >
      <View className="min-w-0 flex-1 flex-row items-start gap-3">
        <View
          className={cn(
            'size-10 items-center justify-center rounded-xl',
            enabled ? 'bg-primary/15' : 'bg-muted',
          )}
        >
          <Icon
            size={16}
            color={enabled ? colors.primary : colors.mutedForeground}
          />
        </View>
        <View className="min-w-0 flex-1 gap-0.5 pt-0.5">
          <Text variant="bodyStrong">{title}</Text>
          <Text variant="caption" tone="muted">
            {hint}
          </Text>
        </View>
      </View>
      <Switch value={enabled} onValueChange={onEnabledChange} />
    </View>
  );
}

/**
 * Buyurtma ochishda narx sozlash — web `OrderDiscountSection` ning mobil varianti.
 * Ikki mustaqil Switch: kelishilgan narx va buyurtma chegirmasi.
 */
export function OperatorCallDiscountSection({
  servicePriceEnabled,
  onServicePriceEnabledChange,
  discountEnabled,
  onDiscountEnabledChange,
  discountPercent,
  onDiscountPercentChange,
  discountAmount,
  onDiscountAmountChange,
  servicePriceOverrides,
  onServicePriceOverridesChange,
  services,
  percentError,
  amountError,
}: {
  servicePriceEnabled: boolean;
  onServicePriceEnabledChange: (value: boolean) => void;
  discountEnabled: boolean;
  onDiscountEnabledChange: (value: boolean) => void;
  discountPercent: string;
  onDiscountPercentChange: (value: string) => void;
  discountAmount: string;
  onDiscountAmountChange: (value: string) => void;
  servicePriceOverrides: ServicePriceRuleRow[];
  onServicePriceOverridesChange: (rows: ServicePriceRuleRow[]) => void;
  services: OrderFormService[];
  percentError?: string;
  amountError?: string;
}) {
  const { t } = useTranslation();
  const labels = useLabels();

  const serviceOptions = services.map((service) => ({
    value: service.id,
    label: `${service.name} (${labels.serviceUnits[service.unitType] ?? service.unitType})`,
  }));

  return (
    <View className="gap-5">
      <View className="gap-3">
        <PricingToggleRow
          title={t('createOrder.discount.modeService')}
          hint={t('createOrder.discount.serviceHint')}
          icon={Handshake}
          enabled={servicePriceEnabled}
          onEnabledChange={onServicePriceEnabledChange}
        />

        {servicePriceEnabled ? (
          <View className="gap-3">
            {servicePriceOverrides.map((row, index) => (
              <AgreedPriceRow
                key={`override-${index}`}
                index={index}
                row={row}
                services={services}
                serviceOptions={serviceOptions}
                canRemove={servicePriceOverrides.length > 1}
                onChange={(nextRow) => {
                  const next = [...servicePriceOverrides];
                  next[index] = nextRow;
                  onServicePriceOverridesChange(next);
                }}
                onRemove={() =>
                  onServicePriceOverridesChange(
                    servicePriceOverrides.filter((_, i) => i !== index),
                  )
                }
              />
            ))}

            <Button
              label={t('createOrder.discount.addServicePrice')}
              icon={Plus}
              variant="outline"
              onPress={() =>
                onServicePriceOverridesChange([
                  ...servicePriceOverrides,
                  {
                    serviceId: '',
                    unitPrice: '',
                    minQuantity: '',
                    conditional: false,
                  },
                ])
              }
            />
          </View>
        ) : null}
      </View>

      <View className="gap-3">
        <PricingToggleRow
          title={t('createOrder.discount.orderDiscountLabel')}
          hint={t('createOrder.discount.orderDiscountHint')}
          icon={BadgePercent}
          enabled={discountEnabled}
          onEnabledChange={onDiscountEnabledChange}
        />

        {discountEnabled ? (
          <View className="gap-3">
            <TextField
              label={t('createOrder.discount.percentLabel')}
              value={discountPercent}
              onChangeText={onDiscountPercentChange}
              error={percentError}
              keyboardType="decimal-pad"
            />
            <TextField
              label={t('createOrder.discount.amountLabel')}
              value={discountAmount}
              onChangeText={onDiscountAmountChange}
              error={amountError}
              keyboardType="decimal-pad"
            />
          </View>
        ) : null}
      </View>
    </View>
  );
}
