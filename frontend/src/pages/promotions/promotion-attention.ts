import type { Promotion } from '@/modules/promotions';

/**
 * Aksiya kartasidagi ogohlantirish. BITTA aksiyaga bitta: sabablar bir gapda,
 * tugma ham bitta (rahbar kupon kartalarni tanladi, 2026-12-24). Ilgari alohida
 * «E'tibor bering» ro'yxati edi — muddati va limiti tugayotgan aksiya unda ikki
 * marta chiqardi.
 *
 * Faqat ko'rsatish: aksiyaga hech narsa yozilmaydi, server qoidasi o'zgarmaydi.
 */
export type PromotionWarning = {
  /** Necha kundan keyin tugaydi (0 — bugun). */
  endsInDays: number | null;
  /** Limitga nechta buyurtma qoldi. */
  limitLeft: number | null;
  /** Kodni shuncha haftadan beri hech kim ishlatmagan. */
  unused: { weeks: number; never: boolean } | null;
};

const DAY = 86_400_000;
/** Shuncha kun ichida tugasa — «Uzaytirish». */
export const ENDING_SOON_DAYS = 3;
/**
 * Kodli aksiya shuncha kun ishlatilmasa — «kodni mijozlar bilmayapti».
 * 2 hafta: 1 haftada SMS/e'lon hali tarqalmagan bo'lishi mumkin.
 */
export const UNUSED_DAYS = 14;
/** Limitning shuncha qismi band bo'lsa — «Limitni oshirish». */
export const LIMIT_NEAR_SHARE = 0.8;

/** Toshkent kalendar kuni (YYYY-MM-DD) — «ertaga tugaydi» soat emas, kun. */
const tashkentDay = (d: Date) => new Date(d.getTime() + 5 * 3_600_000).toISOString().slice(0, 10);

/** Limitni band qilgani (eski server javobida `used` bo'lmasligi mumkin). */
export const limitUsed = (p: Promotion) => p.stats.used ?? p.stats.orders;

export function isLimitNear(p: Promotion): boolean {
  return !!p.totalLimit && limitUsed(p) / p.totalLimit >= LIMIT_NEAR_SHARE;
}

export function promotionWarning(p: Promotion, now: Date): PromotionWarning | null {
  if (p.status !== 'active') return null;
  const w: PromotionWarning = { endsInDays: null, limitLeft: null, unused: null };

  if (p.endsAt) {
    const days = Math.round((Date.parse(tashkentDay(new Date(p.endsAt))) - Date.parse(tashkentDay(now))) / DAY);
    if (days >= 0 && days <= ENDING_SOON_DAYS) w.endsInDays = days;
  }

  if (p.totalLimit && isLimitNear(p)) w.limitLeft = Math.max(p.totalLimit - limitUsed(p), 0);

  // Faqat kod: bonus va tavsiya mijozga o'zi ko'rinadi — ularda «kodni
  // bilmayapti» degan sabab yo'q.
  if (p.kind === 'code') {
    const opened = Math.max(Date.parse(p.createdAt), p.startsAt ? Date.parse(p.startsAt) : 0);
    const since = p.stats.lastUsedAt ? Date.parse(p.stats.lastUsedAt) : opened;
    const days = Math.floor((now.getTime() - since) / DAY);
    if (days >= UNUSED_DAYS) w.unused = { weeks: Math.floor(days / 7), never: !p.stats.lastUsedAt };
  }
  return w.endsInDays != null || w.limitLeft != null || w.unused ? w : null;
}

/** Kartalar tartibi: ish talab qilgani oldin, boshlanmagani oxirida. */
export function sortLivePromotions(list: Promotion[], now: Date): Promotion[] {
  const rank = (p: Promotion) => {
    const w = promotionWarning(p, now);
    if (w?.endsInDays != null || w?.limitLeft != null) return 0;
    if (w) return 1;
    return p.status === 'scheduled' ? 3 : 2;
  };
  return [...list].sort((a, b) => rank(a) - rank(b));
}
