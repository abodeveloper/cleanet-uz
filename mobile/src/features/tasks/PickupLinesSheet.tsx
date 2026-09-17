import { Plus, Trash2 } from 'lucide-react-native';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import type { PickupLinePayload } from '@/modules/orders';
import { useOrderFormData } from '@/modules/orders';
import { filterServicesForFulfillment } from '@/modules/services';
import {
  defaultUnitPriceInput,
  isUnitPriceAboveAgreed,
  resolveAgreedUnitPrice,
  resolveCatalogUnitPrice,
  type ServicePriceOverride,
} from '@/lib/order-pricing';
import { useTranslation } from '~/i18n';
import { formatMoney, toNumberValue } from '~/lib/format';
import {
  Badge,
  Button,
  Card,
  IconButton,
  NumberField,
  Select,
  Sheet,
  Text,
} from '~/components/ui';

interface Line {
  key: string;
  serviceId: string;
  quantity: string;
  width: string;
  length: string;
  unitPrice: string;
}

/** Tahrir uchun saqlangan buyum — web `pickupLinesFromItems` bilan bir xil maydonlar. */
export type PickupSheetItem = {
  serviceId?: string | null;
  quantity?: number | string | null;
  width?: number | string | null;
  length?: number | string | null;
  unitPrice?: number | string | null;
};

function emptyLine(): Line {
  return {
    key: `${Date.now()}-${Math.random()}`,
    serviceId: '',
    quantity: '1',
    width: '',
    length: '',
    unitPrice: '',
  };
}

function linesFromItems(items?: PickupSheetItem[] | null): Line[] {
  if (!items?.length) return [emptyLine()];
  return items.map((item) => ({
    key: `${Date.now()}-${Math.random()}`,
    serviceId: item.serviceId ?? '',
    quantity: String(item.quantity ?? 1),
    width: item.width != null ? String(item.width) : '',
    length: item.length != null ? String(item.length) : '',
    unitPrice: item.unitPrice != null ? String(item.unitPrice) : '',
  }));
}

/**
 * Mijozda qabul qilingan buyumlarni yozish. Web'dagi `PickupLinesEditor` ning
 * mobil varianti: har qator alohida karta, o'lcham maydonlari xizmat birligiga
 * qarab ko'rinadi (dona xizmatida eni/bo'yi so'ralmaydi).
 */
