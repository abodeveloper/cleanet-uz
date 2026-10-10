import { catalogUnitPrice } from '@/modules/services';
import { describePriceRules } from '@/modules/orders/utils/price-rules';
import type { LucideIcon } from 'lucide-react-native';
import {
  Handshake,
  Package,
  Percent,
  Receipt,
  TicketPercent,
  Wallet,
} from 'lucide-react-native';
import { View } from 'react-native';
import type { OrderDetail } from '@/modules/orders';
import { isTerminalItemStatus } from '@/modules/orders/utils/terminal-item';
import { Card, CardHeader, Divider, Text } from '~/components/ui';
import { useLabels, useTranslation } from '~/i18n';
import {
  computeOrderDiscountBreakdown,
  resolveOrderDiscountInputs,
} from '~/lib/order-discount';
import { formatMoney, formatNumber, formatSqMeterLabel } from '~/lib/format';
import { formatShortId } from '~/lib/short-id';
import { cn } from '~/lib/utils';
import { TerminalItemBadge, TerminalItemNote } from './TerminalItemNote';
import {
  computeItemLineTotal,
  isOrderPricingIncomplete,
  isPricePending,
  resolveEffectiveUnitPrice,
} from '~/lib/order-pricing';
import { useThemeColors } from '~/theme/ThemeProvider';

/**
 * Narx tafsiloti — «jami shuncha» raqamining ortida nima turgani.
 *
 * Web `OrderPricingCard` bilan bir xil hisob: pul mantiqi ulashilgan
 * kutubxonadan olinadi (`lib/order-pricing`, `lib/order-discount`), bu yerda
 * faqat ko'rinish. Jadval o'rniga qatorlar — telefonda ustun sig'maydi.
 */
