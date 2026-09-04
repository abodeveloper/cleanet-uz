import { BadgePercent, Handshake, Plus, Trash2 } from 'lucide-react-native';
import { View } from 'react-native';
import type { OrderFormService } from '@/modules/orders/types/order.types';
import { Button, IconButton, Select, Switch, Text, TextField } from '~/components/ui';
import { useLabels, useTranslation } from '~/i18n';
import { formatMoney } from '~/lib/format';
import { cn } from '~/lib/utils';
import { useThemeColors } from '~/theme/ThemeProvider';

export interface ServicePriceOverrideRow {
  serviceId: string;
  unitPrice: string;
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
