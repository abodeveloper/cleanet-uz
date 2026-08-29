import { Plus, Trash2 } from 'lucide-react-native';
import { View } from 'react-native';
import type { OrderFormService } from '@/modules/orders/types/order.types';
import { Button, IconButton, Select, Switch, Text, TextField } from '~/components/ui';
import { useLabels, useTranslation } from '~/i18n';
import { formatMoney } from '~/lib/format';

export interface ServicePriceOverrideRow {
  serviceId: string;
  unitPrice: string;
}

/**
 * Buyurtma ochishda chegirma — web `OrderDiscountSection` ning mobil varianti.
 * React-hook-form yo'q; qiymatlar yuqoridagi forma state'dan keladi.
 */
export function OperatorCallDiscountSection({
  enabled,
  onEnabledChange,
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
  enabled: boolean;
  onEnabledChange: (value: boolean) => void;
  discountPercent: string;
  onDiscountPercentChange: (value: string) => void;
  discountAmount: string;
  onDiscountAmountChange: (value: string) => void;
  servicePriceOverrides: ServicePriceOverrideRow[];
  onServicePriceOverridesChange: (rows: ServicePriceOverrideRow[]) => void;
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
    <View className="gap-3">
      <View className="flex-row items-center justify-between py-1">
        <Text variant="bodyStrong">{t('createOrder.discount.enable')}</Text>
        <Switch value={enabled} onValueChange={onEnabledChange} />
      </View>

      {enabled ? (
        <>
          {/* Uch tur birga ishlaydi — web'dagi kabi shu yerda tushuntiriladi. */}
          <Text variant="caption" tone="muted">
            {t('createOrder.discount.combinedHint')}
          </Text>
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

          <Text variant="bodyStrong">
            {t('createOrder.discount.modeService')}
          </Text>
          <Text variant="caption" tone="muted">
            {t('createOrder.discount.serviceHint')}
          </Text>

          {servicePriceOverrides.map((row, index) => {
            const catalog = services.find((s) => s.id === row.serviceId);
            return (
              <View
                key={`override-${index}`}
                className="gap-2 rounded-xl border border-border bg-muted/30 p-3"
              >
                <View className="flex-row items-center justify-between">
                  <Text variant="caption" tone="muted">
                    {t('createOrder.item.label', { number: index + 1 })}
                  </Text>
                  {servicePriceOverrides.length > 1 ? (
                    <IconButton
                      icon={Trash2}
                      accessibilityLabel={t('createOrder.item.remove')}
                      onPress={() =>
                        onServicePriceOverridesChange(
                          servicePriceOverrides.filter((_, i) => i !== index),
                        )
                      }
                    />
                  ) : null}
                </View>
                <Select
                  label={t('common.fields.service')}
                  value={row.serviceId}
                  onChange={(serviceId) => {
                    const next = [...servicePriceOverrides];
                    next[index] = { ...next[index], serviceId };
                    onServicePriceOverridesChange(next);
                  }}
                  options={serviceOptions}
                  searchable
                />
                <TextField
                  label={t('createOrder.discount.customPrice')}
                  value={row.unitPrice}
                  onChangeText={(unitPrice) => {
                    const next = [...servicePriceOverrides];
                    next[index] = { ...next[index], unitPrice };
                    onServicePriceOverridesChange(next);
                  }}
                  keyboardType="decimal-pad"
                />
                {catalog ? (
                  <Text variant="caption" tone="muted">
                    {t('createOrder.discount.catalogPrice', {
                      price: formatMoney(catalog.pricePerUnit),
                    })}
                  </Text>
                ) : null}
              </View>
            );
          })}

          <Button
            label={t('createOrder.discount.addServicePrice')}
            icon={Plus}
            variant="outline"
            onPress={() =>
              onServicePriceOverridesChange([
                ...servicePriceOverrides,
                { serviceId: '', unitPrice: '' },
              ])
            }
          />
        </>
      ) : null}
    </View>
  );
}
