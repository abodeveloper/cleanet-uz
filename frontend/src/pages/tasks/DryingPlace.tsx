import { useState } from 'react';
import { MapPinPen, Sun } from 'lucide-react';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { AreaSlotPicker, type AreaSlotValue } from '@/components/orders/SlotPicker';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/i18n';
import { formatShortId, useSetDryingPlace } from '@/modules/orders';
import type { PlaceAreaRef } from '@/modules/orders/types/order.types';
import { InfoRow } from './taskCardParts';

export type DryingPlaceItem = {
  id: string;
  shortId: string;
  serviceName: string;
  dryingLocation?: string | null;
  dryingAreaId?: string;
  /** Bo'limning quritish joylari; bo'sh — korxonada joy umuman so'ralmaydi. */
  dryingAreas?: PlaceAreaRef[];
};

/**
 * Quriyotgan buyumning joyini yozish yoki ko'chirish. Yuvuvchi joyni yozmay
 * o'tib ketsa, ilgari uni keyin hech kim yoza olmasdi va qadoqlovchi buyumni
 * butun tsexdan qidirardi (egasi, 2026-12-22).
 */
export function DryingPlaceButton({ item }: { item: DryingPlaceItem }) {
  const { t } = useTranslation();
  const [picked, setPicked] = useState<AreaSlotValue | null>(null);
  const save = useSetDryingPlace();
  const areas = item.dryingAreas ?? [];
  if (!areas.length) return null;
  const known = areas.some((a) => a.id === item.dryingAreaId);
  const current: AreaSlotValue = {
    areaId: (known && item.dryingAreaId) || areas[0]!.id,
    code: item.dryingLocation ?? '',
  };
  const label = t(item.dryingLocation ? 'tasks.drying.move' : 'tasks.drying.setPlace');
  return (
    <>
      <Button type="button" variant="outline" size="sm" className="shrink-0" onClick={() => setPicked(current)}>
        <MapPinPen className="size-3.5" />
        {label}
      </Button>
      <ConfirmDialog
        wide
        open={!!picked}
        onOpenChange={(open) => !open && setPicked(null)}
        title={t('tasks.drying.placeTitle')}
        description={`${item.serviceName}, ${formatShortId(item.shortId)}`}
        onConfirm={() => {
          if (!picked) return;
          save.mutate(
            { itemId: item.id, dryingLocation: picked.code.trim(), dryingAreaId: picked.areaId },
            { onSuccess: () => setPicked(null) },
          );
        }}
        isLoading={save.isPending}
        confirmDisabled={!picked?.code.trim()}
        confirmHint={picked?.code.trim() ? null : t('tasks.queue.pickPlace')}
        confirmLabel={t('common.actions.save')}
        confirmVariant="default"
      >
        {picked ? <AreaSlotPicker kind="drying" areas={areas} value={picked} onChange={setPicked} /> : null}
      </ConfirmDialog>
    </>
  );
}

/** Kartadagi «Quritishdagi joy» qatori: joyi yozilmagan bo'lsa ham jim turmaydi. */
export function DryingPlaceRow({ item, place }: { item: DryingPlaceItem; place: string | null | undefined }) {
  const { t } = useTranslation();
  if (!place && !item.dryingAreas?.length) return null;
  return (
    <InfoRow
      icon={Sun}
      iconTone={place ? 'orange' : 'amber'}
      label={t('orderDetail.physicalLocationLabels.drying_location')}
      value={place || <span className="text-amber-700 dark:text-amber-300">{t('tasks.drying.noPlace')}</span>}
      action={<DryingPlaceButton item={item} />}
    />
  );
}
