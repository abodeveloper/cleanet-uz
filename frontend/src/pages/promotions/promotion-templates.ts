import type { PromotionChannel, PromotionKind, PromotionRewardType } from '@/modules/promotions';

/**
 * «Tayyor aksiyalar» — «Yangi aksiya» shu kartalardan boshlanadi (rahbar
 * 2026-12-02: «har doim hammasini kiritish kerakmi?»). Karta formani
 * raqamlari bilan to'ldiradi, rahbar faqat summani o'zgartiradi.
 *
 * Faqat ekran: yangi tur, jadval yoki migratsiya yo'q — har karta mavjud
 * uch turdan biri (`code`/`channel`/`referral`). Rejected: alohida
 * «Shablonlar» bo'limi (SMS'da u Eskiz moderatsiyasi uchun bor, bu yerda
 * ikkinchi ekran chalkashlikni ko'paytirardi) va «ro'yxatdan o'tgani uchun
 * bonus» (buyurtmasiz ball — 3-bosqich, pul modeliga tegadi).
 */
export const PROMOTION_TEMPLATE_IDS = ['firstOrder', 'referral', 'welcomeCode', 'seasonal', 'comeback', 'custom'] as const;
export type PromotionTemplateId = (typeof PROMOTION_TEMPLATE_IDS)[number];

/** Kim uchun — kartadagi kichik yorliq. */
export type PromotionAudience = 'new' | 'all' | 'old';

/** Muddat tugmalari — kunda; `none` — muddatsiz, `custom` — sana tanlanadi. */
export const PROMOTION_DURATIONS = { week: 7, twoWeeks: 14, month: 30, threeMonths: 90 } as const;
export type PromotionDuration = keyof typeof PROMOTION_DURATIONS | 'none' | 'custom';

export type PromotionDraft = {
  kind: PromotionKind;
  code: string;
  channels: PromotionChannel[];
  rewardType: PromotionRewardType;
  rewardValue: string;
  maxDiscount: string;
  minOrderAmount: string;
  newCustomersOnly: boolean;
  duration: PromotionDuration;
  totalLimit: string;
  perCustomerLimit: string;
  referrerRewardAmount: string;
  referrerValidDays: string;
};

export const EMPTY_DRAFT: PromotionDraft = {
  kind: 'code',
  code: '',
  channels: ['bot', 'app'],
  rewardType: 'percent',
  rewardValue: '',
  maxDiscount: '',
  minOrderAmount: '',
  newCustomersOnly: false,
  duration: 'none',
  totalLimit: '',
  perCustomerLimit: '1',
  referrerRewardAmount: '',
  referrerValidDays: '90',
};

export type PromotionTemplate = {
  id: PromotionTemplateId;
  audience: PromotionAudience | null;
  draft: PromotionDraft;
};

/** Toshkent oyi bo'yicha fasl — mavsumiy aksiya nomi va kodi shundan. */
export type Season = 'winter' | 'spring' | 'summer' | 'autumn';
export function seasonOf(now: Date): Season {
  const month = new Date(now.getTime() + 5 * 3_600_000).getUTCMonth(); // 0–11
  if (month === 11 || month <= 1) return 'winter';
  if (month <= 4) return 'spring';
  if (month <= 7) return 'summer';
  return 'autumn';
}
const SEASON_CODE: Record<Season, string> = { winter: 'QISH20', spring: 'BAHOR20', summer: 'YOZ20', autumn: 'KUZ20' };

export function promotionTemplates(now: Date): PromotionTemplate[] {
  const d = EMPTY_DRAFT;
  return [
    {
      id: 'firstOrder',
      audience: 'new',
      draft: { ...d, kind: 'channel', rewardType: 'amount', rewardValue: '20000' },
    },
    {
      id: 'referral',
      audience: 'new',
      draft: {
        ...d,
        kind: 'referral',
        rewardType: 'amount',
        rewardValue: '20000',
        referrerRewardAmount: '30000',
        perCustomerLimit: '',
      },
    },
    {
      id: 'welcomeCode',
      audience: 'new',
      draft: { ...d, code: 'SALOM15', rewardValue: '15', maxDiscount: '50000', newCustomersOnly: true },
    },
    {
      id: 'seasonal',
      audience: 'all',
      draft: { ...d, code: SEASON_CODE[seasonOf(now)], rewardValue: '20', maxDiscount: '100000', duration: 'month' },
    },
    {
      id: 'comeback',
      audience: 'old',
      draft: { ...d, code: 'QAYTING15', rewardValue: '15', maxDiscount: '50000', duration: 'twoWeeks' },
    },
    { id: 'custom', audience: null, draft: d },
  ];
}

/**
 * Kod band bo'lsa (o'tgan yilgi BAHOR20) — oxiriga raqam: BAHOR20-2. Server
 * baribir rad etadi, lekin rahbar shablonni bosib darhol xato ko'rmasin.
 */
export function freeCode(code: string, taken: Iterable<string>): string {
  if (!code) return code;
  const used = new Set([...taken].map((c) => c.toUpperCase()));
  if (!used.has(code)) return code;
  for (let i = 2; ; i += 1) if (!used.has(`${code}-${i}`)) return `${code}-${i}`;
}

/** Muddat tugmasi → oxirgi kun (Toshkent kalendar kuni, shu kun ham kiradi). */
export function durationEndKey(duration: PromotionDuration, now: Date): string | null {
  if (duration === 'none' || duration === 'custom') return null;
  const end = new Date(now.getTime() + 5 * 3_600_000 + (PROMOTION_DURATIONS[duration] - 1) * 86_400_000);
  return end.toISOString().slice(0, 10);
}

/** Tez tanlash summalari / foizlari — «Boshqa» qo'lda kiritishni ochadi. */
export const AMOUNT_PRESETS = [10_000, 20_000, 30_000, 50_000];
export const PERCENT_PRESETS = [10, 15, 20, 30];

/**
 * Faqat bitta kanal tanlangan bo'lsa matn ham shuni aytadi — ilgari «bot yoki
 * ilova» deb yozilardi, faqat bot belgilangan aksiyada ham.
 */
export function channelKey<K extends string>(base: K, channels: PromotionChannel[] | null) {
  if (channels?.length === 1) return `${base}${channels[0] === 'bot' ? 'Bot' : 'App'}` as const;
  return base;
}
