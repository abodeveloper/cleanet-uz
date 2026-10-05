import { MoneyPlaceKind, UserRole } from '../../common/enums';
import type { NotificationMessageKey } from '../notifications/notification-messages';

/** O'tkazma bo'yicha qaysi hodisa haqida xabar. */
export type MoneyTransferNotifyKind = 'pending' | 'confirmed' | 'rejected';

/**
 * Bildirishnoma TURI — mavzu sozlamasi shu bo'yicha topiladi. Literal
 * xarita ataylab (drift-guard matndan qidiradi, chiqimdagi bilan bir xil).
 */
export const MONEY_TRANSFER_NOTIFICATION_TYPES: Record<MoneyTransferNotifyKind, string> = {
  pending: 'money_transfer_pending',
  confirmed: 'money_transfer_confirmed',
  rejected: 'money_transfer_rejected',
};

export const MONEY_TRANSFER_MESSAGE_KEYS: Record<MoneyTransferNotifyKind, NotificationMessageKey> = {
  pending: 'money_transfer_pending',
  confirmed: 'money_transfer_confirmed',
  rejected: 'money_transfer_rejected',
};

/**
 * Kassa nomi — faqat Telegram/push matni uchun (ilovada mijoz o'zi chizadi).
 * Kartada ikkinchi argument — karta NOMI («Humo •1234»), egasi emas.
 */
export function placeLabelUz(kind: MoneyPlaceKind, userName: string | null): string {
  if (kind === MoneyPlaceKind.CARD) return `Karta ${userName ?? ''}`.trim();
  if (kind === MoneyPlaceKind.OWNER_CASH) {
    return userName ? `Rahbar kassasi (${userName})` : 'Rahbar kassasi';
  }
  if (kind === MoneyPlaceKind.BANK) return 'Bank';
  if (kind === MoneyPlaceKind.CLICK) return 'Click';
  return userName ? `${userName} kassasi` : 'Asosiy kassa';
}

export interface TransferAudienceInput {
  toKind: MoneyPlaceKind;
  toUserId: string | null;
  /** Korxonadagi faol xodimlar (rol bilan) — umumiy kassa va rahbar kassasi uchun. */
  staff: { id: string; role: string }[];
  createdById: string | null;
  actorId: string;
}

/**
 * Kimga yuboriladi:
 *
 * - `pending` — pulni QABUL QILA oladiganlarga (oluvchi kassani
 *   boshqaradiganlar, `money-place-rules` bilan bir xil): kassirning
 *   kassasi — o'sha kassir; «Asosiy kassa» — rahbar va kassirlar; rahbar
 *   kassasi — O'SHA rahbar; bank — rahbarlar. Ish aynan ularning oldida turibdi.
 * - `confirmed` / `rejected` — TOPSHIRGAN odamga: «pulim yetib bordimi?»
 *   degan savol uniki.
 *
 * Aktyorning o'zi har doim chiqariladi.
 */
export function moneyTransferRecipients(
  kind: MoneyTransferNotifyKind,
  a: TransferAudienceInput,
): string[] {
  let ids: (string | null)[];
  if (kind !== 'pending') {
    ids = [a.createdById];
  } else if (
    (a.toKind === MoneyPlaceKind.CASH_DRAWER || a.toKind === MoneyPlaceKind.OWNER_CASH) &&
    a.toUserId
  ) {
    // Egali kassa (qo'shimcha kassa yoki rahbarning o'z kassasi) — faqat egasi.
    ids = [a.toUserId];
  } else if (a.toKind === MoneyPlaceKind.CASH_DRAWER) {
    ids = a.staff
      .filter((u) => u.role === UserRole.COMPANY_ADMIN || u.role === UserRole.CASHIER)
      .map((u) => u.id);
  } else {
    ids = a.staff.filter((u) => u.role === UserRole.COMPANY_ADMIN).map((u) => u.id);
  }
  return [...new Set(ids.filter((id): id is string => !!id))].filter((id) => id !== a.actorId);
}
