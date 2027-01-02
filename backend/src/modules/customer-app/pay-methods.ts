import type { OnlinePayProvider } from '../../common/payments/online-provider';

/**
 * Kabinetdagi «Qanday to'laysiz?» ro'yxati — mijoz to'lashdan OLDIN qaysi
 * tizim orqali to'lashini ko'radi (egasi, 2026-12-02: «nima orqali amalga
 * oshirilishi aytilmayapti»). Ro'yxat SERVERDA, ilova faqat ko'rsatadi.
 *
 * Rahmat'da ro'yxat YO'Q (`undefined`) — ilova so'ramasdan to'lov sahifasini
 * ochadi: karta, Click va boshqalar o'sha sahifada tanlanadi, bizning oynamiz
 * ikkinchi marta so'ragan bo'lardi (egasi, 2027-01-02: «bitta tugma»).
 *
 * `soon` — Cleanet'da hali ulanmagan tizim: logotip bilan, «Tez kunda»
 * belgisida, bosib bo'lmaydi. Rad etilgan: uni umuman ko'rsatmaslik — egasi
 * mijoz Payme ham kelishini bilib tursin degan.
 */
export type CustomerPayMethodId = 'click' | 'payme';

export interface CustomerPayMethod {
  id: CustomerPayMethodId;
  state: 'ready' | 'soon';
}

export function customerPayMethods(
  provider: OnlinePayProvider | null,
): CustomerPayMethod[] | undefined {
  if (provider === 'rahmat') return undefined;
  const list: CustomerPayMethod[] = [];
  if (provider === 'click') list.push({ id: 'click', state: 'ready' });
  // Korxonalar uchun Payme checkout hali yo'q — butun Cleanet bo'yicha «tez kunda».
  list.push({ id: 'payme', state: 'soon' });
  return list;
}
