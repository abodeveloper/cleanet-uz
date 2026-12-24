const PERCENT = /(^|[^\d.,])([1-9]\d?)\s?(?:%|foiz|фоиз|процент|percent)/i;
const DISCOUNT = /[cç]h?egirma|чегирма|arzon|арзон|skidka|скидк|discount|\boff\b/i;

/**
 * Aksiya stikeri («−20%») — faqat matn CHEGIRMA haqida gapirsa. Ilgari har
 * qanday foiz olinardi: «100% toza qaytadi» da «−00%», «50% paxta» da «−50%»
 * chiqardi (2026-12-24). Foiz va «chegirma» bitta gapda bo'lishi kerak.
 */
export function announcementDiscount(a: { kind: string; title: string; body: string }): string | null {
  if (a.kind !== 'promo') return null;
  for (const sentence of `${a.title}\n${a.body}`.split(/[.!?\n]+/)) {
    const m = DISCOUNT.test(sentence) ? sentence.match(PERCENT) : null;
    if (m) return `−${m[2]}%`;
  }
  return null;
}
