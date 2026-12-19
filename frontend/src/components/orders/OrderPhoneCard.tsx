import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Eye, MoreHorizontal, Phone, Trash2 } from 'lucide-react';
import {
  resolveOrderPaymentCaption,
  resolveOrderPaymentDisplay,
  type Order,
} from '@/modules/orders';
import { resolveDeadlineDisplayLines } from '@/modules/orders/utils/order-deadline-display';
import { resolveOrderDeadline } from '@/modules/orders/utils/deadline-urgency';
import { DEADLINE_LINE_META, deadlineLineLabel } from '@/components/orders/deadline-line';
import { deadlineSignal } from '@/components/orders/deadline-signal';
import { OrderAttentionCell } from '@/components/orders/OrderAttentionCell';
import { OrderDeadlineCell } from '@/components/orders/OrderDeadlineCell';
import { OrderPaymentBalanceCell } from '@/components/orders/OrderPaymentBalanceCell';
import { OrderStatusCell } from '@/components/orders/OrderStatusCell';
import { FulfillmentModeBadge } from '@/components/orders/FulfillmentModeBadge';
import { OrderBadges } from '@/pages/tasks/taskCardParts';
import { MobileBottomSheet } from '@/components/common/MobileBottomSheet';
import { Button } from '@/components/ui/button';
import { useFormatDate, useTranslation } from '@/i18n';
import { cn, formatMoney } from '@/lib/utils';

const SIGNAL_TEXT = {
  danger: 'font-medium text-rose-700 dark:text-rose-400',
  warning: 'font-medium text-amber-700 dark:text-amber-400',
  success: 'text-emerald-700 dark:text-emerald-400',
} as const;

/** Muddat — bitta qator; hamma sanalar «⋯» oynasida (`OrderDeadlineCell`). */
function DeadlineLine({ order }: { order: Order }) {
  const { t } = useTranslation();
  const { formatDateTimeCompact } = useFormatDate();
  const lines = resolveDeadlineDisplayLines(order);
  const deadline = resolveOrderDeadline(order);
  const signal = deadlineSignal(deadline);
  // Signal qaysi sana haqida bo'lsa, o'sha sana yonida tursin.
  const line =
    (signal && !deadline.closedOutcome && lines.find((l) => l.kind === deadline.source)) || lines[0];
  if (!line) return null;
  const Icon = signal?.tone === 'danger' ? AlertTriangle : DEADLINE_LINE_META[line.kind].Icon;
  return (
    <p
      className={cn(
        'flex items-start gap-1.5 text-[13px] leading-5',
        signal ? SIGNAL_TEXT[signal.tone] : 'text-muted-foreground',
      )}
    >
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <span className="min-w-0">
        {/* «Bugun tayyor bo'lishi kerak: Bugun 18:30» — «Bugun» ikki marta edi. */}
        {signal && signal.tone !== 'warning' ? t(signal.key) : deadlineLineLabel(line.kind, t)}:{' '}
        <span className={cn('whitespace-nowrap tabular-nums', !signal && 'text-foreground')}>
          {formatDateTimeCompact(line.at)}
        </span>
      </span>
    </p>
  );
}

