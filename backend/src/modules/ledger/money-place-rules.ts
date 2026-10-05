import { MoneyPlaceKind, UserRole } from '../../common/enums';

/**
 * Kassa huquqlari — BITTA joyda (servis ham, testlar ham shu yerdan).
 *
 * «Boshqarish» = shu kassadan pul topshira olish va unga kelgan pulni
 * qabul qila olish:
 * - kassir kassasi → faqat egasi. Rahbar ham kassirning kassasidan
 *   o'zicha pul olib qo'ya OLMAYDI: kassir topshiradi, rahbar qabul qiladi.
 *   Aks holda ikki tomonlama tasdiqning ma'nosi qolmaydi;
 * - «Asosiy kassa» (egasiz, umumiy peshtaxta) → rahbar va har kassir;
 * - «Rahbar kassasi» → faqat O'SHA rahbar. Bir nechta rahbar bo'lsa har
 *   birining puli o'z cho'ntagida: umumiy quti yo'q, shuning uchun biri
 *   ikkinchisining kassasidan ola olmaydi (topshiradi → qabul qiladi);
 * - «Bank» va «Click» (merchant hisobi) → rahbar;
 * - karta → rahbar va kartaning egasi (karta kimning qo'lida bo'lsa).
 */
export interface PlaceRef {
  kind: MoneyPlaceKind;
  userId: string | null;
}

export interface PlaceActor {
  userId: string;
  role: string;
}

export function canManagePlace(place: PlaceRef, user: PlaceActor): boolean {
  const admin = user.role === UserRole.COMPANY_ADMIN;
  switch (place.kind) {
    case MoneyPlaceKind.CASH_DRAWER:
      if (place.userId) return place.userId === user.userId;
      return admin || user.role === UserRole.CASHIER;
    case MoneyPlaceKind.OWNER_CASH:
      // Egasi yozilmagan eski yozuv — har qanday rahbar (migratsiyagacha).
      return place.userId ? place.userId === user.userId : admin;
    case MoneyPlaceKind.BANK:
    case MoneyPlaceKind.CLICK:
      return admin;
    case MoneyPlaceKind.CARD:
      return admin || (!!place.userId && place.userId === user.userId);
    default:
      return false;
  }
}

/**
 * Balansni kim ko'radi: rahbar — hammasini; kassir — faqat o'zi boshqaradigan
 * kassalarni. Rahbar kassasi va boshqa kassirning puli kassirga ochilmaydi —
 * u ularga faqat pul TOPSHIRA oladi.
 */
export function canSeePlaceBalance(place: PlaceRef, user: PlaceActor): boolean {
  if (user.role === UserRole.COMPANY_ADMIN) return true;
  return canManagePlace(place, user);
}

/**
 * Kassa nomiga qo'shiladigan EGA ismi. Rahbar kassasida ism faqat korxonada
 * BIR NECHTA rahbar kassasi bo'lganda beriladi («Rahbar kassasi — Abbos»):
 * bitta rahbarli korxonada u ortiqcha — «Rahbar kassasi» o'zi yetarli.
 */
export function placeUserName(
  p: { kind: MoneyPlaceKind; user?: { fullName: string } | null },
  sharedOwnerCash: boolean,
): string | null {
  if (p.kind === MoneyPlaceKind.OWNER_CASH && !sharedOwnerCash) return null;
  return p.user?.fullName ?? null;
}
