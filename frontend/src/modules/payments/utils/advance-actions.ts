/**
 * Avans kartasidagi amallar — web va mobil, haydovchi va sex stoli BITTA
 * qoidadan foydalanadi (ilgari shart to'rt joyda qo'lda takrorlangan edi).
 *
 * Onlayn Click yoqilgan korxonada aralash avans — bitta formada emas,
 * KETMA-KET yoziladigan to'lovlar (Square, Shopify POS, Fresha ham shunday):
 * bitta kirish = bitta usul + bitta summa, keyingisi qolgan summaga.
 * Havola summani band qilib mijozni kutadi, naqd esa darhol tugaydi —
 * shuning uchun ikkalasini bitta formada aralashtirish chalkashtirardi.
 *
 * Onlayn Click o'chiq korxonada «Click» — chek bilan kartaga o'tkazma, u ham
 * darhol tugaydi, ya'ni ikkalasi bitta formada qatorlar bo'lib qoladi.
 */
export type AdvanceDialogMode =
  /** «Naqd | Click» tanlovi (yoki onlayn o'chiq bo'lsa qatorlar formasi). */
  | 'full'
  /** Havola ochiq — faqat naqd qo'shiladi (havola summasi server moslaydi). */
  | 'cashOnly'
  /** Naqd avans kassir tasdig'ini kutmoqda — qolgani faqat Click bilan. */
  | 'clickOnly';

export type AdvanceActionsInput = {
  onlineClick: boolean;
  /** Avans oynasi ochiq (to'g'ri bosqich, buyumlar kiritilgan, huquq bor). */
  window: boolean;
  /** Tasdiqlangan yoki kutilayotgan qo'lda avans bor. */
  hasAdvance: boolean;
  /** Kassir tasdig'ini kutayotgan qo'lda (naqd) avans. */
  pendingAdvance: boolean;
  /** Ochiq onlayn Click avans havolasi. */
  pendingOnlineAdvance: boolean;
  /** Avans uchun qoldiq (`resolveAdvanceRemaining`; narx noma'lum — 0). */
  remaining: number;
  /** Narx hali noma'lum (o'lchanmagan gilam) — avans summasi erkin. */
  pricingIncomplete: boolean;
};

export type AdvanceActions = {
  /** Yangi avans/qo'shimcha to'lov oynasini ochish — `null` = tugma yo'q. */
  open: AdvanceDialogMode | null;
  /** Birinchi avansmi (tugma nomi «Avans qabul qilish») yoki qo'shimcha. */
  first: boolean;
  /** Kutilayotgan qo'lda avansni tahrirlash/bekor qilish. */
  edit: boolean;
};

export function resolveAdvanceActions(input: AdvanceActionsInput): AdvanceActions {
  const edit = input.window && input.pendingAdvance;
  if (!input.window) return { open: null, first: false, edit: false };

  if (!input.onlineClick) {
    // Onlayn o'chiq: bitta forma (naqd + chekli Click qatorlari), bir marta.
    const open = !input.hasAdvance && !input.pendingOnlineAdvance ? 'full' : null;
    return { open, first: true, edit };
  }

  const first = !input.hasAdvance && !input.pendingOnlineAdvance;
  if (input.pendingOnlineAdvance) {
    // Server ikkinchi kutilayotgan qo'lda to'lovni rad etadi — avval
    // tahrirlanadi. Naqd qoldiqdan oshsa havola summasi server moslaydi.
    return { open: input.pendingAdvance ? null : 'cashOnly', first, edit };
  }
  const room = input.pricingIncomplete || input.remaining > 0.01;
  if (!room) return { open: null, first, edit };
  if (input.pendingAdvance) return { open: 'clickOnly', first, edit };
  return { open: 'full', first, edit };
}