/**
 * Buyurtmalar ro'yxatining telefondagi kartasi (rahbar, 2026-12-20): har
 * buyurtma ALOHIDA karta, ichida faqat qaror uchun kerakligi — qaysi buyurtma,
 * kimniki, qancha, holati, muddati va ogohlantirish. Ish joyi, yaratilgan
 * vaqti va o'chirish «⋯» oynasida: hammasi kartada turganda ro'yxat og'ir
 * o'qilardi, o'chirish esa tasodifan bosilardi. Karta bosilsa — buyurtma
 * ochiladi (oyna emas: bitta ortiqcha bosish bo'lardi).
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
  const [open, setOpen] = useState(false);
  const onSite = order.fulfillmentMode === 'on_site';
  const caption = resolveOrderPaymentCaption(resolveOrderPaymentDisplay(order));
  const unpriced = caption.kind === 'unpriced';

  return (
    <article className="relative rounded-xl border border-border/70 bg-card p-3.5 shadow-[var(--shadow-card)] active:bg-muted/60">
      <div className="space-y-2">
      <div className="space-y-0.5">
        <div className="flex min-h-6 items-center gap-2 pr-10">
          {/* Havola butun kartani qoplaydi — istalgan joyi bosilsa ochiladi. */}
          <Link
            to={`/orders/${order.id}`}
            className="text-base font-semibold leading-6 outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:ring-2 focus-visible:after:ring-ring"
          >
            № {order.orderNumber}
            {order.status === 'completed' ? (
              <span
                className="ml-1 text-emerald-600 dark:text-emerald-400"
                aria-label={t(onSite ? 'orderStatusOnSite.completed' : 'orderStatus.completed')}
              >
                ✓
              </span>
            ) : null}
          </Link>
          {!onSite ? (
            <OrderBadges orderType={order.orderType} isUrgent={order.isUrgent} status={order.status} />
          ) : showMode ? (
            <FulfillmentModeBadge mode={order.fulfillmentMode} short />
          ) : null}
        </div>
        <div className="flex items-baseline justify-between gap-3">
          <span className="min-w-0 truncate text-sm">{order.customer?.fullName ?? '—'}</span>
          {unpriced ? (
            <OrderPaymentBalanceCell order={order} className="shrink-0 text-xs" />
          ) : (
            <span className="shrink-0 font-semibold tabular-nums">{formatMoney(order.totalAmount)}</span>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <OrderStatusCell order={order} />
        {unpriced ? null : (
          <span className="ml-auto shrink-0 text-xs text-muted-foreground">
            {caption.kind === 'due' ? `${t('common.fields.remaining')}: ` : null}
            <OrderPaymentBalanceCell order={order} />
          </span>
        )}
      </div>

      <DeadlineLine order={order} />
      <OrderAttentionCell order={order} />
      </div>

      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="absolute right-1 top-1 z-10 text-muted-foreground"
        aria-label={`№ ${order.orderNumber}: ${t('common.fields.actions')}`}
        onClick={() => setOpen(true)}
      >
        <MoreHorizontal className="size-5" />
      </Button>
      <OrderSheet
        order={order}
        showMode={showMode}
        open={open}
        onOpenChange={setOpen}
        onDelete={onDelete}
      />
    </article>
  );
}

function OrderSheet({
  order,
  showMode,
  open,
  onOpenChange,
  onDelete,
}: {
  order: Order;
  showMode: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDelete?: () => void;
}) {
  const { t } = useTranslation();
  const { formatDateTimeCompact } = useFormatDate();
  const urgentReason = order.isUrgent ? order.urgentReason?.trim() : '';
  const phone = order.customer?.phoneNumber;
  const title = `№ ${order.orderNumber} · ${order.customer?.fullName ?? '—'}`;
  const actionClass = 'h-12 w-full justify-start gap-3 px-4 text-[15px] font-normal';

  return (
    <MobileBottomSheet
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      header={<p className="px-4 pb-3 pt-1 text-base font-semibold" aria-hidden>{title}</p>}
      footer={
        <div className="pt-1">
          <Button asChild variant="ghost" className={actionClass}>
            <Link to={`/orders/${order.id}`}>
              <Eye className="size-5 text-muted-foreground" />
              {t('orders.card.open')}
            </Link>
          </Button>
          {phone ? (
            <Button asChild variant="ghost" className={actionClass}>
              <a href={`tel:${phone}`}>
                <Phone className="size-5 text-muted-foreground" />
                {t('orders.card.callCustomer')}
              </a>
            </Button>
          ) : null}
          {onDelete ? (
            <Button
              type="button"
              variant="ghost"
              className={cn(actionClass, 'text-destructive hover:bg-destructive/10 hover:text-destructive')}
              onClick={() => {
                onOpenChange(false);
                onDelete();
              }}
            >
              <Trash2 className="size-5" />
              {t('common.actions.delete')}
            </Button>
          ) : null}
        </div>
      }
    >
      <div className="space-y-4 px-4 pb-2">
        <OrderDeadlineCell order={order} />
        {urgentReason ? <p className="text-sm text-muted-foreground">{urgentReason}</p> : null}
        <dl className="divide-y divide-divider border-t border-divider text-sm [&>div]:flex [&>div]:items-center [&>div]:justify-between [&>div]:gap-3 [&>div]:py-2.5 [&_dt]:text-muted-foreground">
          {showMode ? (
            <div>
              <dt>{t('orders.table.fulfillmentMode')}</dt>
              <dd>
                <FulfillmentModeBadge mode={order.fulfillmentMode} short />
              </dd>
            </div>
          ) : null}
          <div>
            <dt>{t('common.fields.createdAt')}</dt>
            <dd className="tabular-nums">{formatDateTimeCompact(order.createdAt)}</dd>
          </div>
        </dl>
      </div>
    </MobileBottomSheet>
  );
}