export function OrderPricingCard({ order }: { order: OrderDetail }) {
  const { t } = useTranslation();
  const labels = useLabels();
  const colors = useThemeColors();

  const overrides = order.servicePriceOverrides ?? null;
  const items = order.items ?? [];

  // Katalog narxi buyurtma rejimi bo'yicha (joyida yuvishning o'z narxi bor).
  const catalogPrice = (item: (typeof items)[number]) =>
    item.service?.pricePerUnit
      ? catalogUnitPrice(
          { ...item.service, pricePerUnit: item.service.pricePerUnit },
          order.fulfillmentMode,
        )
      : undefined;

  const lines = items.map((item) => {
    // Xizmat narxi kelmasa hisob qilinmaydi (o'lchov hali kiritilmagan buyum).
    const pricePerUnit = catalogPrice(item);
    const service =
      item.service?.unitType && pricePerUnit
        ? {
            id: item.serviceId ?? '',
            unitType: item.service.unitType,
            pricePerUnit,
          }
        : undefined;

    return {
      item,
      unitPrice: resolveEffectiveUnitPrice(item, service, overrides),
      lineTotal: computeItemLineTotal(item, service, overrides),
      pending: isPricePending(item, service),
      // Chiqib ketgan buyum (yo'qolgan / bekor qilingan) — mijoz u
      // uchun to'lamaydi, shuning uchun qatorda belgilanadi va
      // jamiga QO'SHILMAYDI.
      removed: isTerminalItemStatus(item.itemStatus),
    };
  });

  const subtotal = lines.reduce(
    (sum, line) => (line.removed ? sum : sum + (line.lineTotal ?? 0)),
    0,
  );
  const pricingIncomplete = isOrderPricingIncomplete(
    lines
      .filter((line) => !line.removed)
      .map(({ item }) => ({
        area: item.area,
        quantity: item.quantity,
        unitType: item.service?.unitType,
        servicePricePerUnit: catalogPrice(item),
      })),
  );
  const { percent, amount } = resolveOrderDiscountInputs(order);
  const { percentDeduction, amountDeduction } = computeOrderDiscountBreakdown(
    subtotal,
    percent,
    amount,
  );
  const hasDiscount = !pricingIncomplete && (percent > 0 || amount > 0);
  // Ro'yxat QOIDALARDAN — shartli narx chegaraga yetmaguncha amaldagi
  // ro'yxatda yo'q, lekin kelishuv bor (web karta bilan bir xil).
  const serviceOverrides = describePriceRules(
    order.servicePriceRules ?? overrides,
    items,
  );

  if (items.length === 0) return null;

  return (
    <Card>
      <CardHeader title={t('orderDetail.pricing.title')} icon={Receipt} />

      <View className="gap-2.5">
        {lines.map(({ item, unitPrice, lineTotal, pending, removed }) => (
          <View key={item.id} className="gap-0.5">
            <View className="flex-row items-center justify-between gap-2">
              <View className="min-w-0 flex-1 flex-row items-center gap-1.5">
                <Package size={14} color={colors.mutedForeground} />
                <Text
                  variant="bodyStrong"
                  className={cn('flex-1', removed && 'line-through opacity-60')}
                  numberOfLines={1}
                >
                  {formatShortId(item.shortId)} ·{' '}
                  {item.service?.name ?? item.serviceName ?? '—'}
                </Text>
              </View>
              <Text
                variant="bodyStrong"
                className={cn(removed && 'line-through opacity-60')}
              >
                {lineTotal == null
                  ? t('orderDetail.pricing.pendingMeasure')
                  : formatMoney(lineTotal)}
              </Text>
            </View>
            <Text variant="caption" tone="muted" className="pl-5">
              {measureLabel(item, t)}
              {unitPrice != null ? ` · ${formatMoney(unitPrice)}` : ''}
            </Text>
            {removed ? (
              <View className="gap-1 pl-5 pt-0.5">
                <TerminalItemBadge item={item} />
                <TerminalItemNote item={item} />
                <Text variant="caption" tone="muted">
                  {t('orderDetail.itemRemoval.state.notCounted')}
                </Text>
              </View>
            ) : null}
          </View>
        ))}
      </View>

      <Divider />

      <View className="gap-1.5">
        {!pricingIncomplete ? (
          <Row
            icon={Receipt}
            label={t('orderDetail.fields.subtotal')}
            value={formatMoney(subtotal)}
          />
        ) : null}

        {/* Xizmat bo'yicha kelishilgan narx — nega katalogdan farq qilgani. */}
        {serviceOverrides.length > 0 ? (
          <View className="gap-1 pt-1">
            <View className="flex-row items-center gap-1.5">
              <Handshake size={14} color={colors.mutedForeground} />
              <Text variant="caption" tone="muted">
                {t('orderDetail.discount.serviceOverrides')}
              </Text>
            </View>
            {serviceOverrides.map(({ rule, threshold, volume, unitType, active }) => {
              const unit = unitType
                ? (labels.serviceUnits[unitType] ?? unitType)
                : '';
              return (
                <View key={`${rule.serviceId}:${threshold}`} className="gap-0.5">
                  <Row
                    muted
                    label={
                      threshold > 0
                        ? `${rule.serviceName ?? rule.serviceId} · ${t(
                            'orderDetail.discount.ruleFrom',
                            { min: formatNumber(threshold), unit },
                          )}`
                        : (rule.serviceName ?? rule.serviceId)
                    }
                    value={formatMoney(rule.unitPrice)}
                  />
                  {threshold > 0 ? (
                    <Text
                      variant="caption"
                      tone={active ? 'success' : 'muted'}
                    >
                      {active
                        ? t('orderDetail.discount.ruleActive')
                        : volume > 0
                          ? t('orderDetail.discount.ruleProgress', {
                              volume: formatNumber(volume),
                              min: formatNumber(threshold),
                              unit,
                            })
                          : t('orderDetail.discount.ruleWaiting')}
                    </Text>
                  ) : null}
                </View>
              );
            })}
          </View>
        ) : null}

        {hasDiscount && percent > 0 ? (
          <Row
            icon={Percent}
            tone="success"
            label={t('orderDetail.discount.percent', { value: String(percent) })}
            value={
              percentDeduction > 0.009 ? `−${formatMoney(percentDeduction)}` : '—'
            }
          />
        ) : null}

        {hasDiscount && amount > 0 ? (
          <Row
            icon={TicketPercent}
            tone="success"
            label={t('orderDetail.discount.amount', {
              amount: formatMoney(amount),
            })}
            value={`−${formatMoney(
              amountDeduction > 0.009 ? amountDeduction : amount,
            )}`}
          />
        ) : null}

        {hasDiscount || serviceOverrides.length > 0 ? <Divider /> : null}

        <Row
          icon={Wallet}
          strong
          muted={pricingIncomplete}
          label={t('common.fields.totalAmount')}
          value={
            pricingIncomplete
              ? t('orderDetail.pricing.totalPending')
              : formatMoney(order.totalAmount)
          }
        />
      </View>
    </Card>
  );
}

function Row({
  icon: Icon,
  label,
  value,
  strong,
  muted,
  tone,
}: {
  icon?: LucideIcon;
  label: string;
  value: string;
  strong?: boolean;
  muted?: boolean;
  tone?: 'success';
}) {
  const colors = useThemeColors();
  const iconColor =
    tone === 'success' ? colors.success : colors.mutedForeground;

  return (
    <View className="flex-row items-center justify-between gap-3">
      <View className="min-w-0 flex-1 flex-row items-center gap-1.5">
        {Icon ? <Icon size={14} color={iconColor} /> : null}
        <Text
          variant={strong ? 'bodyStrong' : muted ? 'caption' : 'body'}
          tone={tone ?? (muted ? 'muted' : 'default')}
          className="flex-1"
          numberOfLines={1}
        >
          {label}
        </Text>
      </View>
      <Text
        variant={strong ? 'subheading' : muted ? 'caption' : 'body'}
        tone={tone ?? 'default'}
      >
        {value}
      </Text>
    </View>
  );
}

/** O'lchov: m² / kg / dona — xizmat birligiga qarab. */
function measureLabel(
  item: OrderDetail['items'][number],
  t: (key: string, params?: Record<string, string | number>) => string,
): string {
  if (item.service?.unitType === 'piece') {
    return t('createOrder.item.quantityValue', { count: item.quantity ?? 1 });
  }
  if (item.service?.unitType === 'kg') {
    return item.area ? `${item.area} kg` : '—';
  }
  return (
    formatSqMeterLabel({
      width: item.width,
      length: item.length,
      area: item.area,
    }) || '—'
  );
}
