import { ChevronRight, Trash2, User } from 'lucide-react';
import type { Order } from '@/modules/orders';
import { OrderAttentionCell } from '@/components/orders/OrderAttentionCell';
import { OrderDeadlineCell } from '@/components/orders/OrderDeadlineCell';
import { OrderPaymentBalanceCell } from '@/components/orders/OrderPaymentBalanceCell';
import { OrderStatusCell } from '@/components/orders/OrderStatusCell';
import { FulfillmentModeBadge } from '@/components/orders/FulfillmentModeBadge';
import { OrderBadges } from '@/pages/tasks/taskCardParts';
import { IconActionButton } from '@/components/common';
import { useFormatDate, useTranslation } from '@/i18n';
import { formatMoney } from '@/lib/utils';

/**
 * Buyurtmalar ro'yxatining telefondagi qatori (rahbar, 2026-12-19): xodimlar
 * asosan telefonda ishlaydi, 12 ustunli jadval esa yonga surib o'qilardi.
 * Jadvaldagi HAMMA belgi shu yerda — kataklar o'sha komponentlar. Yuqorida
 * «qaysi buyurtma, kimniki, qancha», ostida holat va muddat.
 */
export function OrderPhoneCard({
  order,
  showMode,
  onDelete,
}: {
  order: Order;
  showMode: boolean;
  onDelete?: () => void;
}) {
  const { t } = useTranslation();
  const { formatDateTimeCompact } = useFormatDate();
  const onSite = order.fulfillmentMode === 'on_site';
  const urgentReason = order.isUrgent ? order.urgentReason?.trim() : '';

  return (
    <div className="space-y-2.5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-base font-semibold leading-6">
            № {order.orderNumber}
            {order.status === 'completed' ? (
              <span
                className="ml-1 text-emerald-600 dark:text-emerald-400"
                aria-label={t(onSite ? 'orderStatusOnSite.completed' : 'orderStatus.completed')}
              >
                ✓
              </span>
            ) : null}
          </p>
          <p className="flex items-center gap-1.5 text-sm text-foreground">
            <User className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
            <span className="min-w-0 truncate">{order.customer?.fullName ?? '—'}</span>
          </p>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-base font-semibold leading-6 tabular-nums">
            {formatMoney(order.totalAmount)}
          </p>
          <p className="text-xs leading-5 text-muted-foreground">
            {t('common.fields.remaining')}: <OrderPaymentBalanceCell order={order} />
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <OrderStatusCell order={order} />
        {!onSite ? (
          <OrderBadges
            orderType={order.orderType}
            isUrgent={order.isUrgent}
            status={order.status}
          />
        ) : null}
        {showMode ? <FulfillmentModeBadge mode={order.fulfillmentMode} short /> : null}
      </div>
      {urgentReason ? (
        <p className="line-clamp-2 text-xs leading-4 text-muted-foreground">{urgentReason}</p>
      ) : null}

      <OrderDeadlineCell order={order} />
      <OrderAttentionCell order={order} />

      <div className="flex min-h-8 items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>
          {t('common.fields.createdAt')}: {formatDateTimeCompact(order.createdAt)}
        </span>
        <span className="flex items-center gap-1">
          {onDelete ? (
            <IconActionButton
              label={t('common.actions.delete')}
              className="text-destructive hover:bg-destructive/10 hover:text-destructive"
              onClick={(e) => {
                e.stopPropagation();
                onDelete();
              }}
            >
              <Trash2 className="size-4" />
            </IconActionButton>
          ) : null}
          <ChevronRight className="size-4 opacity-60" aria-hidden />
        </span>
      </div>
    </div>
  );
}
