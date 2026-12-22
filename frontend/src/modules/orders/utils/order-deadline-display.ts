/**
 * Ro'yxat/kartada muddatni EKRANDA qanday ajratish.
 *
 * `effectiveDeadline` filtr/badge uchun bitta sanani tanlaydi — lekin
 * foydalanuvchiga bitta «Muddat» ustunida faqat shu birlashma ko'rsatilsa
 * chalkashlik chiqadi: va'da 18:00 edi, yetkazish 02:27 bo'lib «muddat
 * o'zgardi» deb o'ylaydi. Shu sababli UI ikkala qiymatni ALOHIDA yozadi.
 *
 * Tartib (ochiq): yetkazish reja (agar bor) tepada; va'da pastda.
 * Yopilgan / yetkazilgan: HAQIQIY yetkazish vaqti tepada — reja emas;
 * aks holda «Ertaga» reja bilan «Vaqtida topshirildi» yonma-yon turardi.
 * Joyida yuvishda faqat tashrif (yopilganda ham — ish tugashi tashrif
 * emas; tashrif vaqti tarixda qoladi).
 */

export type DeadlineDisplayKind =
  | 'visit'
  | 'promise'
  /** Ochiq buyurtma TAYYOR bo'lgan payt — tayyor bo'lish muddati bajarilgan. */
  | 'ready'
  | 'delivery'
  | 'delivered';

export type DeadlineDisplayLine = {
  kind: DeadlineDisplayKind;
  at: string;
};

export type DeadlineDisplayOrder = {
  fulfillmentMode?: string | null;
  status?: string | null;
  promisedAt?: string | null;
  originalPromisedAt?: string | null;
  readyAt?: string | null;
  deliveryScheduledAt?: string | null;
  deliveredAt?: string | null;
  completedAt?: string | null;
};

export function resolveDeadlineDisplayLines(
  order: DeadlineDisplayOrder,
): DeadlineDisplayLine[] {
  if (order.fulfillmentMode === 'on_site') {
    return order.promisedAt
      ? [{ kind: 'visit', at: order.promisedAt }]
      : [];
  }

  const closed =
    order.status === 'completed' || order.status === 'cancelled';
  const actualAt = order.deliveredAt || order.completedAt || null;

  if (closed && actualAt) {
    const lines: DeadlineDisplayLine[] = [
      { kind: 'delivered', at: actualAt },
    ];
    // Va'da — solishtirish uchun so'nik iz (badge «vaqtida/kechikib» shu
    // bilan tushunarli); rejalashtirilgan yetkazish esa yashirinadi —
    // u endi kelajak rejasi emas.
    if (order.promisedAt) {
      lines.push({ kind: 'promise', at: order.promisedAt });
    }
    return lines;
  }

  const lines: DeadlineDisplayLine[] = [];
  if (order.deliveryScheduledAt) {
    lines.push({ kind: 'delivery', at: order.deliveryScheduledAt });
  }
  // Tayyor buyurtmada muddat bajarilgan: «Tayyor bo'ldi» qatori, muddat esa
  // so'nik iz. Aks holda ro'yxatda qalin «Tayyor bo'lishi: …» turib, gilam
  // hali tayyor emasdek o'qilardi.
  if (order.readyAt) {
    lines.push({ kind: 'ready', at: order.readyAt });
  }
  if (order.promisedAt) {
    lines.push({ kind: 'promise', at: order.promisedAt });
  }
  return lines;
}
