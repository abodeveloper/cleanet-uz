import { useTranslation } from '@/i18n';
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

export function minutesSince(at: string | null): number {
  return at ? Math.max(0, Math.floor((Date.now() - new Date(at).getTime()) / 60_000)) : 0;
}

export function useWorkFacts() {
  const { t } = useTranslation();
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
      place: item.location
        ? item.locationKind
          ? `${t(
              // Yuvilgan buyum qabul joyida emas — bu faqat oxirgi ma'lum joyi.
              item.locationKind === 'intake' && 'washedAt' in item && item.washedAt
                ? 'tasks.fields.placeBefore'
                : `orderDetail.physicalLocationLabels.${item.locationKind}_location`,
            )}: ${item.location}`
          : item.location
        : null,
      badges: <OrderBadges orderType={item.orderType} isUrgent={item.isUrgent} />,
      note: item.orderNotes,
    };
  };
}
