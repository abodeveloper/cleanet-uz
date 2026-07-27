import type { OrderItem, OrderPayment } from '@/modules/orders';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { formatMoney, formatMeasureValue, formatSqMeterLabel } from '@/lib/utils';
import { mediaUrl } from '@/lib/media-url';
import { computeOrderDiscountBreakdown, resolveOrderDiscountInputs } from '@/lib/order-discount';
import { computeItemLineTotal } from '@/lib/order-pricing';
import { useTranslation, useFormatDate } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { ItemLineTotalDisplay, ItemPriceDisplay } from './ItemPriceDisplay';
import { CheckCircle2, Receipt, Undo2 } from 'lucide-react';

interface OrderPricingCardProps {
  items: OrderItem[];
  subtotalAmount: string;
  totalAmount: string;
  paidAmount: string;
  waivedAmount?: string;
  discountType?: string;
  discountPercent?: string;
  discountValue?: string;
  servicePriceOverrides?: { serviceId: string; unitPrice: string; serviceName?: string | null }[] | null;
  services?: { id: string; name: string; pricePerUnit: string }[];
  payments?: OrderPayment[];
  /** Berilsa — kutilayotgan har bir to'lov qatorida "Tasdiqlash" tugmasi chiqadi (admin/operator). */
  onConfirmPayment?: (payment: OrderPayment) => void;
  isConfirming?: boolean;
  /** Berilsa — tasdiqlangan to'lov qatorida "Qaytarish" tugmasi chiqadi (admin/kassir). */
  onRefundPayment?: (payment: OrderPayment) => void;
}

function formatMeasure(
  item: OrderItem,
  t: (key: string, params?: Record<string, string | number>) => string,
) {
  if (item.service?.unitType === 'piece') {
    return t('createOrder.item.quantityValue', { count: item.quantity ?? 1 });
  }
  if (item.service?.unitType === 'kg') {
    const kg = formatMeasureValue(item.area);
    return kg ? `${kg} kg` : '—';
  }
  return (
    formatSqMeterLabel({
      width: item.width,
      length: item.length,
      area: item.area,
    }) || '—'
  );
}

