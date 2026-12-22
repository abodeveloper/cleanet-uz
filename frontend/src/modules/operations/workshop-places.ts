import { slotCodes, slotKey, type SlotMap } from '@/modules/orders/utils/slot-layouts';
import type { ItemPlaceStage, PlaceMapArea, WorkshopItemRow, WorkshopPlaceMap } from './api/operations.api';

/**
 * «TSEX → JOYLAR» (egasi, 2026-12-23): joylar sxemasi serverdan, ichidagi son esa
 * «Buyumlar» ro'yxatidan sanaladi — katakdagi «4 ta» bosilganda aynan 4 ta chiqsin.
 */
export type PlaceAreaView = PlaceMapArea & { map: SlotMap; itemCount: number };

export const placedCount = (items: WorkshopItemRow[], stage: ItemPlaceStage) =>
  items.filter((i) => i.place?.stage === stage).length;

/** O'chirib tashlangan joyda qolgan buyum ham ko'rinsin — «Umumiy» ichida. */
const areaIdOf = (item: WorkshopItemRow, areas: PlaceMapArea[]) =>
  areas.some((a) => a.id === item.place?.areaId) ? item.place!.areaId : areas[0]?.id;

const ofStage = (items: WorkshopItemRow[], stage: ItemPlaceStage) => items.filter((i) => i.place?.stage === stage);

export function buildPlaceStage(places: WorkshopPlaceMap, items: WorkshopItemRow[], stage: ItemPlaceStage): PlaceAreaView[] {
  const areas = places.stages.find((s) => s.stage === stage)?.areas ?? [];
  const here = ofStage(items, stage);
  return areas
    .map((area): PlaceAreaView => {
      const own = here.filter((i) => areaIdOf(i, areas) === area.id);
      const counts = new Map<string, { code: string; itemCount: number }>();
      for (const { place } of own) {
        const key = slotKey(place!.code);
        counts.set(key, { code: place!.code, itemCount: (counts.get(key)?.itemCount ?? 0) + 1 });
      }
      const codes = slotCodes(area.layout);
      const known = new Set(codes.map(slotKey));
      return {
        ...area,
        itemCount: own.length,
        map: {
          ...area.layout,
          slots: codes.map((code) => ({ code, itemCount: counts.get(slotKey(code))?.itemCount ?? 0 })),
          // Sxema kichraytirilgan yoki joy qo'lda yozilgan: buyum baribir o'sha yerda.
          outside: [...counts].filter(([key]) => !known.has(key)).map(([, slot]) => slot),
        },
      };
    })
    // Ishlatilmaydigan joy bo'sh bo'lsa chizilmaydi, ichida buyum qolgan bo'lsa — chiziladi.
    .filter((area) => area.itemCount > 0 || (area.active && area.mode !== 'off'));
}

/**
 * Korxona joylardan foydalanadimi (ombor hisobga kirmaydi). Foydalanmasa «Hamma
 * buyumning joyi yozilgan» deyish yolg'on bo'lardi — hech kim yozmagan.
 */
export const usesPlaces = (places: WorkshopPlaceMap) =>
  places.stages.some((s) => s.stage !== 'warehouse' && s.areas.some((a) => a.active && a.mode !== 'off'));

export function itemsInSlot(
  places: WorkshopPlaceMap,
  items: WorkshopItemRow[],
  slot: { stage: ItemPlaceStage; areaId: string; code: string },
): WorkshopItemRow[] {
  const areas = places.stages.find((s) => s.stage === slot.stage)?.areas ?? [];
  return ofStage(items, slot.stage).filter(
    (i) => areaIdOf(i, areas) === slot.areaId && slotKey(i.place!.code) === slotKey(slot.code),
  );
}
