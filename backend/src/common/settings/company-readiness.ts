import { workshopSidesOf } from '../utils/workshop-labor.util';
import {
  OrderFulfillmentMode,
  OrderLogisticsMode,
  ServiceFulfillmentScope,
  UserRole,
  WorkLogRole,
} from '../enums';
import { isPayrollStaff, rolePayFor } from './role-pay';

/**
 * Korxonaning ISHGA TAYYORLIGI — sozlanmasa ma'lumot noto'g'ri yoziladigan
 * yoki buyurtma tiqilib qoladigan shartlar. Yagona manba: to'siqlar
 * (`PayReadinessService`, `OrdersService.create`) shu qoidalarni chaqiradi.
 *
 * Nega to'siq, ogohlantirish emas: ish tarifi ish TUGAGANDA `work_log` ga
 * muzlatiladi. Reja yoki tarif yo'q bo'lsa xodimning haqi 0 bo'lib yoziladi
 * va keyin tarif qo'yilsa ham o'tgan ish QAYTA HISOBLANMAYDI.
 *
 * To'siq butun korxonaga emas, ZARAR paydo bo'ladigan nuqtaga qo'yiladi:
 * rejasi yo'q xodim ishni boshlay olmaydi yoki unga ish tayinlanmaydi —
 * bitta yangi xodim butun sexni to'xtatib qo'ymasin.
 *
 * Defaulti allaqachon to'g'ri ishlaydigan sozlamalar (joy maydonlari,
 * muddatlar, javon sxemasi) bu yerda TO'SIQ EMAS.
 */

/** Rahbar va platforma — ish haqi rejasi talab qilinmaydi (ular xodim emas). */
export function requiresPayPlan(role: string | null | undefined): boolean {
  return isPayrollStaff(role);
}

/** Rahbar rejani o'zi saqlaganmi (`compensation_plans.configured_at`). */
export function isPayPlanConfigured(
  plan: { configuredAt?: Date | null } | null | undefined,
): boolean {
  return !!plan?.configuredAt;
}

/**
 * Xodim shu ish uchun BIRLIK tarifi (m²/dona/kg) bilan haq oladimi.
 * Ish tariflari o'chirilgan («faqat asosiy maosh») xodimda xizmat tarifi
 * 0 bo'lishi normal — u ish uchun alohida olmaydi.
 */
export function earnsUnitRate(
  role: string | null | undefined,
  plan: { workRatesEnabled?: boolean | null } | null | undefined,
): boolean {
  return rolePayFor(role).unitLabor && plan?.workRatesEnabled !== false;
}

/**
 * Yangi buyurtmani bajara oladigan YAGONA rol. Olib kelishni faqat
 * haydovchi, joyida yuvishni faqat joyida yuvuvchi qiladi (sex
 * bosqichlarini esa rahbar ham bajara oladi — u yerda tiqilish yo'q).
 * `null` — maxsus xodim kerak emas (mijoz o'zi keltiradi).
 */
export function requiredStaffRoleForOrder(
  mode: OrderFulfillmentMode,
  pickupMode: OrderLogisticsMode,
): UserRole | null {
  if (mode === OrderFulfillmentMode.ON_SITE) return UserRole.ON_SITE_WASHER;
  if (pickupMode === OrderLogisticsMode.DRIVER) return UserRole.DRIVER;
  return null;
}

// ─── Matnlar ──────────────────────────────────────────────────────
// Har xabar NIMA yetishmasligini, QAYERDA tuzatilishini va NIMA uchun
// muhimligini aytadi — aks holda odam to'siqni xato deb o'ylaydi.

const PLAN_WHERE = '«Xodimlar» → xodim → «Ish haqi rejasi»';
const RATES_WHERE = '«Sozlamalar» → «Ish haqi tariflari» → «Xizmat stavkalari»';

export function payPlanMissingMessage(name: string, isSelf: boolean): string {
  return isSelf
    ? `Ish haqingiz hali sozlanmagan — rahbar ${PLAN_WHERE} da belgilasin. Usiz bajargan ishingiz uchun haq yozilmaydi.`
    : `«${name}» ning ish haqi hali sozlanmagan — ${PLAN_WHERE} da belgilang. Usiz uning ishi uchun haq yozilmaydi.`;
}

const RATE_SIDE: Record<WorkLogRole, string> = {
  [WorkLogRole.WASHER]: 'yuvish',
  [WorkLogRole.PACKAGER]: 'qadoqlash',
  [WorkLogRole.ON_SITE_WASHER]: 'joyida yuvish',
  [WorkLogRole.EXTRA]: 'qo‘shimcha ish',
};

