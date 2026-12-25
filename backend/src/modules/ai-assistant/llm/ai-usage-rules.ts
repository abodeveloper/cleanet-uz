import { TALK_MODEL } from '../talk/talk-rules';
import { UserRole } from '../../../common/enums';

/**
 * AI sarfi chegaralari — HUKM sof funksiyada, sanoq `AiUsageService` da.
 *
 * O'lchov birligi — SAVOL: rahbar «token» ni bilmaydi. Pul chegarasi
 * (oylik $) sug'urta: savol uzun bo'lsa ham hisob kutilmaganda o'sib
 * ketmasin.
 *
 * Uch qavat (foydalanuvchi bilan kelishilgan, 2026-11-12):
 *  1. PLATFORMA (super admin): bir kishiga kunlik maksimum — HAMMAGA,
 *     rahbarga ham (narxi noma'lum model va o'z kalitida oylik $ ishlamaydi,
 *     faqat shu qoladi) va oylik $ (korxonaga alohida oshirilishi mumkin).
 *     «Xodimlar korxona bo'yicha kunlik jami» 2026-11-13 da OLIB TASHLANGAN:
 *     pulni oylik $, bitta odamni kunlik maksimum ushlaydi — uchinchi raqam
 *     faqat chalkashtirardi va 4 faol xodim bilan rahbardan boshqa hammani
 *     to'sardi.
 *  2. Oylik $ tugasa — XODIMLAR to'xtaydi, rahbar ishlayveradi (u eng ko'p
 *     foyda oladi, kunlik maksimum uni baribir chegaralaydi).
 *  3. ROL bo'yicha kunlik chegara — korxona rahbari sozlaydi
 *     (`companies.ai_role_limits`), platforma maksimumidan oshmaydi.
 *     Rahbar rol chegarasiga bo'ysunmaydi. Ilgari hammaga bir xil 30 edi:
 *     rahbarga kam, haydovchiga ma'nosiz, 4 ta faol xodim esa korxonaning
 *     kunlik 100 tasini tugatib rahbarni to'sib qo'yardi.
 *
 * Platforma raqamlarida 0 — cheklanmagan. Rol chegarasida 0 — shu rolga AI
 * YO'Q (rahbar ataylab o'chirgan).
 */
export type AiLimits = {
  /** Bir kishiga kunlik maksimum — rahbarga ham. */
  dailyUser: number;
  monthlyCompanyUsd: number;
};

export const DEFAULT_AI_LIMITS: AiLimits = {
  dailyUser: 30,
  monthlyCompanyUsd: 5,
};

/** Rol chegarasi sozlanadigan rollar — rahbar va super admin yo'q. */
export const AI_LIMITED_ROLES = [
  UserRole.MANAGER,
  UserRole.OPERATOR,
  UserRole.CASHIER,
  UserRole.DRIVER,
  UserRole.WASHER,
  UserRole.PACKAGER,
  UserRole.ON_SITE_WASHER,
] as const;
export type AiLimitedRole = (typeof AI_LIMITED_ROLES)[number];

/** Defaultlar: tahlil savoli beradiganlarga ko'proq, sex va yo'ldagilarga kam. */
export const DEFAULT_AI_ROLE_LIMITS: Record<AiLimitedRole, number> = {
  [UserRole.MANAGER]: 30,
  [UserRole.OPERATOR]: 15,
  [UserRole.CASHIER]: 15,
  [UserRole.DRIVER]: 5,
  [UserRole.WASHER]: 5,
  [UserRole.PACKAGER]: 5,
  [UserRole.ON_SITE_WASHER]: 5,
};

/** Rol chegarasining yuqori qiymati (forma va tozalash uchun). */
export const AI_ROLE_LIMIT_MAX = 500;

/** 80% da rahbarga ogohlantirish. */
export const AI_BUDGET_WARN_SHARE = 0.8;

export function isAiLimitedRole(role: string): role is AiLimitedRole {
  return (AI_LIMITED_ROLES as readonly string[]).includes(role);
}

/**
 * Korxona saqlagan qiymatni tozalaydi: faqat FARQ qiladigan rollar qoladi
 * («kalit yo'q = default» — default yaxshilansa tegilmaganlar yangilanadi).
 */
export function sanitizeAiRoleLimits(
  raw: unknown,
): Partial<Record<AiLimitedRole, number>> {
  const out: Partial<Record<AiLimitedRole, number>> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [role, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!isAiLimitedRole(role)) continue;
    const n = Math.round(Number(value));
    if (!Number.isFinite(n) || n < 0) continue;
    const v = Math.min(n, AI_ROLE_LIMIT_MAX);
    if (v !== DEFAULT_AI_ROLE_LIMITS[role]) out[role] = v;
  }
  return out;
}

