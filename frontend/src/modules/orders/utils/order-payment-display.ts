/**
 * Buyurtma to'lov holati — ro'yxat/kartada nima ko'rsatish.
 *
 * Formula: qoldiq = jami − to'langan − kechilgan.
 * Chegirma jami ichida; kechish qarzni kamaytiradi, lekin «to'langan» emas.
 *
 * Tuzoq: `remaining === 0` ni to'langan deb olish. Olib kelish kutilayotgan
 * buyurtmada o'lcham yo'q → total=0, paid=0 → remaining=0, lekin pul olinmagan.
 */

const EPS = 0.01;

export type OrderPaymentDisplayState = 'unpriced' | 'due' | 'paid' | 'waived';

export type OrderPaymentAmounts = {
  totalAmount?: string | number | null;
  paidAmount?: string | number | null;
  waivedAmount?: string | number | null;
};

export type OrderPaymentDisplay = {
  total: number;
  paid: number;
  waived: number;
  remaining: number;
  state: OrderPaymentDisplayState;
};

/** Ro'yxat/kartadagi qisqa yozuv — tarjima UI qatlamida. */
export type OrderPaymentCaption =
  | { kind: 'due'; remaining: number }
  | { kind: 'paid' }
  | { kind: 'waived' }
  | { kind: 'unpriced' };

function money(value: string | number | null | undefined): number {
  const n = Number(value ?? 0);
  return Number.isFinite(n) ? n : 0;
}

export function resolveOrderPaymentDisplay(
  order: OrderPaymentAmounts,
): OrderPaymentDisplay {
  const total = money(order.totalAmount);
  const paid = money(order.paidAmount);
  const waived = money(order.waivedAmount);
  const remaining = Math.max(0, total - paid - waived);

  const hasBill = total > EPS;
  const hasPaid = paid > EPS;
  const hasWaived = waived > EPS;

  let state: OrderPaymentDisplayState;
  if (!hasBill && !hasPaid && !hasWaived) {
    state = 'unpriced';
  } else if (remaining > EPS) {
    state = 'due';
  } else if (hasPaid) {
    state = 'paid';
  } else {
    state = 'waived';
  }

  return { total, paid, waived, remaining, state };
}

export function resolveOrderPaymentCaption(
  payment: OrderPaymentDisplay,
): OrderPaymentCaption {
  if (payment.state === 'due') {
    return { kind: 'due', remaining: payment.remaining };
  }
  if (payment.state === 'paid') return { kind: 'paid' };
  if (payment.state === 'waived') return { kind: 'waived' };
  return { kind: 'unpriced' };
}

/**
 * Jadval «Qoldiq» ustuni: sariq faqat haqiqiy qarzda.
 * To'liq to'langanda yashil; kechilgan / hisob yo'q — oddiy.
 */
export function orderPaymentBalanceTextClass(
  state: OrderPaymentDisplayState,
): string {
  if (state === 'due') return 'text-amber-600';
  if (state === 'paid') return 'text-emerald-600';
  return 'text-muted-foreground';
}

/** @deprecated `orderPaymentBalanceTextClass` ishlating */
export function orderPaidAmountTextClass(
  state: OrderPaymentDisplayState,
): string {
  return orderPaymentBalanceTextClass(state);
}
