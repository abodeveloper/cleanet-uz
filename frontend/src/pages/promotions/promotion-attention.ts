import type { Promotion } from '@/modules/promotions';

/**
 * «E'tibor bering» — «Aksiyalar» tepasidagi ISH ro'yxati (rahbar 2026-12-03
 * chizmani ma'qulladi). Har band — bitta aksiya va bitta tugma. Rejected:
 * faqat xulosa jumlasi («14 ta buyurtma…») — rahbar nima qilishni bilmaydi.
 *
 * Faqat ko'rsatish: aksiyaga hech narsa yozilmaydi, server qoidasi o'zgarmaydi.
 */
export type PromotionAttention =
  | { kind: 'ending'; promotion: Promotion; daysLeft: number }
  | { kind: 'limitNear'; promotion: Promotion; left: number }
  | { kind: 'unused'; promotion: Promotion; weeks: number; never: boolean };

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

export function promotionAttention(promotions: Promotion[], now: Date): PromotionAttention[] {
  const ending: PromotionAttention[] = [];
  const limit: PromotionAttention[] = [];
  const unused: PromotionAttention[] = [];
  const today = Date.parse(tashkentDay(now));

  for (const p of promotions) {
    if (p.status !== 'active') continue;

    if (p.endsAt) {
      const daysLeft = Math.round((Date.parse(tashkentDay(new Date(p.endsAt))) - today) / DAY);
      if (daysLeft >= 0 && daysLeft <= ENDING_SOON_DAYS) ending.push({ kind: 'ending', promotion: p, daysLeft });
    }

    if (p.totalLimit) {
      const used = p.stats.used ?? p.stats.orders;
      if (used / p.totalLimit >= LIMIT_NEAR_SHARE) {
        limit.push({ kind: 'limitNear', promotion: p, left: Math.max(p.totalLimit - used, 0) });
      }
    }

    // Faqat kod: bonus va tavsiya mijozga o'zi ko'rinadi — ularda «kodni
    // bilmayapti» degan sabab yo'q.
    if (p.kind === 'code') {
      const opened = Math.max(Date.parse(p.createdAt), p.startsAt ? Date.parse(p.startsAt) : 0);
      const since = p.stats.lastUsedAt ? Date.parse(p.stats.lastUsedAt) : opened;
      const days = Math.floor((now.getTime() - since) / DAY);
      if (days >= UNUSED_DAYS) {
        unused.push({ kind: 'unused', promotion: p, weeks: Math.floor(days / 7), never: !p.stats.lastUsedAt });
      }
    }
  }
  // Muddatli ish birinchi: tugayotgan aksiya ertaga yo'qoladi, ishlatilmagani kutadi.
  return [...ending, ...limit, ...unused];
}
