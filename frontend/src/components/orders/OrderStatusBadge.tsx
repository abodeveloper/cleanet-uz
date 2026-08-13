import { StatusBadge } from '@/components/ui/badge';
import { useLabels } from '@/i18n/useLabels';
import {
  isOnSiteFulfillment,
  resolveOrderStatusLabels,
} from '@/lib/order-status-labels';

type FulfillmentMode = 'workshop' | 'on_site' | string | null | undefined;

/**
 * Buyurtma holati badge — sex / joyida matnlari fulfillmentMode bo‘yicha.
 * Bitta manba: resolveOrderStatusLabels + orderStatusOnSite.
 */
export function OrderStatusBadge({
  status,
  fulfillmentMode,
}: {
  status: string;
  fulfillmentMode?: FulfillmentMode;
}) {
  const { orderStatus, orderStatusOnSite } = useLabels();
  const labels = resolveOrderStatusLabels(
    fulfillmentMode,
    orderStatus,
    orderStatusOnSite,
  );
  const onSite = isOnSiteFulfillment(fulfillmentMode);

  // Joyida yakun — yashil «done»; matn hali ham orderStatusOnSite.completed.
  if (onSite && status === 'completed') {
    return (
      <StatusBadge
        status="done"
        labels={{ done: labels.completed ?? orderStatusOnSite.completed }}
      />
    );
  }

  return <StatusBadge status={status} labels={labels} />;
}
