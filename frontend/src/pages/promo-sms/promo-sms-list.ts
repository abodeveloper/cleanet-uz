import type { PromoSmsCampaign } from '@/modules/promo-sms';

const pct = (part: number, all: number) => (all > 0 ? Math.min(100, Math.round((part / all) * 100)) : 0);

/** Tepada — ketayotgani, keyin eng yaqin rejadagi; qolgani server tartibida (yangisi oldin). */
export function splitCampaigns(list: PromoSmsCampaign[]) {
  const at = (c: PromoSmsCampaign) => (c.status === 'sending' ? -1 : c.sendAt ? Date.parse(c.sendAt) : 0);
  const isActive = (c: PromoSmsCampaign) => c.status === 'sending' || c.status === 'scheduled';
  return {
    active: list.filter(isActive).sort((a, b) => at(a) - at(b)),
    past: list.filter((c) => !isActive(c)),
  };
}

/**
 * Yuborish jarayoni — HAMMA odamdan nechtasiga ketdi. Ilgari chiziq yetganini
 * faqat ketganiga nisbatan ko'rsatardi: endi boshlangan jo'natma tugagandek edi.
 */
export function campaignProgress(c: Pick<PromoSmsCampaign, 'total' | 'sent'>) {
  const total = Math.max(c.total, c.sent);
  return { total, sent: c.sent, pct: pct(c.sent, total) };
}

/**
 * Tugagan jo'natma natijasi. Nisbat — ketganidan (natija sahifasidagi «Ketdi» va
 * foiz bilan bir xil). Hech biri yetgani ma'lum bo'lmasa va narx yakunlanmagan
 * bo'lsa — `checking`: Eskiz hisoboti hali kelmagan.
 */
export function campaignOutcome(
  c: Pick<PromoSmsCampaign, 'status' | 'total' | 'sent' | 'delivered' | 'cost'>,
): { kind: 'none' } | { kind: 'arrived' | 'checking'; total: number; pct: number } {
  if (c.status === 'cancelled' && c.sent === 0) return { kind: 'none' };
  const total = c.sent || c.total;
  if (total === 0) return { kind: 'none' };
  if (c.sent > 0 && c.delivered === 0 && c.cost == null) return { kind: 'checking', total, pct: 0 };
  return { kind: 'arrived', total, pct: pct(c.delivered, total) };
}
