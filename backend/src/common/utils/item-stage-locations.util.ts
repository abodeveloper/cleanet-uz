/** Buyum darajasidagi «jarayon joylari» — qadoqlash/quritish bosqichida kiritiladi. */
export type ItemStageLocationFields = {
  rackNumber?: string | null;
  dryingLocation?: string | null;
};

/**
 * Qayta yuvish yoki bosqich orqaga qaytganda eski joy ko‘rsatilmasin.
 * Sexdagi joy (buyurtma darajasida) bu yerga kirmaydi.
 */
export function clearItemStageLocations(
  item: ItemStageLocationFields,
  which: 'all' | 'drying' | 'rack' = 'all',
): void {
  if (which === 'all' || which === 'rack') item.rackNumber = null;
  if (which === 'all' || which === 'drying') item.dryingLocation = null;
}
