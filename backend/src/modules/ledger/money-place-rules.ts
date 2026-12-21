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

/**
 * Kassa yoki kartaga MAS'UL qilib kimni biriktirish mumkin. Egasi shu joydan
 * pul topshiradi, oylik beradi va kassani yopadi — bu ish tizimda faqat
 * rahbar va kassirda (pul qabul qilish va berish ham faqat ularda). Ilgari
 * ro'yxatda haydovchi, yuvuvchi va qadoqlovchi ham turardi.
 */
export const MONEY_PLACE_HOLDER_ROLES: readonly string[] = [
  UserRole.COMPANY_ADMIN,
  UserRole.CASHIER,
];

/**
 * Qo'shimcha NAQD kassaga mas'ul — faqat kassir (0-qoida: pulni kassir
 * qabul qiladi, kassani u yopadi). Kartani rahbar ham ushlab turishi mumkin.
 */
export const DRAWER_HOLDER_ROLES: readonly string[] = [UserRole.CASHIER];

/**
 * PULNI FAQAT KASSIR QABUL QILADI (`docs/agents/money/cash-model.md`, 0-qoida).
 * Kassani kim sanasa va kamomad kimga yozilsa — pulni ham o'sha qo'lga
 * oladi. Naqd, Click/karta chekini tekshirish, qarz to'lovi, haydovchidan
 * pul, xodim qarzini naqd yopish va pulni qaytarish — hammasi shu.
 * Boshqalar pulni YIG'ADI va kassirga topshiradi; rahbar faqat kuzatadi.
 * Istisno (kassirsiz sex) ATAYLAB yo'q: «Ishga tayyorlik» to'siq ko'rsatadi.
 */
export const CASH_RECEIVER_ROLES: readonly string[] = [UserRole.CASHIER];

export const CASH_RECEIVER_MESSAGE =
  'Pulni faqat kassir qabul qiladi — rahbar va boshqa xodimlar pulni kassirga topshiradi.';

export function isCashReceiver(user: { role: string }): boolean {
  return CASH_RECEIVER_ROLES.includes(user.role);
}

/**
 * Rahbar UMUMIY kassaga (mas'ulsiz sexdagi kassa) tegmaydi — qutini kassir
 * ushlab turadi va kunni u yopadi (0-qoida). Rahbar bunday kassadan pulni o'zi
 * olmaydi (kassir topshiradi), unga qo'ygan puli kassir «Qabul qildim»
 * deguncha o'tmaydi, undan yozgan chiqimi kassir «Pul berildi» deguncha
 * kutadi, undan oylik bermaydi va uning kunini yopmaydi.
 */
export function isCashierHeld(place: PlaceRef, user: PlaceActor): boolean {
  return (
    user.role === UserRole.COMPANY_ADMIN &&
    place.kind === MoneyPlaceKind.CASH_DRAWER &&
    !place.userId
  );
}

export const CASHIER_HELD_MESSAGE =
  'Tsexdagi kassani kassir ushlab turadi — pulni kassir topshiradi («Pul topshirish»), siz qabul qilasiz.';
