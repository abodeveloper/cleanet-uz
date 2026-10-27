/**
 * Haydovchi reysi tartibi — backend `delivery-route.ts` bilan bir xil.
 * Sudrab tartiblash UI shu yerda hisoblaydi, server qayta indekslaydi.
 */

/**
 * Qaysi bo'limda tartib qo'yiladi (web va mobil BITTA qoida): yetkazishda
 * «Mashinada» (yuklangan, endi tarqatiladi), olib kelishda «Menda»
 * (biriktirilgan, hali borilmagan).
 */
export function isDriverRouteStage(
  phase: 'pickup' | 'delivery',
  stage: string | undefined,
): boolean {
  return phase === 'delivery' ? stage === 'in_van' : stage === 'assigned';
}

export function reorderDeliveryStopsByIndex(
  orderedIds: string[],
  fromIndex: number,
  toIndex: number,
): string[] | null {
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= orderedIds.length ||
    toIndex >= orderedIds.length ||
    fromIndex === toIndex
  ) {
    return null;
  }
  const next = orderedIds.slice();
  const [item] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, item);
  return next;
}