/** Hamma rol uchun amaldagi (saqlangan yoki default) qiymat. */
export function resolveAiRoleLimits(
  raw: unknown,
): Record<AiLimitedRole, number> {
  return { ...DEFAULT_AI_ROLE_LIMITS, ...sanitizeAiRoleLimits(raw) };
}

/**
 * Bitta odamning kunlik chegarasi: rahbarda — platforma maksimumi; xodimda —
 * rol chegarasi, platforma maksimumidan oshmaydi. `null` — cheklanmagan,
 * 0 — shu rolga AI yo'q.
 */
export function personDailyLimit(
  role: string,
  roleLimits: Record<AiLimitedRole, number>,
  platformDailyUser: number,
): number | null {
  const ceiling = platformDailyUser > 0 ? platformDailyUser : null;
  if (!isAiLimitedRole(role)) return ceiling;
  const own = roleLimits[role];
  if (own <= 0) return 0;
  return ceiling == null ? own : Math.min(own, ceiling);
}

/**
 * Kunlik chegarani KIM qo'ygan: `role` — rahbar lavozim bo'yicha (u
 * oshira oladi), `platform` — Cleanet tarifidagi bir kishiga maksimum
 * (rahbar oshira olmaydi). Xabar shunga qarab «rahbaringizga ayting» yoki
 * «Cleanet bilan bog'laning» deydi.
 */
export function personDailyScope(
  role: string,
  roleLimits: Record<AiLimitedRole, number>,
  platformDailyUser: number,
): 'role' | 'platform' | null {
  const limit = personDailyLimit(role, roleLimits, platformDailyUser);
  if (limit == null) return null;
  if (!isAiLimitedRole(role)) return 'platform';
  const own = roleLimits[role];
  return own <= 0 ||
    own <= (platformDailyUser > 0 ? platformDailyUser : Infinity)
    ? 'role'
    : 'platform';
}

export type AiUsageSnapshot = {
  /** Shu odamning bugungi savollari. */
  userToday: number;
  /** Narxi noma'lum chaqiruvlar kirmaydi. */
  companyMonthUsd: number;
};

export type AiLimitBlock = 'role_off' | 'user_daily' | 'company_monthly';

export type AiLimitInput = {
  isOwner: boolean;
  /** `personDailyLimit` natijasi. */
  personDaily: number | null;
  /** Amaldagi oylik $ (0 — cheklanmagan: o'z kaliti yoki super admin). */
  monthlyUsd: number;
};

export function aiLimitBlock(
  input: AiLimitInput,
  usage: AiUsageSnapshot,
): AiLimitBlock | null {
  if (input.personDaily === 0) return 'role_off';
  if (input.personDaily != null && usage.userToday >= input.personDaily) {
    return 'user_daily';
  }
  // Tugagan oylik hisob rahbarni to'smaydi.
  if (input.isOwner) return null;
  if (input.monthlyUsd > 0 && usage.companyMonthUsd >= input.monthlyUsd) {
    return 'company_monthly';
  }
  return null;
}

/**
 * Chegara tugaganda MODELSIZ buyruq (buyurtma ochish, chiqim) davom etadimi.
 * Kunlik savol va oylik hisob — PUL uchun, modelsiz buyruq esa pul sarflamaydi:
 * operator 15 savolidan keyin boshlagan buyurtmasini yarmida qoldirmasin.
 * `role_off` boshqa: rahbar bu lavozimga AI ni umuman bermagan.
 */
export const worksWithoutModel = (reason: unknown): boolean =>
  reason === 'user_daily' || reason === 'company_monthly';

/** Oylik hisobning ishlatilgan ulushi (0..∞); hisob yo'q bo'lsa `null`. */
export function aiBudgetShare(
  monthUsd: number,
  monthlyUsd: number,
): number | null {
  if (!(monthlyUsd > 0)) return null;
  return monthUsd / monthlyUsd;
}

/**
 * Shu sarf bilan qaysi chegara KESIB o'tildi — ogohlantirish bir marta
 * ketsin. `before` → `after` oralig'ida 80% yoki 100% ga yetilgan bo'lsa.
 */
export function aiBudgetCrossed(
  beforeUsd: number,
  afterUsd: number,
  monthlyUsd: number,
): 'warn' | 'exhausted' | null {
  if (!(monthlyUsd > 0)) return null;
  if (beforeUsd < monthlyUsd && afterUsd >= monthlyUsd) return 'exhausted';
  const warn = monthlyUsd * AI_BUDGET_WARN_SHARE;
  if (beforeUsd < warn && afterUsd >= warn) return 'warn';
  return null;
}

