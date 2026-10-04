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
 * - «Rahbar kassasi», «Bank» va «Click» (merchant hisobi) → rahbar;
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
