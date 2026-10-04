import type { MoneyPlaceKind } from './types';

/**
 * Kassa nomi — tarjima kaliti va parametrlari. Nom bazada SAQLANMAYDI:
 * u turi va egasidan chiqadi, shuning uchun til almashganda ham, kassir
 * ismi o'zgarganda ham to'g'ri o'qiladi. Sof fayl — mobil ham ishlatadi.
 */
export function moneyPlaceLabel(place: {
  kind: MoneyPlaceKind;
  userName: string | null;
  name?: string | null;
}): { key: string; params?: Record<string, string> } {
  switch (place.kind) {
    // Karta nomi — korxona o'zi bergan («Humo •1234»), tarjima qilinmaydi.
    case 'card':
      return { key: 'cashboxes.place.card', params: { name: place.name || '—' } };
    case 'owner_cash':
      return { key: 'cashboxes.place.owner' };
    case 'bank':
      return { key: 'cashboxes.place.bank' };
    case 'click':
      return { key: 'cashboxes.place.click' };
    default:
      return place.userName
        ? { key: 'cashboxes.place.drawerOf', params: { name: place.userName } }
        : { key: 'cashboxes.place.main' };
  }
}

/**
 * Ro'yxat tartibi — pul oqimi yo'nalishida: kassirlar (pul shu yerda
 * tushadi) → umumiy kassa → rahbar → bank. O'zimniki doim birinchi.
 */
export function sortMoneyPlaces<
  T extends { kind: MoneyPlaceKind; userId: string | null; mine: boolean },
>(places: T[]): T[] {
  const rank = (p: T) =>
    p.mine
      ? 0
      : p.kind === 'cash_drawer' && p.userId
        ? 1
        : p.kind === 'cash_drawer'
          ? 2
          : p.kind === 'owner_cash'
            ? 3
            : p.kind === 'card'
              ? 4
              : p.kind === 'click'
                ? 5
                : 6;
  return [...places].sort((a, b) => rank(a) - rank(b));
}

/**
 * Odatiy manba — pul odatda shu yerdan beriladi: o'z kassasi (kassir),
 * bo'lmasa rahbar kassasi, bo'lmasa birinchi naqd kassa. Karta va bank
 * odatiy EMAS — ularni ataylab tanlash kerak (aks holda naqd berilgan pul
 * kartadan chiqqan bo'lib yozilib qolardi). Oylik va chiqim oynalari,
 * web va mobil shu bitta qoidani ishlatadi.
 */
export function defaultMoneySource<
  T extends { kind: MoneyPlaceKind; mine: boolean },
>(sources: T[]): T | null {
  return (
    sources.find((p) => p.mine) ??
    sources.find((p) => p.kind === 'owner_cash') ??
    sources.find((p) => p.kind === 'cash_drawer') ??
    sources[0] ??
    null
  );
}