/** Foydalanuvchiga aytiladigan sabab — nima bo'lgani va qachon ochilishi. */
export const AI_LIMIT_MESSAGES: Record<AiLimitBlock, string> = {
  role_off:
    'Korxonangizda sizning lavozimingiz uchun AI yordamchi yoqilmagan. Rahbaringizga murojaat qiling.',
  user_daily:
    'Bugungi savollaringiz chegarasiga yetdingiz. Ertaga yana so‘rashingiz mumkin.',
  company_monthly:
    'Korxonangizning shu oydagi AI hisobi tugadi. Keyingi oy yana ishlaydi — rahbaringizga ayting.',
};

/**
 * Tizim chaqiruvlari (haftalik xulosa) uchun `ai_usage_days.user_id`.
 * Ustunda FK yo'q va qator `questions = 0` bilan yoziladi — savol
 * chegarasiga kirmaydi, faqat pul (oylik $) hisobiga.
 */
export const AI_SYSTEM_USER_ID = '00000000-0000-0000-0000-000000000000';

/**
 * Mijoz botidagi AI savollari (`modules/customer-bot-ai`) — xodim emas,
 * shuning uchun lavozim chegarasiga kirmaydi va xodimlar ro'yxatida
 * chiqmaydi; rahbarga alohida «Mijoz boti» qatori. Pul — oylik $ hisobida.
 */
export const AI_CUSTOMER_BOT_USER_ID = '00000000-0000-0000-0000-000000000001';

const PROVIDER_NAME: Record<string, string> = {
  gemini: 'Gemini',
  anthropic: 'Claude',
  deepinfra: 'DeepInfra',
};

/**
 * Cleanet AI kaliti rad etilganda super adminga matn (Telegram/push ham
 * shu). Kim to'xtadi va qayerda tuzatiladi — aniq; texnik xato matni yo'q.
 */
export function platformKeyFailureText(
  provider: string,
  model: string,
  reason: 'auth' | 'quota' | 'model',
  balance = false,
): { title: string; body: string } {
  const name = PROVIDER_NAME[provider] ?? provider;
  const stopped =
    'Cleanet kalitidagi korxonalarda AI yordamchi, mijoz boti va Instagram AI javoblari ishlamayapti.';
  if (reason === 'auth') {
    return {
      title: `Cleanet AI kaliti ishlamayapti — ${name}`,
      body: `${name} kalitni rad etdi: u noto‘g‘ri yoki o‘chirilgan. ${stopped} Yangi kalitni «Sozlamalar → AI» da kiriting.`,
    };
  }
  if (balance) {
    return {
      title: `${name} hisobida pul tugadi`,
      body: `${name} hisobida mablag‘ qolmagan. ${stopped} Hisob to‘ldirilmaguncha o‘zi tiklanmaydi: ${name} saytida hisobni to‘ldiring.`,
    };
  }
  // Suhbat modeli alohida chegarada: yozma AI ishlayveradi (2026-12-25 da
  // «AI yordamchi javob bermaydi» deb yolg'on xabar ketgan).
  if (reason === 'quota' && model === TALK_MODEL) {
    return {
      title: 'Ovozli suhbat chegarasi tugadi',
      body: 'Google ovozli suhbatlar sonini chekladi: bepul tarifda butun platformaga kuniga 20 ta. Yozma AI yordamchi va botlar ishlayapti. Chegarani olish uchun Google AI Studio da shu kalit loyihasiga to‘lov (billing) ulang.',
    };
  }
  if (reason === 'quota') {
    // Bepul tarifda daqiqalik 429 ham shu yerga tushadi — «to'xtadi» deb
    // qat'iy aytilmaydi, takrorlansa nima qilish kerakligi aytiladi.
    return {
      title: `Cleanet AI limitga urildi — ${name}`,
      body: `${name} so‘rovni limit sababli rad etdi: kvota yoki to‘lov tugagan, yoki bepul tarifning daqiqalik limiti (u bir necha daqiqada o‘zi tiklanadi). Shu paytda Cleanet kalitidagi korxonalarda AI yordamchi, mijoz boti va Instagram AI javob bermaydi. Takrorlansa — provayder hisobini to‘ldiring yoki tarifni oshiring.`,
    };
  }
  return {
    title: `Cleanet AI modeli topilmadi — ${name}`,
    body: `${name} «${model}» modelini topmadi. ${stopped} Model nomini «Sozlamalar → AI» da tuzating.`,
  };
}
