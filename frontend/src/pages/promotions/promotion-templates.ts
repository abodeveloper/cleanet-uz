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

/** Muddat tugmalari — kun va oyda; `none` — muddatsiz, `custom` — sana tanlanadi. */
export const PROMOTION_DURATIONS = {
  week: { days: 7, months: 0 },
  twoWeeks: { days: 14, months: 0 },
  month: { days: 0, months: 1 },
  threeMonths: { days: 0, months: 3 },
} as const;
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

/** Server bilan bir qoida: lotin harf, raqam, «-» yoki «_», 3–32 belgi. */
export const PROMO_CODE_RE = /^[A-Za-z0-9_-]{3,32}$/;

/**
 * Band kod uchun o'qilishi oson takliflar: QISH20 → QISH2026, QISH2027
 * (rahbar 2026-12-03 chizmani ma'qulladi). Koddagi son chegirma foizi bo'lsa u
 * o'zgartirilmaydi: 20% li aksiyaga QISH25 taklif qilinsa mijoz 25% kutardi. Rejected: oxiriga «-2» qo'shish
 * (QISH20-2) — mijozga aytish va SMS'da yozish noqulay, xato kiritiladi.
 */
export function codeSuggestions(code: string, taken: Iterable<string>, now: Date, percent: number | null = null, count = 2): string[] {
  const used = new Set([...taken].map((c) => c.toUpperCase()));
  const up = code.trim().toUpperCase();
  const m = up.match(/^(.*?)(\d+)$/);
  const base = (m ? m[1] : up).replace(/[-_]+$/, '');
  const n = m ? Number(m[2]) : null;
  const year = new Date(now.getTime() + 5 * 3_600_000).getUTCFullYear();
  const step = n != null && n !== percent;
  const candidates = [
    step ? `${base}${n + 5}` : null,
    `${base}${year}`,
    step ? `${base}${n + 10}` : null,
    // «SALOM26» ham 26% bo'lib o'qiladi — faqat kodda foiz bo'lmaganda.
    percent == null ? `${base}${String(year).slice(2)}` : null,
    `${base}${year + 1}`,
  ];
  const out: string[] = [];
  for (const c of candidates) {
    if (c && c !== up && PROMO_CODE_RE.test(c) && !used.has(c) && !out.includes(c)) out.push(c);
    if (out.length === count) break;
  }
  return out;
}

/**
 * Kod oxiridagi son foizga o'xshaydi-yu, chegirmaga mos emas: «SALOM15», lekin
 * 20%. Yil (4 xona) va so'mli chegirma tekshirilmaydi. Faqat ogohlantirish.
 */
export function codePercentMismatch(code: string, rewardType: PromotionRewardType, rewardValue: string): number | null {
  const m = code.trim().match(/\D(\d{1,2})$/);
  const value = Number(rewardValue);
  if (!m || rewardType !== 'percent' || !(value > 0)) return null;
  const n = Number(m[1]);
  return n >= 5 && n !== value ? n : null;
}

/**
 * Muddat tugmasi → oxirgi kun (Toshkent kalendar kuni, shu kun ham kiradi).
 * `startKey` — kelajakdagi boshlanish kuni: «1 hafta» o'shandan sanaladi, aks
 * holda aksiya boshlanmasdan tugab qolardi. «1 oy» — KALENDAR oyi (24-dekabr →
 * 23-yanvar): 30 kun deb sanalsa 22-yanvarda tugardi.
 */
export function durationEndKey(duration: PromotionDuration, now: Date, startKey = ''): string | null {
  if (duration === 'none' || duration === 'custom') return null;
  const today = new Date(now.getTime() + 5 * 3_600_000).toISOString().slice(0, 10);
  const from = Date.parse(startKey > today ? startKey : today);
  const { days, months } = PROMOTION_DURATIONS[duration];
  const start = new Date(from);
  if (months) {
    const day = start.getUTCDate();
    start.setUTCDate(1);
    start.setUTCMonth(start.getUTCMonth() + months);
    // 31-yanvar + 1 oy → fevral oxiri (mart emas).
    const last = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0)).getUTCDate();
    start.setUTCDate(Math.min(day, last));
  }
  return new Date(start.getTime() + (days - 1) * 86_400_000).toISOString().slice(0, 10);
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

/**
 * «Eng ko'p xarajat» — aksiya ko'pi bilan qancha chegirma beradi: bitta
 * buyurtmaga eng ko'pi × jami limit (tavsiyada taklif qilganning mukofoti
 * ham qo'shiladi). Limit yoki foizning chegarasi yo'q bo'lsa — `null`
 * («chegarasiz»): rahbar buni ochishdan OLDIN ko'rsin (2026-12-03).
 */
export function promotionMaxSpend(d: {
  kind: PromotionKind;
  rewardType: PromotionRewardType;
  rewardValue: string;
  maxDiscount: string;
  totalLimit: string;
  referrerRewardAmount: string;
}): number | null {
  const value = Number(d.rewardValue) || 0;
  let perOrder = d.rewardType === 'amount' ? value : Number(d.maxDiscount) || null;
  if (perOrder == null || !(value > 0)) return null;
  if (d.kind === 'referral') perOrder += Number(d.referrerRewardAmount) || 0;
  const limit = Number(d.totalLimit) || null;
  return limit ? perOrder * limit : null;
}