export function PickupLinesSheet({
  visible,
  onClose,
  onSubmit,
  loading,
  title,
  subtitle,
  submitLabel,
  submitDisabled,
  extra,
  variant = 'pickup',
  servicePriceOverrides,
  initialItems,
}: {
  visible: boolean;
  onClose: () => void;
  onSubmit: (lines: PickupLinePayload[]) => void;
  loading?: boolean;
  title?: string;
  subtitle?: string;
  /** Saqlash tugmasi yorlig'i — olib kelish va joyida buyum yozishda «Buyumlarni saqlash». */
  submitLabel?: string;
  /** Qo'shimcha shart (masalan ulushlar yig'indisi 100 emas). */
  submitDisabled?: boolean;
  /** Qatorlar ostiga qo'shiladigan blok — jamoa va ulushlar uchun. */
  extra?: ReactNode;
  variant?: 'pickup' | 'on_site';
  servicePriceOverrides?: ServicePriceOverride[] | null;
  /** Tahrir: ochilganda shu buyumlar bilan to'ldiriladi (bo'sh = yangi qator). */
  initialItems?: PickupSheetItem[] | null;
}) {
  const { t } = useTranslation();
  const { data: formData } = useOrderFormData();
  const [lines, setLines] = useState<Line[]>([emptyLine()]);
  const showPrice = variant === 'on_site';

  // Faqat ochilganda to'ldiriladi — tahrir paytida prop o'zgarsa forma tozalanmasin.
  useEffect(() => {
    if (visible) setLines(linesFromItems(initialItems));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- seed on open only
  }, [visible]);

  const services = useMemo(
    () =>
      filterServicesForFulfillment(
        formData?.services ?? [],
        variant === 'on_site' ? 'on_site' : 'workshop',
      ),
    [formData?.services, variant],
  );
  const serviceOptions = useMemo(
    () =>
      services.map((service) => ({
        value: service.id,
        label: service.name,
      })),
    [services],
  );

  const update = (key: string, patch: Partial<Line>) =>
    setLines((prev) =>
      prev.map((line) => (line.key === key ? { ...line, ...patch } : line)),
    );

  const payload: PickupLinePayload[] = lines
    .filter((line) => line.serviceId && (toNumberValue(line.quantity) ?? 0) > 0)
    .map((line) => ({
      serviceId: line.serviceId,
      quantity: toNumberValue(line.quantity) ?? 1,
      width: toNumberValue(line.width) ?? undefined,
      length: toNumberValue(line.length) ?? undefined,
      unitPrice: showPrice
        ? (toNumberValue(line.unitPrice) ?? undefined)
        : undefined,
    }));

  const priceBlocked = showPrice
    ? lines.some((line) =>
        isUnitPriceAboveAgreed(
          line.unitPrice,
          line.serviceId,
          servicePriceOverrides,
        ),
      )
    : false;

  const totalItems = payload.reduce((sum, line) => sum + line.quantity, 0);

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={title ?? t('tasks.pickup.recordTitle')}
      subtitle={subtitle ?? t('tasks.pickup.recordHint')}
      scrollable
    >
      {lines.map((line, index) => {
        const service = services.find((item) => item.id === line.serviceId);
        const isArea = service?.unitType === 'sq_meter';
        const catalogPrice = service
          ? resolveCatalogUnitPrice({
              pricePerUnit: service.pricePerUnit,
              unitType: service.unitType,
            })
          : null;
        const agreedPrice = resolveAgreedUnitPrice(
          line.serviceId,
          servicePriceOverrides,
        );
        const aboveAgreed =
          showPrice &&
          isUnitPriceAboveAgreed(
            line.unitPrice,
            line.serviceId,
            servicePriceOverrides,
          );

        return (
          <Card key={line.key} className="gap-3">
            <View className="flex-row items-center justify-between">
              <Text variant="label" tone="muted">
                {index + 1}
              </Text>
              {lines.length > 1 ? (
                <IconButton
                  icon={Trash2}
                  variant="ghost"
                  accessibilityLabel={t('common.actions.delete')}
                  onPress={() =>
                    setLines((prev) =>
                      prev.filter((item) => item.key !== line.key),
                    )
                  }
                />
              ) : null}
            </View>

            <Select
              label={t('common.fields.service')}
              value={line.serviceId}
              options={serviceOptions}
              onChange={(value) => {
                const next = services.find((item) => item.id === value);
                update(line.key, {
                  serviceId: value,
                  width: '',
                  length: '',
                  unitPrice: showPrice
                    ? defaultUnitPriceInput(
                        value,
                        next?.pricePerUnit,
                        servicePriceOverrides,
                      )
                    : line.unitPrice,
                });
              }}
            />

            <NumberField
              label={t('createOrder.fields.quantity')}
              value={line.quantity}
              onChangeValue={(value) => update(line.key, { quantity: value })}
            />

            {showPrice ? (
              <View className="gap-1.5">
                <NumberField
                  label={t('createOrder.item.unitPrice')}
                  value={line.unitPrice}
                  onChangeValue={(value) =>
                    update(line.key, { unitPrice: value })
                  }
                  error={
                    aboveAgreed && agreedPrice != null
                      ? t('tasks.queue.unitPriceAboveAgreed', {
                          price: formatMoney(agreedPrice),
                        })
                      : undefined
                  }
                />
                {!aboveAgreed && catalogPrice != null ? (
                  <View className="flex-row flex-wrap items-center gap-1.5">
                    {agreedPrice != null ? (
                      <Badge
                        label={t('orderDetail.pricing.agreedPrice')}
                        tone="neutral"
                      />
                    ) : null}
                    <Text variant="caption" tone="muted">
                      {t('orderDetail.pricing.catalogPrice', {
                        price: formatMoney(catalogPrice),
                      })}
                    </Text>
                  </View>
                ) : null}
              </View>
            ) : null}

            {isArea ? (
              <View className="flex-row gap-3">
                <NumberField
                  containerClassName="min-w-0 flex-1"
                  label={t('createOrder.fields.width')}
                  value={line.width}
                  onChangeValue={(value) => update(line.key, { width: value })}
                  suffixLabel="m"
                />
                <NumberField
                  containerClassName="min-w-0 flex-1"
                  label={t('createOrder.fields.length')}
                  value={line.length}
                  onChangeValue={(value) => update(line.key, { length: value })}
                  suffixLabel="m"
                />
              </View>
            ) : null}
          </Card>
        );
      })}

      <Button
        label={t('tasks.pickup.addService')}
        icon={Plus}
        variant="outline"
        fullWidth
        onPress={() => setLines((prev) => [...prev, emptyLine()])}
      />

      <Text variant="caption" tone="muted">
        {t('tasks.pickup.optionalMeasure')}
      </Text>
      <Text variant="label">
        {t('tasks.pickup.totalItems', { count: totalItems })}
      </Text>

      {extra}

      <Button
        label={submitLabel ?? t('tasks.actions.savePickupItems')}
        size="lg"
        fullWidth
        haptic="success"
        loading={loading}
        disabled={payload.length === 0 || Boolean(submitDisabled) || priceBlocked}
        onPress={() => onSubmit(payload)}
      />
    </Sheet>
  );
}
