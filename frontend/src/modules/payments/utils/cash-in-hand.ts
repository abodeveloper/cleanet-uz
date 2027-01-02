import type { PendingHandoverPayment } from '../api/payments.api';

/**
 * Xodim yig'gan, kassir hali qabul qilmagan to'lov qaysi bosqichda.
 * `hand` — xodim qo'lida; `handed` — «Topshirdim» bosilgan; qolgan uchtasi —
 * kassir kam qabul qilgan pul: `answer` xodim javobini, `disputed` rahbar
 * qarorini, `atCashier` kassir qabulini kutadi.
 */
export type CashStage = 'digital' | 'hand' | 'handed' | 'answer' | 'disputed' | 'atCashier';

export function cashStage(p: PendingHandoverPayment): CashStage {
  if (p.paymentMethod !== 'cash') return 'digital';
  const s = p.short;
  if (s?.decision === 'cashier') return 'atCashier';
  // Rozi bo'lgan yoki rahbar «xodimda» degan pul — yana oddiy qo'ldagi pul.
  if (s && s.decision !== 'worker' && s.answer !== 'agreed') return s.answer ?? 'answer';
  return p.handedOverAt ? 'handed' : 'hand';
}

export const inStage = (payments: PendingHandoverPayment[], ...stages: CashStage[]) =>
  payments.filter((p) => stages.includes(cashStage(p)));

export const sumAmount = (payments: PendingHandoverPayment[]) =>
  payments.reduce((n, p) => n + Number(p.amount), 0);

const people = (payments: PendingHandoverPayment[]) =>
  new Set(payments.map((p) => p.collectedBy?.id ?? p.id)).size;

/** Kassirga shuncha vaqt beriladi; undan keyin rahbar ro'yxatiga chiqadi. */
const HANDED_WAIT_MS = 60 * 60_000;

/** Rahbarning «Hal qilish kerak» ro'yxati uchun ikki son. */
export function ownerCashFacts(payments: PendingHandoverPayment[], now: number) {
  const late = inStage(payments, 'handed').filter(
    (p) => now - new Date(p.handedOverAt ?? now).getTime() > HANDED_WAIT_MS,
  );
  return {
    cashDisputes: inStage(payments, 'disputed').length,
    handedCash: { count: people(late), total: String(sumAmount(late)) },
  };
}
