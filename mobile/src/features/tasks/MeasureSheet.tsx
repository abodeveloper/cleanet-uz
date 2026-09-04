import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import type { QueueItem } from '@/modules/orders';
import { calculateItemArea } from '@/modules/orders';
import {
  hasCustomUnitPrice,
  isUnitPriceAboveAgreed,
  resolveAgreedUnitPrice,
  resolveCatalogUnitPrice,
  resolveEffectiveUnitPrice,
} from '@/lib/order-pricing';
import { useTranslation } from '~/i18n';
import { formatMoney, toNumberValue } from '~/lib/format';
import { Badge, Button, NumberField, Sheet, StatRow, Text } from '~/components/ui';

function formatQueueUnitPrice(item: QueueItem): string {
  if (!item.catalogUnitPrice || !item.unitType) return '';
  const effective = resolveEffectiveUnitPrice(
    { serviceId: item.serviceId, unitPrice: item.unitPrice },
    { pricePerUnit: item.catalogUnitPrice, unitType: item.unitType },
    item.servicePriceOverrides,
  );
  return effective != null && !Number.isNaN(effective) ? String(effective) : '';
}

/**
 * Yuvishni boshlashdan oldingi o'lchov. Birlik turiga qarab maydon o'zgaradi:
 * m² uchun eni×bo'yi, kg uchun vazn, dona uchun o'lchov so'ralmaydi.
 * Narx shu yerda ko'rinadi — xodim nima hisoblanayotganini ko'rib turadi.
 */
export function MeasureSheet({
  item,
  visible,
  onClose,
  onSubmit,
  loading,
}: {
  item: QueueItem | null;
  visible: boolean;
  onClose: () => void;
  onSubmit: (payload: {
    width?: number;
    length?: number;
    area?: number;
    unitPrice?: number;
  }) => void;
  loading?: boolean;
}) {
  const { t } = useTranslation();

  const [width, setWidth] = useState('');
  const [length, setLength] = useState('');
  const [weight, setWeight] = useState('');
  const [unitPrice, setUnitPrice] = useState('');

  useEffect(() => {
    if (!visible || !item) return;
    setWidth(item.width ?? '');
    setLength(item.length ?? '');
    setWeight(item.unitType === 'kg' ? (item.area ?? '') : '');
    setUnitPrice(formatQueueUnitPrice(item));
  }, [visible, item]);

  const unitType = item?.unitType ?? 'piece';
  const pricedService =
    item?.catalogUnitPrice && item.unitType
      ? { pricePerUnit: item.catalogUnitPrice, unitType: item.unitType }
      : undefined;
  const customPrice =
    item && pricedService
      ? hasCustomUnitPrice(
          { serviceId: item.serviceId, unitPrice: item.unitPrice },
          pricedService,
          item.servicePriceOverrides,
        )
      : false;
  const catalogPrice = pricedService
    ? resolveCatalogUnitPrice(pricedService)
    : null;
  const hasAgreedOverride = Boolean(
    item?.servicePriceOverrides?.some(
      (o) => o.serviceId === item.serviceId && o.unitPrice,
    ),
  );
  const agreedUnitPrice = item
    ? resolveAgreedUnitPrice(item.serviceId, item.servicePriceOverrides)
    : null;
  const unitPriceAboveAgreed = Boolean(
    item &&
      isUnitPriceAboveAgreed(
        unitPrice,
        item.serviceId,
        item.servicePriceOverrides,
      ),
  );
  const unitPriceError =
    unitPriceAboveAgreed && agreedUnitPrice != null
      ? t('tasks.queue.unitPriceAboveAgreed', {
          price: formatMoney(agreedUnitPrice),
        })
      : undefined;
  const measureHint =
    unitPriceError || (customPrice && catalogPrice != null)
      ? undefined
      : t('tasks.queue.driverMeasureHint');
  const area = useMemo(
    () =>
      unitType === 'sq_meter'
        ? calculateItemArea(width, length)
        : unitType === 'kg'
          ? toNumberValue(weight)
          : null,
    [unitType, width, length, weight],
  );

  const price = toNumberValue(unitPrice);
  const lineTotal =
    price !== null && price >= 0
      ? unitType === 'piece'
        ? price * (item?.quantity ?? 1)
        : area !== null
          ? area * price
          : null
      : null;

  const canSubmit =
    (unitType === 'piece' || (area !== null && area > 0)) &&
    !unitPriceAboveAgreed;

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={t('tasks.actions.startWash')}
      subtitle={item ? `${item.shortId} · ${item.serviceName}` : undefined}
    >
      {unitType === 'sq_meter' ? (
        <View className="flex-row gap-3">
          <NumberField
            containerClassName="flex-1"
            label={t('createOrder.fields.width')}
            value={width}
            onChangeValue={setWidth}
            suffixLabel="m"
            autoFocus
          />
          <NumberField
            containerClassName="flex-1"
            label={t('createOrder.fields.length')}
            value={length}
            onChangeValue={setLength}
            suffixLabel="m"
          />
        </View>
      ) : unitType === 'kg' ? (
        <NumberField
          label={t('createOrder.fields.weight')}
          value={weight}
          onChangeValue={setWeight}
          suffixLabel="kg"
          autoFocus
        />
      ) : (
        <Text variant="body" tone="muted">
          {t('tasks.fields.pieceCount', { count: item?.quantity ?? 1 })}
        </Text>
      )}

      <View className="gap-1.5">
        <NumberField
          label={t('common.fields.price')}
          value={unitPrice}
          onChangeValue={setUnitPrice}
          hint={measureHint}
          error={unitPriceError}
        />
        {!unitPriceError && customPrice && catalogPrice != null ? (
          <View className="flex-row flex-wrap items-center gap-1.5">
            {hasAgreedOverride ? (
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

      <View className="rounded-xl bg-muted p-3">
        {area !== null ? (
          <StatRow
            label={t('common.fields.area')}
            value={`${area} ${unitType === 'kg' ? 'kg' : 'm²'}`}
          />
        ) : null}
        {lineTotal !== null ? (
          <StatRow
            label={t('common.fields.totalAmount')}
            value={formatMoney(lineTotal)}
            tone="primary"
          />
        ) : null}
      </View>

      <Button
        label={t('tasks.actions.startWash')}
        size="lg"
        fullWidth
        haptic="success"
        loading={loading}
        disabled={!canSubmit}
        onPress={() =>
          onSubmit({
            width: unitType === 'sq_meter' ? (toNumberValue(width) ?? undefined) : undefined,
            length: unitType === 'sq_meter' ? (toNumberValue(length) ?? undefined) : undefined,
            area: area ?? undefined,
            unitPrice: price ?? undefined,
          })
        }
      />
    </Sheet>
  );
}
