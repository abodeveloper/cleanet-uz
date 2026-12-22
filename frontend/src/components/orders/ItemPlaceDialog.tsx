import { useState } from 'react';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { AreaSlotPicker, type AreaSlotValue } from '@/components/orders/SlotPicker';
import { useTranslation } from '@/i18n';
import { formatShortId, useSetItemPlace } from '@/modules/orders';
import { placeAreaLabel, type PlaceStage, type WorkshopItemRow } from '@/modules/operations';

/**
 * «Joyini yozish»: joyi yozilmay qolgan buyum (egasi, 2026-12-23). Bosqich ham
 * yuboriladi — oyna ochiq turganda gilam javonga o'tgan bo'lsa server rad etadi.
 */
export function ItemPlaceDialog({ item, onClose }: { item: WorkshopItemRow; onClose: () => void }) {
  const { t } = useTranslation();
  const save = useSetItemPlace();
  const stage = item.placeStage as PlaceStage;
  const areas = (item.askPlace ?? []).map((a) => ({
    id: a.id,
    name: placeAreaLabel(stage, a.id === 'default' ? null : a.name, t),
  }));
  const [picked, setPicked] = useState<AreaSlotValue>({ areaId: areas[0]?.id ?? 'default', code: '' });
  const code = picked.code.trim();
  return (
    <ConfirmDialog
      wide
      open
      onOpenChange={(open) => !open && onClose()}
      title={t('workshopPlaces.setTitle')}
      description={`${item.kindName} ${formatShortId(item.shortId)}${item.customerName ? `, ${item.customerName}` : ''}`}
      onConfirm={() =>
        save.mutate({ itemId: item.itemId, stage, location: code, areaId: picked.areaId }, { onSuccess: onClose })
      }
      isLoading={save.isPending}
      confirmDisabled={!code}
      confirmHint={code ? null : t('tasks.queue.pickPlace')}
      confirmLabel={t('common.actions.save')}
      confirmVariant="default"
    >
      <AreaSlotPicker kind={stage} areas={areas} value={picked} onChange={setPicked} />
    </ConfirmDialog>
  );
}
