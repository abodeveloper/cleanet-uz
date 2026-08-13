import type { Order } from '@/modules/orders';
import { OrderStatusBadge } from '@/components/orders/OrderStatusBadge';
import { resolveProductStatus } from '@/components/orders/IntakeIntentBadge';
import { useTranslation } from '@/i18n';
import type { TranslationParams } from '@/i18n/types';
import { cn } from '@/lib/utils';

function itemProgressText(
  order: Order,
  t: (key: string, params?: TranslationParams) => string,
): string | null {
  // Joyida — sex progress (qadoqlash va h.k.) ko‘rsatilmaydi
  if ((order.fulfillmentMode ?? 'workshop') === 'on_site') return null;

  const p = order.itemProgress;
  if (!p || p.total === 0) return null;

  // Progress faqat haqiqiy ishlab chiqarish statuslarida — pending_intake hold emas.
  const status = order.status;

  if (
    (status === 'washed' || status === 'packaging' || status === 'packaged') &&
    p.packaged > 0 &&
    p.packaged < p.total
  ) {
    return t('orders.progress.packaged', {
      done: String(p.packaged),
      total: String(p.total),
    });
  }

  if ((status === 'washed' || status === 'packaging') && p.packaging > 0) {
    return t('orders.progress.packaging', {
      done: String(p.packaging),
      total: String(p.total),
    });
  }

  if ((status === 'queued' || status === 'washing') && p.washed > 0 && p.washed < p.total) {
    return t('orders.progress.washed', {
      done: String(p.washed),
      total: String(p.total),
    });
  }

  if (status === 'queued' && p.washing > 0) {
    return t('orders.progress.washing', {
      done: String(p.washing),
      total: String(p.total),
    });
  }

  return null;
}

/**
 * Holat = mahsulot haqiqati (lifecycle).
 * Joyida buyurtmada sex matnlari o‘rniga orderStatusOnSite ishlatiladi.
 * `pending_intake` o'rniga sababga qarab queued/packaged ko'rsatiladi (faqat sex).
 */
export function OrderStatusCell({
  order,
  className,
}: {
  order: Order;
  className?: string;
}) {
  const { t } = useTranslation();
  const isOnSite = (order.fulfillmentMode ?? 'workshop') === 'on_site';
  const productStatus = isOnSite
    ? order.status
    : resolveProductStatus(
        order.status,
        order.intakeReason,
        order.intakeDisposition,
      );
  const progress = itemProgressText(order, t);

  return (
    <div className={cn('flex min-w-0 flex-col items-start gap-0.5', className)}>
      <OrderStatusBadge
        status={productStatus}
        fulfillmentMode={order.fulfillmentMode}
      />
      {progress ? (
        <span className="text-xs leading-snug text-muted-foreground">{progress}</span>
      ) : null}
    </div>
  );
}
