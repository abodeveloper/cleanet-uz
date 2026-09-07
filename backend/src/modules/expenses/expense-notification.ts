import type { NotificationMessageKey } from '../notifications/notification-messages';

/** Chiqim bo'yicha qaysi hodisa haqida xabar berilmoqda. */
export type ExpenseNotifyKind = 'pending' | 'approved' | 'rejected';

/**
 * Bildirishnoma TURI (mavzu sozlamasi shu bo'yicha topiladi).
 *
 * Ataylab literal xarita: `\`expense_${kind}\`` deb yozilsa drift-guard uni
 * matndan topa olmaydi va mavzuga bog'lanmagan tur jimgina paydo bo'lardi —
 * bunday tur sozlamalarda ko'rinmaydi va Telegramga umuman ketmaydi.
 */
export const EXPENSE_NOTIFICATION_TYPES: Record<ExpenseNotifyKind, string> = {
  pending: 'expense_pending',
  approved: 'expense_approved',
  rejected: 'expense_rejected',
};

/**
 * Xabar matni kaliti.
 *
 * Cho'ntagidan to'langan chiqimda tasdiqlovchi uchun MUHIM savol qo'shiladi —
 * kimga pul qaytariladi. Shuning uchun kutish xabarining ikki varianti bor.
 */
export function expenseMessageKey(
  kind: ExpenseNotifyKind,
  paidFromPocket: boolean,
): NotificationMessageKey {
  if (kind === 'approved') return 'expense_approved';
  if (kind === 'rejected') return 'expense_rejected';
  return paidFromPocket ? 'expense_pending_employee' : 'expense_pending';
}

export interface ExpenseAudience {
  /** Chiqimni tasdiqlay oladiganlar (`EXPENSE_APPROVE`). */
  approverIds: string[];
  createdById: string | null;
  /** Cho'ntagidan to'lagan xodim (bo'lsa). */
  payerId: string | null;
  /** Hodisani yuzaga keltirgan odam — o'ziga xabar bormaydi. */
  actorId: string | null;
}

/**
 * Kimga yuboriladi.
 *
 * - `pending` — TASDIQLAY OLADIGANLARGA: ish ularning oldida turibdi.
 * - `approved` / `rejected` — chiqimni YOZGAN va CHO'NTAGIDAN TO'LAGAN
 *   xodimga: «pulim qaytadimi?» degan savol aynan ularniki.
 *
 * Aktyorning o'zi har doim chiqariladi — o'z amali haqida xabar olish
 * ro'yxatni foydasiz shovqin bilan to'ldiradi.
 */
export function expenseRecipients(
  kind: ExpenseNotifyKind,
  audience: ExpenseAudience,
): string[] {
  const ids =
    kind === 'pending'
      ? audience.approverIds
      : [audience.createdById, audience.payerId];

  return [...new Set(ids.filter((id): id is string => !!id))].filter(
    (id) => id !== audience.actorId,
  );
}