export function OrderPricingCard({
  items,
  subtotalAmount,
  totalAmount,
  paidAmount,
  waivedAmount,
  discountType,
  discountPercent,
  discountValue,
  servicePriceOverrides,
  services,
  payments,
  onConfirmPayment,
  isConfirming,
  onRefundPayment,
}: OrderPricingCardProps) {
  const showPaymentActions = !!onConfirmPayment || !!onRefundPayment;
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const { paymentMethods } = useLabels();
  const methodLabel = (m: string) =>
    paymentMethods.find((x) => x.value === m)?.label ?? m;
  // Eng eski to'lov birinchi bo'lib ko'rinsin (yig'ilish tartibida)
  const paymentHistory = [...(payments ?? [])].sort(
    (a, b) => +new Date(a.createdAt) - +new Date(b.createdAt),
  );

  const subtotal = Number(subtotalAmount);
  const total = Number(totalAmount);
  const waived = Number(waivedAmount ?? 0);
  const remaining = Math.max(0, total - Number(paidAmount) - waived);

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

  const overrides =
    servicePriceOverrides?.filter((o) => o.serviceId) ?? [];
  const hasServiceOverrides = overrides.length > 0;

  // Build service name map: override.serviceName → items → formData services
  const serviceNameMap = new Map<string, string>();
  for (const item of items) {
    if (item.serviceId && item.service?.name) {
      serviceNameMap.set(item.serviceId, item.service.name);
    }
  }
  if (services) {
    for (const s of services) {
      if (!serviceNameMap.has(s.id)) serviceNameMap.set(s.id, s.name);
    }
  }
  for (const o of overrides) {
    if (o.serviceName && !serviceNameMap.has(o.serviceId)) {
      serviceNameMap.set(o.serviceId, o.serviceName);
    }
  }

  const computedLines = items.map((item) => {
    const service = item.service
      ? {
          pricePerUnit: item.service.pricePerUnit ?? '0',
          unitType: item.service.unitType ?? 'piece',
        }
      : undefined;
    const pending =
      service?.unitType === 'sq_meter' || service?.unitType === 'kg'
        ? !item.area
        : service?.unitType === 'piece'
          ? !item.unitPrice && !overrides.find((o) => o.serviceId === item.serviceId)
          : true;
    return {
      item,
      service,
      pending,
      lineTotal: computeItemLineTotal(
        {
          serviceId: item.serviceId,
          unitPrice: item.unitPrice,
          area: item.area,
          quantity: item.quantity,
        },
        service,
        servicePriceOverrides,
      ),
    };
  });

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <Receipt className="size-4 text-primary" />
          {t('orderDetail.pricing.title')}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full min-w-[520px] text-sm">
            <thead>
              <tr className="border-b bg-muted/40 text-left text-xs text-muted-foreground">
                <th className="px-3 py-2 font-medium">{t('common.fields.id')}</th>
                <th className="px-3 py-2 font-medium">{t('common.fields.service')}</th>
                <th className="px-3 py-2 font-medium">{t('createOrder.fields.measure')}</th>
                <th className="px-3 py-2 font-medium">{t('orderDetail.fields.unitPrice')}</th>
                <th className="px-3 py-2 text-right font-medium">
                  {t('orderDetail.fields.lineTotal')}
                </th>
              </tr>
            </thead>
            <tbody>
              {computedLines.map(({ item, service, pending, lineTotal }) => (
                <tr key={item.id} className="border-b last:border-0">
                  <td className="px-3 py-2.5 font-mono text-xs font-semibold text-primary">
                    {item.shortId}
                  </td>
                  <td className="px-3 py-2.5">{item.service?.name ?? '—'}</td>
                  <td className="px-3 py-2.5 text-muted-foreground">
                    {formatMeasure(item, t)}
                  </td>
                  <td className="px-3 py-2.5">
                    <ItemPriceDisplay
                      item={{
                        serviceId: item.serviceId,
                        unitPrice: item.unitPrice,
                        area: item.area,
                        quantity: item.quantity,
                      }}
                      service={service}
                      overrides={servicePriceOverrides}
                      pending={pending}
                    />
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    <ItemLineTotalDisplay amount={lineTotal} pending={pending} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="rounded-lg bg-muted/30 px-4 py-3 text-sm">
          <div className="flex items-center justify-between gap-4 py-1">
            <span className="text-muted-foreground">{t('orderDetail.fields.subtotal')}</span>
            <span className="font-medium tabular-nums">{formatMoney(subtotal)}</span>
          </div>

          {hasServiceOverrides && (
            <div className="mt-2 space-y-1 border-t border-border/60 pt-2">
              <p className="text-xs font-medium text-muted-foreground">
                {t('orderDetail.discount.serviceOverrides')}
              </p>
              <ul className="space-y-1 text-xs text-muted-foreground">
                {overrides.map((override) => {
                  const serviceName = serviceNameMap.get(override.serviceId);
                  const defaultPrice = services?.find((s) => s.id === override.serviceId)?.pricePerUnit;
                  return (
                    <li key={override.serviceId} className="flex justify-between gap-2">
                      <span>{serviceName ?? override.serviceId}</span>
                      <span className="shrink-0 tabular-nums">
                        {formatMoney(override.unitPrice)}
                        {defaultPrice && (
                          <span className="ml-1 line-through opacity-70">
                            {formatMoney(defaultPrice)}
                          </span>
                        )}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {percent > 0 && (
            <div className="flex items-center justify-between gap-4 border-t border-border/60 py-2 pt-3">
              <span className="text-emerald-700 dark:text-emerald-400">
                {t('orderDetail.discount.percent', { value: String(percent) })}
              </span>
              <span className="font-medium tabular-nums text-emerald-700 dark:text-emerald-400">
                {percentDeduction > 0.009 ? `−${formatMoney(percentDeduction)}` : '—'}
              </span>
            </div>
          )}

          {amount > 0 && (
            <div className="flex items-center justify-between gap-4 border-t border-border/60 py-2 pt-3">
              <span className="text-emerald-700 dark:text-emerald-400">
                {t('orderDetail.discount.amount', {
                  amount: formatMoney(amount),
                })}
              </span>
              <span className="font-medium tabular-nums text-emerald-700 dark:text-emerald-400">
                {amountDeduction > 0.009 ? `−${formatMoney(amountDeduction)}` : `−${formatMoney(amount)}`}
              </span>
            </div>
          )}

          <Separator className="my-2" />

          <div className="flex items-center justify-between gap-4 py-1 text-base font-bold">
            <span>{t('common.fields.totalAmount')}</span>
            <span className="tabular-nums">{formatMoney(total)}</span>
          </div>
          <div className="flex items-center justify-between gap-4 py-1">
            <span className="text-muted-foreground">{t('common.fields.paid')}</span>
            <span className="tabular-nums">{formatMoney(paidAmount)}</span>
          </div>
          {waived > 0.009 && (
            <div className="flex items-center justify-between gap-4 py-1">
              <span className="text-muted-foreground">{t('common.fields.waived')}</span>
              <span className="tabular-nums text-sky-600 dark:text-sky-400">
                {formatMoney(waived)}
              </span>
            </div>
          )}
          <div className="flex items-center justify-between gap-4 py-1">
            <span className="text-muted-foreground">{t('common.fields.remaining')}</span>
            <span
              className={`tabular-nums font-semibold ${remaining > 0 ? 'text-amber-600' : ''}`}
            >
              {formatMoney(remaining)}
            </span>
          </div>
        </div>

        {paymentHistory.length > 0 && (
          <div className="space-y-2">
            <p className="text-xs font-medium text-muted-foreground">
              {t('orderDetail.pricing.paymentsTitle')}
            </p>
            <div className="overflow-x-auto rounded-lg border">
              <table className="w-full min-w-[640px] text-sm">
                <thead>
                  <tr className="border-b bg-muted/40 text-left text-xs text-muted-foreground">
                    <th className="px-3 py-2 font-medium">
                      {t('orderDetail.pricing.colMethod')}
                    </th>
                    <th className="px-3 py-2 text-right font-medium">
                      {t('orderDetail.pricing.colAmount')}
                    </th>
                    <th className="px-3 py-2 font-medium">
                      {t('orderDetail.pricing.colStatus')}
                    </th>
                    <th className="px-3 py-2 font-medium">
                      {t('orderDetail.pricing.colReceipt')}
                    </th>
                    <th className="px-3 py-2 font-medium">
                      {t('orderDetail.pricing.colStaff')}
                    </th>
                    <th className="px-3 py-2 font-medium">
                      {t('orderDetail.pricing.colDate')}
                    </th>
                    {showPaymentActions && <th className="px-3 py-2" />}
                  </tr>
                </thead>
                <tbody>
                  {paymentHistory.map((p) => {
                    const completed = p.status === 'completed';
                    const refunded = p.status === 'refunded';
                    return (
                      <tr key={p.id} className="border-b last:border-0">
                        <td className="px-3 py-2.5">
                          <div className="flex items-center gap-2">
                            <Badge variant="muted" className="shrink-0">
                              {methodLabel(p.paymentMethod)}
                            </Badge>
                            {p.type === 'advance' && (
                              <span className="text-xs text-muted-foreground">
                                {t('orderDetail.pricing.advanceLabel')}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-right font-semibold tabular-nums">
                          {formatMoney(p.amount)}
                        </td>
                        <td className="px-3 py-2.5">
                          <Badge
                            variant={
                              refunded
                                ? 'muted'
                                : completed
                                  ? 'success'
                                  : 'warning'
                            }
                          >
                            {refunded
                              ? t('orderDetail.pricing.paymentStatus.refunded')
                              : completed
                                ? t('orderDetail.pricing.paymentStatus.completed')
                                : t('orderDetail.pricing.paymentStatus.pending')}
                          </Badge>
                        </td>
                        <td className="px-3 py-2.5">
                          {p.receiptUrl ? (
                            <a
                              href={mediaUrl(p.receiptUrl) ?? undefined}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                            >
                              <Receipt className="size-3.5" />
                              {t('orderDetail.pricing.receipt')}
                            </a>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-xs text-muted-foreground">
                          {p.collectedBy || p.confirmedBy ? (
                            <div className="space-y-0.5">
                              {p.collectedBy && (
                                <div>
                                  {t('orderDetail.pricing.collectedBy', {
                                    name: p.collectedBy.fullName,
                                  })}
                                </div>
                              )}
                              {p.confirmedBy && (
                                <div>
                                  {t('orderDetail.pricing.confirmedBy', {
                                    name: p.confirmedBy.fullName,
                                  })}
                                </div>
                              )}
                            </div>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-xs text-muted-foreground">
                          {formatDateTime(p.createdAt)}
                        </td>
                        {showPaymentActions && (
                          <td className="px-3 py-2.5 text-right">
                            {!completed && !refunded && onConfirmPayment && (
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-7 whitespace-nowrap"
                                onClick={() => onConfirmPayment(p)}
                                disabled={isConfirming}
                              >
                                <CheckCircle2 className="size-3.5" />
                                {t('cashHandover.confirm')}
                              </Button>
                            )}
                            {completed && onRefundPayment && (
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-7 whitespace-nowrap text-muted-foreground hover:text-destructive"
                                onClick={() => onRefundPayment(p)}
                              >
                                <Undo2 className="size-3.5" />
                                {t('orderDetail.pricing.refund')}
                              </Button>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
