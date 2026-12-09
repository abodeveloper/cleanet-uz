/**
 * Sexdagi joy ikki darajada: buyurtmaniki (bitta bo'limli qabul, eski
 * yozuvlar) va buyumniki (bo'limlarga bo'lingan qabul). Buyumniki ustun.
 * Hamma o'quvchi shu yerdan o'qiydi — aks holda band joylar soni va
 * ro'yxatlar bir-biridan farq qilardi.
 */
export function intakePlaceOf(
  item: { intakeLocation?: string | null } | null | undefined,
  order: { intakeLocation?: string | null } | null | undefined,
): string | null {
  return item?.intakeLocation ?? order?.intakeLocation ?? null;
}

/** QueryBuilder ifodasi — `item` va `order` taxalluslari bilan. */
export function intakePlaceSql(item = 'item', order = 'order'): string {
  return `COALESCE(${item}.intakeLocation, ${order}.intakeLocation)`;
}