export function workRateMissingMessage(
  serviceName: string,
  role: WorkLogRole,
  workerName: string,
): string {
  return `«${serviceName}» xizmatida ${RATE_SIDE[role]} tarifi belgilanmagan — ${RATES_WHERE} da kiriting yoki «${workerName}» ga shaxsiy tarif bering. Usiz bu ish uchun haq 0 bo'lib qoladi.`;
}

export function noPricedServiceMessage(mode: OrderFulfillmentMode): string {
  const where =
    mode === OrderFulfillmentMode.ON_SITE ? 'joyida yuvish' : 'sexda yuvish';
  return `${where} uchun narxi belgilangan faol xizmat yo'q — avval «Xizmatlar» sahifasida xizmat va narx qo'shing.`;
}

export function noStaffMessage(role: UserRole): string {
  return role === UserRole.ON_SITE_WASHER
    ? "Faol joyida yuvuvchi yo'q — bu buyurtmani bajaradigan odam yo'q. Avval «Xodimlar» da joyida yuvuvchi qo'shing."
    : "Faol haydovchi yo'q — buyumni olib keladigan odam yo'q. Avval «Xodimlar» da haydovchi qo'shing yoki «Mijoz o‘zi olib keladi» ni tanlang.";
}

// ─── Tayyorlik RO'YXATI (rahbar ekrani) ────────────────────────────
//
// RO'YXATGA FAQAT BAZADAN ANIQ KO'RINADIGAN NARSA KIRADI: xizmat bormi,
// reja saqlanganmi, telefon kiritilganmi. «Sozlangan» ni hech qanday tugma
// yoki belgi aniqlamaydi — uni ma'lumotning o'zi aytadi.
//
// Shuning uchun defaulti to'g'ri ishlaydigan sozlamalar (ish qoidalari,
// ish haqi umumiy sozlamalari, joylar, muddatlar) bu yerda YO'Q: ularda
// «sozlanmagan» degan holatning o'zi mavjud emas, default ham sozlama.
// Ular ilgari ro'yxatda turardi va yopish uchun avval «ko'rib chiqdim»
// tugmasi, keyin «saqlash bosildi» belgisi o'ylab topilgan edi —
// foydalanuvchi ikkalasini ham rad etdi va u haqli.
//
// Uch daraja:
// - `blocker`  — sozlanmasa tizim o'sha nuqtada TO'XTATADI (yuqoridagi
//   to'siqlar). Ro'yxat ularni oldindan ko'rsatadi.
// - `review`   — ish to'xtamaydi, lekin ma'lumot yetishmaydi.
// - `optional` — qo'shimcha imkoniyat; progressga kirmaydi.

export type ReadinessLevel = 'blocker' | 'review' | 'optional';

export const READINESS_KEYS = [
  'cashier',
  'services',
  'pay_plans',
  'service_rates',
  'profile',
  'opening_balance',
  'workshop_location',
  'drivers',
  'click',
  'customer_bot',
] as const;
export type ReadinessKey = (typeof READINESS_KEYS)[number];

export interface ReadinessItem {
  key: ReadinessKey;
  level: ReadinessLevel;
  done: boolean;
  /** Nima yetishmayapti — ismlar/nomlar (ekranda sanab o'tiladi). */
  missing: string[];
  /** Yetishmayotganlar soni (nomi ekranda chiqarilmaydiganlar uchun ham). */
  count: number;
}

export interface ReadinessInput {
  /** Narxli faol xizmatlarning qamrovi. */
  pricedServiceScopes: ServiceFulfillmentScope[];
  /** Korxona joyida yuvish bilan ishlaydimi (joyida yuvuvchi yoki xizmati bor). */
  onSiteInUse: boolean;
  /** Ish haqi rejasi tasdiqlanmagan faol xodimlar. */
  unconfiguredStaff: string[];
  /** Kimdir ish tarifi bilan ishlaydigan-u tarifi 0 bo'lgan xizmatlar. */
  servicesMissingRates: string[];
  activeDrivers: number;
  /** Faol kassirlar — pulni faqat kassir qabul qiladi (kassa-model.md, 0-qoida). */
  activeCashiers: number;
  profile: { customerPhone: string | null; address: string | null };
  /**
   * Boshlang'ich puli KIRITILMAGAN faol naqd kassalar (0 so'm ham
   * kiritilgan hisoblanadi — `money_places.opening_confirmed_at`). Har biri
   * KOD: `cash_drawer` (nomsiz «Asosiy kassa»), `owner_cash` (yagona rahbar
   * kassasi), `owner_cash:<ism>` (bir nechta rahbar bo'lsa), aks holda
   * kassaning o'z nomi — ekran qaysi kassa ekanini o'z tilida aytadi.
   */
  cashPlacesWithoutOpening: string[];
  /** Sex nuqtasi kiritilganmi (`attendance_rules.location` — yagona joy). */
  workshopLocation: boolean;
  clickEnabled: boolean;
  customerBot: boolean;
}

