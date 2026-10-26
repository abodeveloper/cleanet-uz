/**
 * Yetkazish reysi tartibi — backend `delivery-route.ts` bilan bir xil.
 * Sudrab tartiblash UI shu yerda hisoblaydi, server qayta indekslaydi.
 */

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
