import { ExpenseCategory, PaymentMethod, UserRole } from '../../common/enums';

/**
 * Bildirishnomada «kim qildi» — LAVOZIM + ISM.
 *
 * Nega kerak: «Haydovchi buyurtmani qabul qildi» degan xabar operatorga hech
 * nima bermaydi — korxonada o'nlab haydovchi bor. «Haydovchi Bekzod Ergashev»
 * esa darhol javob beradi: kimdan so'rash kerak, kim javobgar.
 *
 * Tartib ATAYLAB lavozim → ism: ro'yxatda ko'z avval «qaysi bosqich» ekanini
 * ilg'aydi, keyin ismni o'qiydi.
 *
 * Bu yerdagi matn faqat Telegram/push uchun (o'zbekcha). Ilova ichida
 * frontend `data.actorRole` + `data.actorName` dan o'z tilida yig'adi
 * (`modules/notifications/lib/render-notification.ts`).
 */
export const ROLE_LABEL_UZ: Record<string, string> = {
  [UserRole.SUPER_ADMIN]: 'Platforma boshqaruvchisi',
  [UserRole.COMPANY_ADMIN]: 'Korxona rahbari',
  [UserRole.MANAGER]: 'Menejer',
  [UserRole.OPERATOR]: 'Operator',
  [UserRole.CASHIER]: 'Kassir',
  [UserRole.DRIVER]: 'Haydovchi',
  [UserRole.ON_SITE_WASHER]: 'Joyida yuvuvchi',
  [UserRole.WASHER]: 'Yuvuvchi',
  [UserRole.PACKAGER]: 'Qadoqlovchi',
};

/** Ism yoki lavozim noma'lum bo'lsa ham xabar mazmunli qolishi kerak. */
export const UNKNOWN_ACTOR_UZ = 'Xodim';

export interface NotificationActor {
  /** Xom rol kodi — frontend o'z tilida tarjima qiladi. */
  role: string | null;
  name: string | null;
  /** «Haydovchi Bekzod Ergashev» — Telegram/push matni uchun. */
  label: string;
  /**
   * Faqat MIJOZGA «yo'lga chiqdi / yo'lda» xabarida — mijoz kelayotgan
   * odamning o'ziga qo'ng'iroq qilsin (yo'l, darvoza, qavat).
   */
  phone?: string | null;
}

export function actorLabelUz(
  role: string | null | undefined,
  name: string | null | undefined,
): string {
  const roleLabel = role ? (ROLE_LABEL_UZ[role] ?? null) : null;
  if (roleLabel && name) return `${roleLabel} ${name}`;
  return name || roleLabel || UNKNOWN_ACTOR_UZ;
}

export const PAYMENT_METHOD_LABEL_UZ: Record<string, string> = {
  [PaymentMethod.CASH]: 'Naqd',
  [PaymentMethod.CLICK]: 'Click',
  [PaymentMethod.RAHMAT]: 'Rahmat',
};

export function paymentMethodLabelUz(method: string | null | undefined): string {
  return (method && PAYMENT_METHOD_LABEL_UZ[method]) || "To'lov";
}

/**
 * Chiqim kategoriyasining o'zbekcha nomi — Telegram/push matni uchun.
 * Ilova ichida frontend `data.category` xom kodini o'z tilida chizadi.
 */
export const EXPENSE_CATEGORY_LABEL_UZ: Record<string, string> = {
  [ExpenseCategory.WATER]: 'Suv',
  [ExpenseCategory.ELECTRICITY]: 'Elektr',
  [ExpenseCategory.GAS]: 'Gaz',
  [ExpenseCategory.RENT]: 'Ijara',
  [ExpenseCategory.SALARY]: 'Oylik / ish haqi',
  [ExpenseCategory.CHEMICALS]: 'Kimyoviy vositalar',
  [ExpenseCategory.FUEL]: "Yoqilg'i",
  [ExpenseCategory.TRANSPORT]: "Transport / ta'mirlash",
  [ExpenseCategory.EQUIPMENT]: 'Jihoz / ehtiyot qism',
  [ExpenseCategory.TAX]: "Soliq / rasmiy to'lovlar",
  [ExpenseCategory.FOOD]: 'Ovqatlanish',
  [ExpenseCategory.COMPENSATION]: 'Mijozga tovon',
  [ExpenseCategory.BANK_FEE]: 'Bank / to‘lov tizimi komissiyasi',
  [ExpenseCategory.OTHER]: 'Boshqa',
};

export function expenseCategoryLabelUz(
  category: string | null | undefined,
): string {
  return (category && EXPENSE_CATEGORY_LABEL_UZ[category]) || 'Chiqim';
}

/** Jarima turi — Telegram/push uchun o'zbekcha. */
export const PENALTY_TYPE_LABEL_UZ: Record<string, string> = {
  waiver_rejected: 'Kechish jarimasi',
  rewash: 'Qayta yuvish',
  cash_shortage: 'Kassa yetishmovchiligi',
  payment_discrepancy: 'Click farqi',
  late_logistics: 'Kechikkan yetkazish',
  lost_item: 'Buyum yo‘qolgan',
  quality: 'Sifat buzilishi',
  discipline: 'Intizom',
  other: 'Boshqa',
};

export function penaltyTypeLabelUz(
  penaltyType: string | null | undefined,
): string {
  return (penaltyType && PENALTY_TYPE_LABEL_UZ[penaltyType]) || 'Jarima';
}

/** Haydovchi buyurtmani qaytarish sababi (`DRIVER_RETURN_REASONS`) — Telegram/push matni. */
export const DRIVER_RETURN_REASON_UZ: Record<string, string> = {
  van_full: 'Mashina to‘la',
  no_time: 'Ulgurmayman',
  far: 'Uzoq',
  customer_time: 'Mijoz boshqa vaqt aytdi',
  no_answer: 'Mijoz javob bermadi',
  not_home: 'Mijoz uyda yo‘q',
  other: 'Boshqa',
};
