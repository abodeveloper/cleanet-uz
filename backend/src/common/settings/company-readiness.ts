import {
  OrderFulfillmentMode,
  OrderLogisticsMode,
  ServiceFulfillmentScope,
  UserRole,
  WorkLogRole,
} from '../enums';
import { rolePayFor } from './role-pay';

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
  return role !== UserRole.COMPANY_ADMIN && role !== UserRole.SUPER_ADMIN;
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
// Uch daraja:
// - `blocker`  — sozlanmasa tizim o'sha nuqtada TO'XTATADI (yuqoridagi
//   to'siqlar). Ro'yxat ularni oldindan ko'rsatadi, to'siqqa urilishni
//   kutmasdan.
// - `review`   — defaulti ishlaydi, lekin korxona bir marta ko'rib
//   chiqishi kerak. «Ko'rib chiqdim» belgisi bilan yopiladi
//   (`companies.setup_reviewed`).
// - `optional` — qo'shimcha imkoniyat; progressga kirmaydi.

export type ReadinessLevel = 'blocker' | 'review' | 'optional';

export const READINESS_KEYS = [
  'services',
  'pay_plans',
  'service_rates',
  'drivers',
  'profile',
  'opening_balance',
  'work_rules',
  'payroll_settings',
  'click',
  'customer_bot',
] as const;
export type ReadinessKey = (typeof READINESS_KEYS)[number];

/** «Ko'rib chiqdim» bilan yopiladigan bandlar — server faqat shularni qabul qiladi. */
export const READINESS_REVIEWABLE: readonly ReadinessKey[] = [
  'drivers',
  'profile',
  'opening_balance',
  'work_rules',
  'payroll_settings',
];

export interface ReadinessItem {
  key: ReadinessKey;
  level: ReadinessLevel;
  done: boolean;
  /** `done` faqat «ko'rib chiqdim» belgisidan kelgan bo'lsa. */
  reviewed: boolean;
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
  profile: { customerPhone: string | null; address: string | null };
  /**
   * Boshlang'ich qoldig'i kiritilmagan faol naqd kassalar soni (nomi
   * frontendda tarjima bilan chiqadi — `moneyPlaceLabel`).
   */
  cashPlacesWithoutOpening: number;
  clickEnabled: boolean;
  customerBot: boolean;
  reviewed: Record<string, unknown>;
}

/** Qaysi ish tomonlarini bajaradi (menejer sexda yuvadi ham, qadoqlaydi ham). */
export function workSidesForRole(role: string): WorkLogRole[] {
  switch (role as UserRole) {
    case UserRole.WASHER:
      return [WorkLogRole.WASHER];
    case UserRole.PACKAGER:
      return [WorkLogRole.PACKAGER];
    case UserRole.ON_SITE_WASHER:
      return [WorkLogRole.ON_SITE_WASHER];
    case UserRole.MANAGER:
      return [WorkLogRole.WASHER, WorkLogRole.PACKAGER];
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
  const isReviewed = (key: ReadinessKey) => !!input.reviewed?.[key];
  const item = (
    key: ReadinessKey,
    level: ReadinessLevel,
    satisfied: boolean,
    missing: string[] = [],
    count = missing.length,
  ): ReadinessItem => {
    const reviewed =
      !satisfied && READINESS_REVIEWABLE.includes(key) && isReviewed(key);
    return {
      key,
      level,
      done: satisfied || reviewed,
      reviewed,
      missing,
      count,
    };
  };

  const covers = (mode: ServiceFulfillmentScope) =>
    input.pricedServiceScopes.some(
      (s) => s === mode || s === ServiceFulfillmentScope.BOTH,
    );
  const missingModes: string[] = [];
  if (!covers(ServiceFulfillmentScope.WORKSHOP)) missingModes.push('workshop');
  if (input.onSiteInUse && !covers(ServiceFulfillmentScope.ON_SITE)) {
    missingModes.push('on_site');
  }

  return [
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
    item('drivers', 'review', input.activeDrivers > 0),
    item(
      'profile',
      'review',
      !!input.profile.customerPhone?.trim() && !!input.profile.address?.trim(),
    ),
    item(
      'opening_balance',
      'review',
      input.cashPlacesWithoutOpening === 0,
      [],
      input.cashPlacesWithoutOpening,
    ),
    item('work_rules', 'review', false),
    item('payroll_settings', 'review', false),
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
