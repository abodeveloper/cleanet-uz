import type { MoneyPlaceKind } from './types';

/**
 * Onlayn to'lov hisobi (Click, Rahmat): pul faqat mijozdan tushadi va faqat
 * bankka chiqadi — chiqim, oylik va o'tkazma ro'yxatlarida ko'rinmaydi.
 */
export function isMerchantPlace(kind: MoneyPlaceKind): kind is 'click' | 'rahmat' {
  return kind === 'click' || kind === 'rahmat';
}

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
      // Ism faqat korxonada BIR NECHTA rahbar kassasi bo'lganda keladi
      // (server `placeUserName` bilan hal qiladi) — bitta rahbarda ortiqcha.
      return place.userName
        ? { key: 'cashboxes.place.ownerOf', params: { name: place.userName } }
        : { key: 'cashboxes.place.owner' };
    case 'bank':
      return { key: 'cashboxes.place.bank' };
    case 'click':
      return { key: 'cashboxes.place.click' };
    case 'rahmat':
      return { key: 'cashboxes.place.rahmat' };
    default:
      // Qo'lda ochilgan qo'shimcha kassa — o'z nomi bilan.
      if (place.name) return { key: 'cashboxes.place.named', params: { name: place.name } };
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
  // Rahbarning o'z kassasi «o'zimniki» bo'lsa ham sexdagi kassadan oldinga
  // chiqmaydi (pul oqimi tartibi saqlansin) — faqat boshqa rahbarnikidan oldin.
  const rank = (p: T) => {
    if (p.kind === 'owner_cash') return p.mine ? 3 : 3.5;
    if (p.mine) return 0;
    if (p.kind === 'cash_drawer') return p.userId ? 1 : 2;
    if (p.kind === 'card') return 4;
    return isMerchantPlace(p.kind) ? 5 : 6;
  };
  return [...places].sort((a, b) => rank(a) - rank(b));
}

/**
 * Odatiy manba — pul odatda shu yerdan beriladi (tartib quyida). Karta va bank
 * odatiy EMAS — ularni ataylab tanlash kerak (aks holda naqd berilgan pul
 * kartadan chiqqan bo'lib yozilib qolardi). Oylik va chiqim oynalari,
 * web va mobil shu bitta qoidani ishlatadi.
 */
export function defaultMoneySource<
  T extends {
    kind: MoneyPlaceKind;
    mine: boolean;
    userId?: string | null;
    name?: string | null;
    instantIn?: boolean;
  },
>(sources: T[]): T | null {
  // Pul QAYERDA tursa — o'sha yerdan beriladi (backend `defaultSpendPlace`):
  // 1) o'z qo'shimcha kassasi; 2) sexdagi umumiy kassa, agar uni haqiqatan
  // o'zi ushlab tursa (kassir yoki kassirsiz sexda rahbar); 3) rahbarning
  // o'z kassasi (kassir ishlaydigan sexda rahbar puli cho'ntagida).
  return (
    sources.find((p) => p.mine && p.kind === 'cash_drawer') ??
    sources.find((p) => p.kind === 'cash_drawer' && !p.userId && !p.name && p.instantIn !== false) ??
    sources.find((p) => p.mine && p.kind === 'owner_cash') ??
    sources.find((p) => p.kind === 'cash_drawer') ??
    sources[0] ??
    null
  );
}

/**
 * Pul joyining VAZIFASI — bir-ikki jumlada, kartada va kassa sahifasida
 * ko'rsatiladi. Ilgari kartada faqat «Naqd» / «Rahbarga topshirilgan naqd»
 * turar va foydalanuvchi «nega ikkita kassa, ularning vazifasi nima?»
 * degan savol bilan qolardi.
 */
export function moneyPlacePurposeKey(place: {
  kind: MoneyPlaceKind;
  userId: string | null;
  name?: string | null;
}): string {
  switch (place.kind) {
    case 'owner_cash':
      return 'cashboxes.purpose.owner';
    case 'bank':
      return 'cashboxes.purpose.bank';
    case 'card':
      return 'cashboxes.purpose.card';
    case 'click':
      return 'cashboxes.purpose.click';
    case 'rahmat':
      return 'cashboxes.purpose.rahmat';
    default:
      return place.name || place.userId ? 'cashboxes.purpose.drawer' : 'cashboxes.purpose.main';
  }
}
