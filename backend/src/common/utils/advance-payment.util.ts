import { isOnlineProvider } from '../payments/online-provider';
import {
  PaymentMethod,
  PaymentStatus,
  PaymentType,
} from '../enums';

/** Advance yozuvlari uchun minimal shakl (entity yoki DTO). */
export type AdvancePaymentLike = {
  id: string;
  type: string;
  status: string;
  amount: string | number;
  paymentMethod: string;
  receiptUrl?: string | null;
  /** Kartaga o'tkazmada — qaysi karta. */
  placeId?: string | null;
  collectedById?: string | null;
  recordedById?: string | null;
  externalProvider?: string | null;
  /** Click Prepare — mijoz to'lovni HOZIR tasdiqlayapti. */
  externalPrepareId?: string | number | null;
  createdAt?: Date | string | null;
};

/**
 * Haqiqatan olingan avans: naqd/qo‘lda Click (PENDING, kassa kutadi —
 * paidAmount allaqachon oshgan) yoki COMPLETED (shu jumladan onlayn
 * Click webhook’dan keyin).
 *
 * Onlayn Click PENDING — hali pul yo‘q, «avans olindi» emas.
 */
export function isSettledAdvance(pay: AdvancePaymentLike): boolean {
  if (pay.type !== PaymentType.ADVANCE) return false;
  if (pay.status === PaymentStatus.COMPLETED) return true;
  if (
    pay.status === PaymentStatus.PENDING &&
    !pay.externalProvider
  ) {
    return true;
  }
  return false;
}

/**
 * `orders.paidAmount` ga kirgan to‘lov: COMPLETED yoki qo‘lda PENDING
 * (onlayn Click PENDING — yo‘q, pul hali kelmagan).
 */
export function isSettledTowardPaid(pay: AdvancePaymentLike): boolean {
  if (pay.status === PaymentStatus.COMPLETED) return true;
  if (pay.status === PaymentStatus.PENDING && !pay.externalProvider) {
    return true;
  }
  return false;
}

/** Kartada «To‘langan / Naqd / Click» uchun usul bo‘yicha yig‘indi. */
export function sumSettledPaidByMethod(payments: AdvancePaymentLike[]): {
  cash: string;
  click: string;
} {
  let cash = 0;
  let click = 0;
  for (const pay of payments) {
    if (!isSettledTowardPaid(pay)) continue;
    const n = Number(pay.amount) || 0;
    if (pay.paymentMethod === PaymentMethod.CASH) cash += n;
    // Kartada naqd bo'lmagan pul bitta qatorda; nomi korxonaning tizimidan olinadi.
    else if (
      pay.paymentMethod === PaymentMethod.CLICK ||
      pay.paymentMethod === PaymentMethod.RAHMAT
    ) {
      click += n;
    }
  }
  return {
    cash: cash.toFixed(2),
    click: click.toFixed(2),
  };
}

/** Click havolasi ochilgan, mijoz hali to‘lamagan (avans yoki yakuniy). */
export function isOnlinePendingClick(
  pay: AdvancePaymentLike,
  type: PaymentType.ADVANCE | PaymentType.ORDER,
): boolean {
  return (
    pay.type === type &&
    pay.status === PaymentStatus.PENDING &&
    isOnlineProvider(pay.externalProvider)
  );
}

/** Click avans havolasi ochilgan, mijoz hali to‘lamagan. */
export function isOnlinePendingAdvance(pay: AdvancePaymentLike): boolean {
  return isOnlinePendingClick(pay, PaymentType.ADVANCE);
}

/** Yakuniy (yetkazish/yopish) Click havolasi — hali to‘lanmagan. */
export function isOnlinePendingOrderPayment(
  pay: AdvancePaymentLike,
): boolean {
  return isOnlinePendingClick(pay, PaymentType.ORDER);
}

export function sumSettledAdvanceTotal(
  payments: AdvancePaymentLike[],
): string {
  return payments
    .filter(isSettledAdvance)
    .reduce((sum, pay) => sum + Number(pay.amount), 0)
    .toFixed(2);
}

export function hasSettledAdvance(payments: AdvancePaymentLike[]): boolean {
  return payments.some(isSettledAdvance);
}

export function findSettledAdvanceCollectedAt(
  payments: AdvancePaymentLike[],
): Date | string | null {
  const adv = payments.find(isSettledAdvance);
  return adv?.createdAt ?? null;
}

/** Kassaga topshirish / tahrir uchun qo‘lda PENDING avans. */
export function findManualPendingAdvance(
  payments: AdvancePaymentLike[],
  userId?: string,
): AdvancePaymentLike | undefined {
  return payments.find(
    (pay) =>
      pay.type === PaymentType.ADVANCE &&
      pay.status === PaymentStatus.PENDING &&
      !pay.externalProvider &&
      (!userId || pay.collectedById === userId),
  );
}

export function findOnlinePendingAdvance(
  payments: AdvancePaymentLike[],
): AdvancePaymentLike | undefined {
  return payments.find(isOnlinePendingAdvance);
}

export function findOnlinePendingOrderPayment(
  payments: AdvancePaymentLike[],
): AdvancePaymentLike | undefined {
  return payments.find(isOnlinePendingOrderPayment);
}

/**
 * Ochiq onlayn Click havolasining HOLATI — ekran shu ikki belgiga qaraydi.
 *
 * - `inProgress` — mijoz to'lovni AYNAN HOZIR tasdiqlayapti (Click Prepare
 *   o'tgan). Faqat shu payt naqd olish ikki marta to'lovga olib kelishi
 *   mumkin, shuning uchun yakunlash oynasi faqat shunda kutadi.
 * - `byCustomer` — havolani mijozning o'zi botdan ochgan (xodim emas).
 *
 * Shunchaki ochilgan havola «to'lov kutilmoqda» EMAS: mijoz botda tugmani
 * bosib, to'lamay qo'yishi odatiy hol. Naqd olinsa yoki buyurtma yopilsa
 * Click Prepare'da `reconcileClickLink` havolani qoldiqqa kichraytiradi
 * yoki yopadi — ortiqcha to'lov bo'lmaydi.
 */
export function onlineClickLinkState(pay: AdvancePaymentLike): {
  inProgress: boolean;
  byCustomer: boolean;
} {
  return {
    inProgress: pay.externalPrepareId != null,
    byCustomer: pay.recordedById == null,
  };
}
