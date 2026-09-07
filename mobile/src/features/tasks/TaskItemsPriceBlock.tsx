import { Handshake, Percent, TicketPercent, Wallet } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import type { ServicePriceOverride } from '@/lib/order-pricing';
import {
  computeItemLineTotal,
  hasCustomUnitPrice,
  isPricePending,
  resolveCatalogUnitPrice,
  resolveEffectiveUnitPrice,
} from '@/lib/order-pricing';
import {
  computeOrderDiscountBreakdown,
  resolveOrderDiscountInputs,
} from '@/lib/order-discount';
import { Badge, Text } from '~/components/ui';
import { DefectGallery } from '~/features/orders/DefectGallery';
import { formatMoney, formatSqMeterLabel } from '~/lib/format';
import { formatShortId } from '~/lib/short-id';
import { useTranslation } from '~/i18n';
import { useThemeColors } from '~/theme/ThemeProvider';

export type TaskPricedItem = {
  id: string;
  shortId: string;
  serviceId?: string;
  serviceName?: string | null;
  unitType?: string | null;
  servicePricePerUnit?: string | null;
  service?: {
    id: string;
    name: string;
    unitType: string;
    pricePerUnit: string;
  } | null;
  unitPrice?: string | null;
  area?: string | null;
  quantity?: number | null;
  width?: string | null;
  length?: string | null;
  defectPhotos?: string[] | null;
  defectNote?: string | null;
};

function pricedService(item: TaskPricedItem) {
  const unitType = item.service?.unitType ?? item.unitType;
  const pricePerUnit =
    item.service?.pricePerUnit ?? item.servicePricePerUnit;
  if (!unitType || pricePerUnit == null || pricePerUnit === '') return undefined;
  return { pricePerUnit, unitType };
}

function itemMeasure(
  item: TaskPricedItem,
  t: (key: string, params?: Record<string, string | number>) => string,
) {
  const unitType = item.service?.unitType ?? item.unitType;
  if (unitType === 'piece') {
    return t('tasks.fields.pieceCount', { count: item.quantity ?? 1 });
  }
  if (unitType === 'kg') {
    return item.area ? `${item.area} kg` : t('tasks.fields.measurePending');
  }
  return (
    formatSqMeterLabel({
      width: item.width,
      length: item.length,
      area: item.area,
    }) || t('tasks.fields.measurePending')
  );
}

function unitPriceSuffix(
  unitType: string | null | undefined,
  t: (key: string) => string,
) {
  if (unitType === 'sq_meter') return ` ${t('orderDetail.pricing.perSqm')}`;
  if (unitType === 'piece') return ` ${t('orderDetail.pricing.perPiece')}`;
  if (unitType === 'kg') return ` ${t('orderDetail.pricing.perKg')}`;
  return '';
}

/**
 * Buyumlar: o‘lchov, birlik narx, qator jami va chegirma — joyida yuvuvchi
 * kartasi bilan bir xil hisob.
 */
