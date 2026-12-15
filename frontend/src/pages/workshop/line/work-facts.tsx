import { useLabels } from '@/i18n/useLabels';
import { formatNumber } from '@/lib/utils';
import type { DoneItemWork, ItemWork } from '@/modules/item-works';
import { OrderBadges } from '@/pages/tasks/taskCardParts';
import type { LineItemFacts } from './LineRows';

/** Buyum shu bo'limnikimi. `known` — korxonadagi bo'limlar: o'chgan bo'limga ishora bo'limsiz sanaladi. */
export function inLine(washLineId: string | null | undefined, lineId: string, known: string[]): boolean {
  if (lineId === 'all') return true;
  return (washLineId && known.includes(washLineId) ? washLineId : 'none') === lineId;
}

export function useWorkFacts() {
  const { serviceUnits } = useLabels();
  return (item: ItemWork | DoneItemWork): LineItemFacts => {
    const size = item.unitType === 'piece' ? item.quantity : Number(item.area);
    return {
      orderId: item.orderId,
      orderNumber: item.orderNumber,
      shortId: item.shortId,
      name: item.itemName || item.serviceName,
      kind: item.itemKind,
      size: size > 0 ? `${formatNumber(size)}\u00a0${serviceUnits[item.unitType]}` : null,
      customer: item.customerName,
      place: item.location,
      badges: <OrderBadges orderType={item.orderType} isUrgent={item.isUrgent} />,
      note: item.orderNotes,
    };
  };
}
