/**
 * AI sarfi chegaralari — HUKM sof funksiyada, sanoq `AiUsageService` da.
 *
 * O'lchov birligi — SAVOL: rahbar «token» ni bilmaydi. Pul chegarasi
 * (oylik $) sug'urta: savol uzun bo'lsa ham hisob kutilmaganda o'sib
 * ketmasin. 0 — cheklanmagan.
 */
export type AiLimits = {
  dailyCompany: number;
  dailyUser: number;
  monthlyCompanyUsd: number;
};

export const DEFAULT_AI_LIMITS: AiLimits = {
  dailyCompany: 100,
  dailyUser: 30,
  monthlyCompanyUsd: 5,
};

export type AiUsageSnapshot = {
  companyToday: number;
  userToday: number;
  /** Narxi noma'lum chaqiruvlar kirmaydi. */
  companyMonthUsd: number;
};

export type AiLimitBlock = 'user_daily' | 'company_daily' | 'company_monthly';

export function aiLimitBlock(
  limits: AiLimits,
  usage: AiUsageSnapshot,
): AiLimitBlock | null {
  if (limits.dailyUser > 0 && usage.userToday >= limits.dailyUser) {
    return 'user_daily';
  }
  if (limits.dailyCompany > 0 && usage.companyToday >= limits.dailyCompany) {
    return 'company_daily';
  }
  if (
    limits.monthlyCompanyUsd > 0 &&
    usage.companyMonthUsd >= limits.monthlyCompanyUsd
  ) {
    return 'company_monthly';
  }
  return null;
}

/** Foydalanuvchiga aytiladigan sabab — nima bo'lgani va qachon ochilishi. */
export const AI_LIMIT_MESSAGES: Record<AiLimitBlock, string> = {
  user_daily:
    'Bugungi savollaringiz chegarasiga yetdingiz. Ertaga yana so‘rashingiz mumkin.',
  company_daily:
    'Korxonangizning bugungi AI savollari chegarasi tugadi. Ertaga yana ishlaydi.',
  company_monthly:
    'Korxonangizning shu oydagi AI chegarasi tugadi. Keyingi oy yana ishlaydi yoki Cleanet bilan bog‘laning.',
};
