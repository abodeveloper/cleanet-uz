/**
 * Kabinetdagi «Qanday to'laysiz?» ro'yxati — mijoz to'lashdan OLDIN qaysi
 * tizim orqali to'lashini ko'radi (egasi, 2026-12-02: «nima orqali amalga
 * oshirilishi aytilmayapti»). Ro'yxat SERVERDA: yangi tizim (Payme ulanganda)
 * shu yerga qo'shiladi, ilova faqat ko'rsatadi.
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

export function customerPayMethods(input: {
  clickReady: boolean;
}): CustomerPayMethod[] {
  const list: CustomerPayMethod[] = [];
  if (input.clickReady) list.push({ id: 'click', state: 'ready' });
  // Korxonalar uchun Payme checkout hali yo'q — butun Cleanet bo'yicha «tez kunda».
  list.push({ id: 'payme', state: 'soon' });
  return list;
}
