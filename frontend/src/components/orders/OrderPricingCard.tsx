import { discountBaseOf, type AddonPricing } from '@/modules/services/utils/addon-pricing';
import {
  resolveOrderPaymentDisplay,
  formatShortId,
  isTerminalItemStatus,
  type OrderItem,
  type OrderPayment,
} from '@/modules/orders';
import { catalogUnitPrice, type OrderServiceAddon } from '@/modules/services';
import {
  describePriceRules,
  type PriceRuleView,
} from '@/modules/orders/utils/price-rules';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeadLabel,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { cn, formatMoney, formatMeasureValue, formatSqMeterLabel } from '@/lib/utils';
import { formatNumber } from '@/lib/number-format';
import { mediaUrl } from '@/lib/media-url';
import { computeOrderDiscountBreakdown, resolveOrderDiscountInputs } from '@/lib/order-discount';
import { computeItemLineTotal, isOrderPricingIncomplete, itemAddonShift, itemPaidWorks } from '@/lib/order-pricing';
import { useTranslation, useFormatDate } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { ItemPriceDisplay } from './ItemPriceDisplay';
import { OrderPromoLine } from './OrderPromoLine';
import { orderPromoKey, orderPromoTarget, type OrderPromoTarget, type OrderPromotionView } from '@/modules/promotions';
import {
  TerminalItemBadge,
  TerminalItemLineTotal,
  TerminalItemNote,
} from './TerminalItemNote';
import {
  MeasureGlyph,
  PricingSummaryLine,
  PricingSummaryList,
} from './PricingSummary';
import {
  AlertCircle,
  Banknote,
  Calendar,
  CheckCircle2,
  Clock,
  Coins,
  FileImage,
  Gift,
  Handshake,
  Hash,
  Layers,
  Package,
  Pencil,
  Percent,
  Receipt,
  Ruler,
  Smartphone,
  Tag,
  TicketPercent,
  Undo2,
  User,
  Wallet,
} from 'lucide-react';
interface OrderPricingCardProps {
  items: OrderItem[];
  subtotalAmount: string;
  totalAmount: string;
  paidAmount: string;
  waivedAmount?: string;
  /** Mijoz bonusidan to'langan qism (jamidan allaqachon ayrilgan). */
  bonusAmount?: string;
  discountType?: string;
  discountPercent?: string;
  discountValue?: string;
  servicePriceOverrides?: { serviceId: string; unitPrice: string; serviceName?: string | null }[] | null;
  /** Qo'shimcha xizmatlar — katalog narxiga qo'shiladi (aks holda «narx o'zgargan» bo'lib ko'rinardi). */
  serviceAddons?: OrderServiceAddon[] | null;
  /** Buyurtmaning qo'shimcha ishlar hisobi — foizli chegirma bazasi. */
  addonPricing?: AddonPricing | null;
  addonsAmount?: string | null;
  /** Operator kelishgan qoidalar (shartli bo'lishi mumkin) — ro'yxat shundan. */
  servicePriceRules?: PriceRuleView[] | null;
  services?: { id: string; name: string; pricePerUnit: string }[];
  /** Katalog narxi shu bo'yicha tanlanadi (joyida yuvishning o'z narxi bor). */
  fulfillmentMode?: 'workshop' | 'on_site' | null;
  /** Standart / tezkor — tezkor narx katalogdan (`catalogUnitPrice`). */
  orderType?: string | null;
  payments?: OrderPayment[];
  /** Berilsa — kutilayotgan har bir to'lov qatorida "Tasdiqlash" tugmasi chiqadi (admin/operator). */
  onConfirmPayment?: (payment: OrderPayment) => void;
  isConfirming?: boolean;
  /** Berilsa — tasdiqlangan to'lov qatorida "Qaytarish" tugmasi chiqadi (admin/kassir). */
  onRefundPayment?: (payment: OrderPayment) => void;
  /** Berilsa — chegirma shu kartadan tahrirlanadi, buyurtma formasidan emas. */
  onEditDiscount?: () => void;
  /** Bog'langan aksiya (`findOne` → `promotion`). */
  promotion?: OrderPromotionView | null;
  /** Qo'llanmagan qolgan nomzodlar (sababi bilan). */
  otherPromotions?: OrderPromotionView[];
  /** Berilsa — aksiya qatorida «Olib tashlash». */
  onRemovePromo?: (target: OrderPromoTarget) => void;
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

function PaymentMethodGlyph({ method }: { method: string }) {
  const Icon =
    method === 'cash' ? Banknote : method === 'click' ? Smartphone : Wallet;
  return <Icon className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />;
}

export function OrderPricingCard({
  items,
  subtotalAmount,
  totalAmount,
  paidAmount,
  waivedAmount,
  bonusAmount,
  discountType,
  discountPercent,
  discountValue,
  servicePriceOverrides,
  serviceAddons,
  addonPricing,
  addonsAmount,
  servicePriceRules,
  services,
  fulfillmentMode,
  orderType,
  payments,
  onConfirmPayment,
  isConfirming,
  onRefundPayment,
  onEditDiscount,
  promotion,
  otherPromotions,
  onRemovePromo,
}: OrderPricingCardProps) {
  const showPaymentActions = !!onConfirmPayment || !!onRefundPayment;
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const { paymentMethods, serviceUnits } = useLabels();
  const methodLabel = (m: string) =>
    paymentMethods.find((x) => x.value === m)?.label ?? m;
  // Eng eski to'lov birinchi bo'lib ko'rinsin (yig'ilish tartibida)
  const paymentHistory = [...(payments ?? [])].sort(
    (a, b) => +new Date(a.createdAt) - +new Date(b.createdAt),
  );

  const subtotal = Number(subtotalAmount);
  const payment = resolveOrderPaymentDisplay({
    totalAmount,
    paidAmount,
    waivedAmount,
  });
  const { total, waived, remaining } = payment;

  const { percent, amount } = resolveOrderDiscountInputs({
    discountType,
    discountPercent,
    discountValue,
  });
  const percentBase = discountBaseOf(subtotal, addonsAmount, addonPricing);
  const { percentDeduction, amountDeduction } = computeOrderDiscountBreakdown(
    subtotal,
    percent,
    amount,
    percentBase,
  );

  // Aksiya qo'lda chegirmadan katta — qo'lda chegirma QO'LLANMAGAN
  // (qo'shilmaydi, kattasi: `computeOrderTotals`).
  const promoWins = (promotion?.appliedAmount ?? 0) > 0.009;

  const overrides =
    servicePriceOverrides?.filter((o) => o.serviceId) ?? [];
  // Ro'yxat QOIDALARDAN: shartli narx chegaraga yetmaguncha amaldagi
  // ro'yxatda yo'q, lekin kelishuv bor — u ham ko'rinsin.
  const ruleStates = describePriceRules(
    servicePriceRules ?? servicePriceOverrides,
    items,
  );
  const hasServiceOverrides = ruleStates.length > 0;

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
          pricePerUnit: catalogUnitPrice(
            { ...item.service, pricePerUnit: item.service.pricePerUnit ?? '0' },
            {
              fulfillmentMode,
              orderType: orderType === 'express' ? 'express' : 'standard',
              serviceAddons,
            },
          ),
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
      /*
        Chiqib ketgan buyum (yo'qolgan / bekor qilingan) shu jadvalda ham
        BELGILANADI. Ilgari uning summasi oddiy qatordek turar va karta
        yolg'on gapirardi: qatorlar yig'indisi 1 335 000 bo'lib,
        pastdagi «Xizmatlar jami» 705 000 ni ko'rsatardi — odam qaysi
        raqamga ishonishini bilmasdi. Narx kartasi aynan pul haqida,
        ya'ni «bu buyum hisobga kirmaydi» degan javob birinchi navbatda
        SHU yerda kerak.
      */
      removed: isTerminalItemStatus(item.itemStatus),
      lineTotal: computeItemLineTotal(
        {
          serviceId: item.serviceId,
          unitPrice: item.unitPrice,
          area: item.area,
          quantity: item.quantity,
          addonShift: itemAddonShift(item, serviceAddons),
          works: itemPaidWorks(item, serviceAddons),
        },
        service,
        servicePriceOverrides,
      ),
    };
  });

  // O'lchovi yo'q tirik buyum — yakuniy summa hali aniq emas (qisman jami
  // «tayyor» bo'lib ko'rinmasin).
  const pricingIncomplete = isOrderPricingIncomplete(
    computedLines
      .filter((row) => !row.removed)
      .map(({ item, service }) => ({
        area: item.area,
        quantity: item.quantity,
        service,
      })),
  );

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <CardTitle className="flex items-center gap-2 text-base">
          <Receipt className="size-4 text-primary" />
          {t('orderDetail.pricing.title')}
        </CardTitle>
        {onEditDiscount ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 gap-1.5 px-2.5 text-xs"
            onClick={onEditDiscount}
          >
            <Pencil className="size-3.5" />
            {t('orderDetail.correction.discountTitle')}
          </Button>
        ) : null}
      </CardHeader>
      <CardContent className="space-y-4">
        <Table phone="cards" phoneHideEmpty inset className="min-w-[520px]">
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>
                  <TableHeadLabel icon={Hash}>
                    {t('common.fields.id')}
                  </TableHeadLabel>
                </TableHead>
                <TableHead>
                  <TableHeadLabel icon={Layers}>
                    {t('common.fields.service')}
                  </TableHeadLabel>
                </TableHead>
                <TableHead>
                  <TableHeadLabel icon={Ruler}>
                    {t('createOrder.fields.measure')}
                  </TableHeadLabel>
                </TableHead>
                <TableHead>
                  <TableHeadLabel icon={Tag}>
                    {t('orderDetail.fields.unitPrice')}
                  </TableHeadLabel>
                </TableHead>
                <TableHead className="text-right">
                  <TableHeadLabel icon={Coins} align="end">
                    {t('orderDetail.fields.lineTotal')}
                  </TableHeadLabel>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {computedLines.length === 0 ? (
                <TableRow className="hover:bg-transparent">
                  <TableCell colSpan={5} className="h-28 text-center">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <Package className="size-5 text-muted-foreground/50" aria-hidden />
                      <p className="text-sm font-medium text-muted-foreground">
                        {t('orderDetail.emptyItems')}
                      </p>
                    </div>
                  </TableCell>
                </TableRow>
              ) : (
              computedLines.map(({ item, service, pending, lineTotal, removed }) => (
                <TableRow
                  key={item.id}
                  className={cn(
                    removed && 'bg-destructive/5 text-muted-foreground',
                  )}
                >
                  <TableCell className="whitespace-nowrap font-mono text-xs font-semibold text-primary">
                    {formatShortId(item.shortId)}
                  </TableCell>
                  <TableCell>
                    <div className="space-y-1">
                      <span className="inline-flex items-center gap-2">
                        <Package className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
                        <span className={cn(removed && 'line-through')}>
                          {item.service?.name ?? '—'}
                        </span>
                      </span>
                      {/* Belgi pastida — yonma-yon turishi qatorni
                          siqib, o'qishni chalkashtirardi. */}
                      <TerminalItemBadge item={item} />
                      <TerminalItemNote item={item} className="max-w-[22rem]" />
                    </div>
                  </TableCell>
                  <TableCell>
                    <span className="inline-flex items-center gap-2 text-muted-foreground">
                      <MeasureGlyph unitType={item.service?.unitType} />
                      {formatMeasure(item, t)}
                    </span>
                  </TableCell>
                  <TableCell>
                    <ItemPriceDisplay
                      item={{
                        serviceId: item.serviceId,
                        unitPrice: item.unitPrice,
                        area: item.area,
                        quantity: item.quantity,
                        addonShift: itemAddonShift(item, serviceAddons),
                      }}
                    works={itemPaidWorks(item, serviceAddons)}
                      service={service}
                      overrides={servicePriceOverrides}
                      pending={pending}
                    />
                  </TableCell>
                  <TableCell className="text-right">
                    <TerminalItemLineTotal
                      amount={lineTotal}
                      pending={pending}
                      unitType={service?.unitType}
                      removed={removed}
                    />
                  </TableCell>
                </TableRow>
              ))
              )}
            </TableBody>
          </Table>

        <PricingSummaryList>
          {!pricingIncomplete ? (
            <PricingSummaryLine
              icon={Receipt}
              label={t('orderDetail.fields.subtotal')}
              value={formatMoney(subtotal)}
            />
          ) : null}

          {hasServiceOverrides && (
            <div className="space-y-1.5 py-2.5">
              <p className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <Handshake className="size-3.5" aria-hidden />
                {t('orderDetail.discount.serviceOverrides')}
              </p>
              <ul className="space-y-1.5 text-xs text-muted-foreground">
                {ruleStates.map(({ rule, threshold, volume, unitType, active }) => {
                  const serviceName = serviceNameMap.get(rule.serviceId);
                  const defaultPrice = services?.find((s) => s.id === rule.serviceId)?.pricePerUnit;
                  const unit = unitType ? (serviceUnits[unitType] ?? unitType) : '';
                  return (
                    <li
                      key={`${rule.serviceId}:${threshold}`}
                      className={cn('space-y-0.5 pl-5', !active && 'opacity-70')}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex min-w-0 items-center gap-1.5">
                          <Package className="size-3 shrink-0" aria-hidden />
                          <span className="truncate">
                            {serviceName ?? rule.serviceName ?? rule.serviceId}
                            {threshold > 0
                              ? `, ${t('orderDetail.discount.ruleFrom', {
                                  min: formatNumber(threshold),
                                  unit,
                                })}`
                              : null}
                          </span>
                        </span>
                        <span className="shrink-0 tabular-nums">
                          {formatMoney(rule.unitPrice)}
                          {defaultPrice && (
                            <span className="ml-1 line-through opacity-70">
                              {formatMoney(defaultPrice)}
                            </span>
                          )}
                        </span>
                      </div>
                      {threshold > 0 ? (
                        <p
                          className={cn(
                            'pl-[18px]',
                            active && 'text-emerald-700 dark:text-emerald-400',
                          )}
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
                        </p>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {!pricingIncomplete && percent > 0 && (
            <div className="py-1">
              <PricingSummaryLine
                icon={Percent}
                label={t(
                  percentBase < subtotal - 0.5 ? 'orderDetail.discount.percentWash' : 'orderDetail.discount.percent',
                  { value: String(percent) },
                )}
                value={
                  promoWins
                    ? t('orderDetail.promo.notApplied')
                    : percentDeduction > 0.009
                      ? `−${formatMoney(percentDeduction)}`
                      : '—'
                }
                labelClassName={promoWins ? undefined : 'text-emerald-700 dark:text-emerald-400'}
                valueClassName={promoWins ? 'text-muted-foreground text-sm' : 'text-emerald-700 dark:text-emerald-400'}
              />
            </div>
          )}

          {!pricingIncomplete && amount > 0 && (
            <div className="py-1">
              <PricingSummaryLine
                icon={TicketPercent}
                label={t('orderDetail.discount.amount', {
                  amount: formatMoney(amount),
                })}
                value={
                  promoWins
                    ? t('orderDetail.promo.notApplied')
                    : amountDeduction > 0.009
                      ? `−${formatMoney(amountDeduction)}`
                      : `−${formatMoney(amount)}`
                }
                labelClassName={promoWins ? undefined : 'text-emerald-700 dark:text-emerald-400'}
                valueClassName={promoWins ? 'text-muted-foreground text-sm' : 'text-emerald-700 dark:text-emerald-400'}
              />
            </div>
          )}

          {[...(promotion ? [promotion] : []), ...(otherPromotions ?? [])].map((p) => (
            <OrderPromoLine
              key={orderPromoKey(p)}
              promotion={p}
              pending={pricingIncomplete}
              onRemove={onRemovePromo ? () => onRemovePromo(orderPromoTarget(p)) : undefined}
            />
          ))}

          {Number(bonusAmount) > 0.009 && !pricingIncomplete ? (
            <PricingSummaryLine
              icon={Coins}
              label={t('orderDetail.pricing.bonus')}
              value={`−${formatMoney(Number(bonusAmount))}`}
              labelClassName="text-emerald-700 dark:text-emerald-400"
              valueClassName="text-emerald-700 dark:text-emerald-400"
            />
          ) : null}
          <PricingSummaryLine
            icon={Wallet}
            label={t('orderDetail.fields.totalAmount')}
            value={
              pricingIncomplete
                ? t('orderDetail.pricing.totalPending')
                : formatMoney(total)
            }
            strong
            valueClassName={
              pricingIncomplete
                ? 'text-muted-foreground font-medium text-sm'
                : undefined
            }
          />
          <PricingSummaryLine
            icon={CheckCircle2}
            label={t('common.fields.paid')}
            value={formatMoney(paidAmount)}
          />
          {waived > 0.009 && (
            <PricingSummaryLine
              icon={Gift}
              label={t('common.fields.waived')}
              value={formatMoney(waived)}
              valueClassName="text-sky-600 dark:text-sky-400"
            />
          )}
          {!pricingIncomplete ? (
            <PricingSummaryLine
              icon={payment.state === 'due' ? AlertCircle : Clock}
              label={t('common.fields.remaining')}
              value={formatMoney(remaining)}
              valueClassName={
                payment.state === 'due' ? 'font-semibold text-amber-600' : undefined
              }
              labelClassName={
                payment.state === 'due' ? 'text-amber-700 dark:text-amber-400' : undefined
              }
            />
          ) : null}
        </PricingSummaryList>

        {paymentHistory.length > 0 && (
          <div className="space-y-2">
            <p className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <Banknote className="size-3.5" aria-hidden />
              {t('orderDetail.pricing.paymentsTitle')}
            </p>
            <Table phone="cards" phoneHideEmpty inset className="min-w-[640px]">
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead>
                      <TableHeadLabel icon={Wallet}>
                        {t('orderDetail.pricing.colMethod')}
                      </TableHeadLabel>
                    </TableHead>
                    <TableHead className="text-right">
                      <TableHeadLabel icon={Coins} align="end">
                        {t('orderDetail.pricing.colAmount')}
                      </TableHeadLabel>
                    </TableHead>
                    <TableHead>
                      <TableHeadLabel icon={CheckCircle2}>
                        {t('orderDetail.pricing.colStatus')}
                      </TableHeadLabel>
                    </TableHead>
                    <TableHead>
                      <TableHeadLabel icon={FileImage}>
                        {t('orderDetail.pricing.colReceipt')}
                      </TableHeadLabel>
                    </TableHead>
                    <TableHead>
                      <TableHeadLabel icon={User}>
                        {t('orderDetail.pricing.colStaff')}
                      </TableHeadLabel>
                    </TableHead>
                    <TableHead>
                      <TableHeadLabel icon={Calendar}>
                        {t('orderDetail.pricing.colDate')}
                      </TableHeadLabel>
                    </TableHead>
                    {showPaymentActions && (
                      <TableHead>
                        <span className="sr-only">{t('common.fields.actions')}</span>
                      </TableHead>
                    )}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paymentHistory.map((p) => {
                    const completed = p.status === 'completed';
                    const refunded = p.status === 'refunded';
                    return (
                      <TableRow key={p.id}>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <Badge variant="muted" className="inline-flex shrink-0 items-center gap-1">
                              <PaymentMethodGlyph method={p.paymentMethod} />
                              {methodLabel(p.paymentMethod)}
                            </Badge>
                            {p.type === 'advance' && (
                              <span className="text-xs text-muted-foreground">
                                {t('orderDetail.pricing.advanceLabel')}
                              </span>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-right font-semibold tabular-nums">
                          {formatMoney(p.amount)}
                        </TableCell>
                        <TableCell>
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
                        </TableCell>
                        <TableCell>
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
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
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
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                          {formatDateTime(p.createdAt)}
                        </TableCell>
                        {showPaymentActions && (
                          <TableCell className="text-right">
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
                          </TableCell>
                        )}
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