/** Qaysi ish tomonlarini bajaradi (menejer sexda ishlamaydi — faqat nazorat). */
export function workSidesForRole(
  role: string,
  extraJobs?: ('wash' | 'pack')[] | null,
): WorkLogRole[] {
  switch (role as UserRole) {
    case UserRole.WASHER:
    case UserRole.PACKAGER:
      return workshopSidesOf({ role, workshopExtraJobs: extraJobs }).map(
        (side) =>
          side === 'wash' ? WorkLogRole.WASHER : WorkLogRole.PACKAGER,
      );
    case UserRole.ON_SITE_WASHER:
      return [WorkLogRole.ON_SITE_WASHER];
    default:
      return [];
  }
}

/** Xizmat shu ish tomonida ishlatiladimi (sex ishi sex xizmatida). */
export function serviceUsedBySide(
  scope: ServiceFulfillmentScope,
  side: WorkLogRole,
): boolean {
  if (scope === ServiceFulfillmentScope.BOTH) return true;
  return side === WorkLogRole.ON_SITE_WASHER
    ? scope === ServiceFulfillmentScope.ON_SITE
    : scope === ServiceFulfillmentScope.WORKSHOP;
}

export function buildReadiness(input: ReadinessInput): ReadinessItem[] {
  const item = (
    key: ReadinessKey,
    level: ReadinessLevel,
    done: boolean,
    missing: string[] = [],
    count = missing.length,
  ): ReadinessItem => ({ key, level, done, missing, count });

  const covers = (mode: ServiceFulfillmentScope) =>
    input.pricedServiceScopes.some(
      (s) => s === mode || s === ServiceFulfillmentScope.BOTH,
    );
  const missingModes: string[] = [];
  if (!covers(ServiceFulfillmentScope.WORKSHOP)) missingModes.push('workshop');
  if (input.onSiteInUse && !covers(ServiceFulfillmentScope.ON_SITE)) {
    missingModes.push('on_site');
  }

  const profileMissing: string[] = [];
  if (!input.profile.customerPhone?.trim()) profileMissing.push('phone');
  if (!input.profile.address?.trim()) profileMissing.push('address');

  return [
    // KASSIR — TO'SIQ: pulni faqat kassir qabul qiladi (kassa-model.md,
    // 0-qoida). Kassirsiz korxonada haydovchi puli ham, ofisdagi to'lov ham
    // hech kimda qabul qilinmaydi — istisno ataylab yo'q.
    item('cashier', 'blocker', input.activeCashiers > 0),
    item('services', 'blocker', missingModes.length === 0, missingModes),
    item(
      'pay_plans',
      'blocker',
      input.unconfiguredStaff.length === 0,
      input.unconfiguredStaff,
    ),
    item(
      'service_rates',
      'blocker',
      input.servicesMissingRates.length === 0,
      input.servicesMissingRates,
    ),
    // Qaysi maydon yetishmasligi KOD bilan (`phone` / `address`) — «telefon
    // va manzil» deyish kiritilgan telefonni ham yo'qdek ko'rsatardi.
    item('profile', 'review', profileMissing.length === 0, profileMissing),
    item(
      'opening_balance',
      'review',
      input.cashPlacesWithoutOpening.length === 0,
      input.cashPlacesWithoutOpening,
    ),
    // Sex nuqtasi — IXTIYORIY: usiz ish to'xtamaydi, lekin reys taxmini,
    // mijozlar xaritasi va mijoz botidagi xarita sexni bilmaydi.
    item('workshop_location', 'optional', input.workshopLocation),
    // Haydovchi — IXTIYORIY: mijoz buyumni o'zi olib keladigan korxona
    // haydovchisiz ham to'liq ishlaydi. Majburiy bo'lsa bunday korxonada
    // band hech qachon yopilmasdi.
    item('drivers', 'optional', input.activeDrivers > 0),
    item('click', 'optional', input.clickEnabled),
    item('customer_bot', 'optional', input.customerBot),
  ];
}

/** Progress — ixtiyoriy bandlarsiz. */
export function readinessSummary(items: ReadinessItem[]) {
  const counted = items.filter((i) => i.level !== 'optional');
  return {
    total: counted.length,
    done: counted.filter((i) => i.done).length,
    blockersLeft: items.filter((i) => i.level === 'blocker' && !i.done).length,
  };
}