export function TaskItemsPriceBlock({
  items,
  servicePriceOverrides,
  discountType,
  discountPercent,
  discountValue,
  totalAmount,
  paidAmount,
  waivedAmount,
  advanceTotal,
  renderItemActions,
}: {
  items: TaskPricedItem[];
  servicePriceOverrides?: ServicePriceOverride[] | null;
  discountType?: string;
  discountPercent?: string | null;
  discountValue?: string | null;
  totalAmount?: string | number | null;
  paidAmount?: string | number | null;
  waivedAmount?: string | number | null;
  advanceTotal?: string | number | null;
  renderItemActions?: (item: TaskPricedItem) => ReactNode;
}) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const overrides = servicePriceOverrides;

  if (items.length === 0) return null;

  const subtotal = items.reduce((sum, item) => {
    const line = computeItemLineTotal(
      {
        serviceId: item.service?.id ?? item.serviceId,
        unitPrice: item.unitPrice,
        area: item.area,
        quantity: item.quantity,
      },
      pricedService(item),
      overrides,
    );
    return sum + (line ?? 0);
  }, 0);
  const { percent, amount } = resolveOrderDiscountInputs({
    discountType,
    discountPercent,
    discountValue,
  });
  const { percentDeduction, amountDeduction } = computeOrderDiscountBreakdown(
    subtotal,
    percent,
    amount,
  );
  const showBreakdown = percent > 0 || amount > 0;
  const displayTotal =
    totalAmount != null && totalAmount !== ''
      ? Number(totalAmount)
      : subtotal;
  const paid = Number(paidAmount ?? 0);
  const waived = Number(waivedAmount ?? 0);
  const advance = Number(advanceTotal ?? 0);
  const remaining = Number.isFinite(displayTotal)
    ? Math.max(0, displayTotal - paid - waived)
    : null;
  const showAdvance = advance > 0.009;
  const otherPaid = Math.max(0, paid - advance);
  const showOtherPaid = otherPaid > 0.009;
  const showDue =
    remaining != null &&
    (showAdvance || showOtherPaid || waived > 0.009 || remaining > 0.009);

  return (
    <View className="gap-3 rounded-xl bg-muted p-3">
      <Text variant="label" tone="muted" className="uppercase">
        {t('tasks.fields.items')} ({items.length})
      </Text>
      {items.map((item) => {
        const service = pricedService(item);
        const pending = service
          ? isPricePending({ area: item.area, quantity: item.quantity }, service)
          : false;
        const effective = resolveEffectiveUnitPrice(
          {
            serviceId: item.service?.id ?? item.serviceId,
            unitPrice: item.unitPrice,
          },
          service,
          overrides,
        );
        const catalog = service ? resolveCatalogUnitPrice(service) : null;
        const custom = service
          ? hasCustomUnitPrice(
              {
                serviceId: item.service?.id ?? item.serviceId,
                unitPrice: item.unitPrice,
              },
              service,
              overrides,
            )
          : false;
        const agreed = Boolean(
          overrides?.some(
            (row) =>
              row.serviceId === (item.service?.id ?? item.serviceId) &&
              row.unitPrice,
          ),
        );
        const lineTotal = computeItemLineTotal(
          {
            serviceId: item.service?.id ?? item.serviceId,
            unitPrice: item.unitPrice,
            area: item.area,
            quantity: item.quantity,
          },
          service,
          overrides,
        );
        const suffix = unitPriceSuffix(
          item.service?.unitType ?? item.unitType,
          t,
        );

        return (
          <View key={item.id} className="gap-1.5">
            <View className="flex-row items-start gap-2">
              <View className="min-w-0 flex-1 gap-0.5">
                <Text variant="bodyStrong" numberOfLines={2}>
                  {formatShortId(item.shortId)} ·{' '}
                  {item.service?.name ?? item.serviceName ?? '—'}
                </Text>
                <Text variant="caption" tone="muted">
                  {itemMeasure(item, t)}
                </Text>
                {pending ? (
                  <Text variant="caption" tone="muted">
                    {t('orderDetail.pricing.pendingMeasure')}
                  </Text>
                ) : null}
                {effective != null && (!pending || custom) ? (
                  <View className="flex-row flex-wrap items-center gap-1.5">
                    <Text variant="bodyStrong">
                      {formatMoney(effective)}
                      {suffix}
                    </Text>
                    {custom && catalog != null ? (
                      <Badge
                        label={
                          agreed
                            ? t('orderDetail.pricing.agreedPrice')
                            : t('orderDetail.pricing.washedPrice')
                        }
                        tone="neutral"
                        icon={agreed ? Handshake : undefined}
                      />
                    ) : null}
                  </View>
                ) : pending && catalog != null && !custom ? (
                  <Text variant="caption" tone="muted">
                    {t('orderDetail.pricing.catalogHint', {
                      price: formatMoney(catalog),
                      unit: suffix,
                    })}
                  </Text>
                ) : null}
                {custom && catalog != null ? (
                  <Text
                    variant="caption"
                    tone="muted"
                    className="line-through"
                  >
                    {t('orderDetail.pricing.catalogPrice', {
                      price: formatMoney(catalog),
                    })}
                    {suffix}
                  </Text>
                ) : null}
              </View>
              <View className="items-end gap-1">
                <Text variant="bodyStrong">
                  {pending || lineTotal == null ? '—' : formatMoney(lineTotal)}
                </Text>
                {(item.defectPhotos?.length ?? 0) > 0 || item.defectNote ? (
                  <DefectGallery
                    photos={item.defectPhotos}
                    note={item.defectNote}
                  />
                ) : null}
                {renderItemActions?.(item)}
              </View>
            </View>
          </View>
        );
      })}

      <View className="gap-1 border-t border-border/50 pt-2">
        {showBreakdown ? (
          <View className="flex-row items-center justify-between gap-2">
            <Text variant="caption" tone="muted">
              {t('orderDetail.fields.subtotal')}
            </Text>
            <Text variant="caption" tone="muted">
              {formatMoney(subtotal)}
            </Text>
          </View>
        ) : null}
        {percent > 0 ? (
          <View className="flex-row items-center justify-between gap-2">
            <View className="min-w-0 flex-1 flex-row items-center gap-1.5">
              <Percent size={14} color={colors.success} />
              <Text variant="caption" tone="success">
                {t('orderDetail.discount.percent', { value: String(percent) })}
              </Text>
            </View>
            <Text variant="caption" tone="success">
              {percentDeduction > 0.009
                ? `−${formatMoney(percentDeduction)}`
                : '—'}
            </Text>
          </View>
        ) : null}
        {amount > 0 ? (
          <View className="flex-row items-center justify-between gap-2">
            <View className="min-w-0 flex-1 flex-row items-center gap-1.5">
              <TicketPercent size={14} color={colors.success} />
              <Text variant="caption" tone="success">
                {t('orderDetail.discount.amount', {
                  amount: formatMoney(amount),
                })}
              </Text>
            </View>
            <Text variant="caption" tone="success">
              −{formatMoney(amountDeduction > 0.009 ? amountDeduction : amount)}
            </Text>
          </View>
        ) : null}
        <View className="flex-row items-center justify-between gap-2">
          <View className="min-w-0 flex-1 flex-row items-center gap-1.5">
            <Wallet size={14} color={colors.mutedForeground} />
            <Text variant="bodyStrong">{t('orderDetail.fields.totalAmount')}</Text>
          </View>
          <Text variant="bodyStrong">
            {Number.isFinite(displayTotal) ? formatMoney(displayTotal) : '—'}
          </Text>
        </View>
        {showAdvance ? (
          <View className="flex-row items-center justify-between gap-2">
            <View className="min-w-0 flex-1 flex-row items-center gap-1.5">
              <Handshake size={14} color={colors.info} />
              <Text variant="caption" tone="primary">
                {t('tasks.driver.advancePaidLabel')}
              </Text>
            </View>
            <Text variant="caption" tone="primary">
              −{formatMoney(advance)}
            </Text>
          </View>
        ) : null}
        {showOtherPaid ? (
          <View className="flex-row items-center justify-between gap-2">
            <Text variant="caption" tone="primary">
              {t('tasks.driver.alreadyPaidLabel')}
            </Text>
            <Text variant="caption" tone="primary">
              −{formatMoney(otherPaid)}
            </Text>
          </View>
        ) : null}
        {waived > 0.009 ? (
          <View className="flex-row items-center justify-between gap-2">
            <Text variant="caption" tone="muted">
              {t('common.fields.waived')}
            </Text>
            <Text variant="caption" tone="muted">
              −{formatMoney(waived)}
            </Text>
          </View>
        ) : null}
        {showDue && remaining != null ? (
          <View className="flex-row items-center justify-between gap-2">
            <Text variant="bodyStrong" className="text-amber-800 dark:text-amber-300">
              {t('tasks.driver.amountDue')}
            </Text>
            <Text variant="bodyStrong" className="text-amber-800 dark:text-amber-300">
              {formatMoney(remaining)}
            </Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}
