import { PaymentMethod, StaffPenaltyType, UserRole } from '../enums';

/**
 * Click/terminal topshiriqni tekshirishda farq sababi.
 * Firibgarlik → xodim jarimasi; xato/kam to‘lov → mijoz qarzi.
 */
export enum HandoverDisputeReason {
  FRAUD = 'fraud',
  UNDERPAID = 'underpaid',
  WRONG_ENTRY = 'wrong_entry',
  OTHER = 'other',
}

export const HANDOVER_DISPUTE_REASON_VALUES = Object.values(
  HandoverDisputeReason,
) as HandoverDisputeReason[];

/** Farq xodim hisobidan undiriladimi? */
export function disputeChargesEmployee(
  reason: HandoverDisputeReason,
): boolean {
  return (
    reason === HandoverDisputeReason.FRAUD ||
    reason === HandoverDisputeReason.OTHER
  );
}

export function isDigitalPaymentMethod(method: PaymentMethod): boolean {
  return method === PaymentMethod.CLICK || method === PaymentMethod.TERMINAL;
}

/** Tizim jarimasi — qo‘lda katalogga kirmaydi. */
export const DIGITAL_HANDOVER_PENALTY_TYPE =
  StaffPenaltyType.PAYMENT_DISCREPANCY;

/** Qaysi rollar click/terminal yig‘ishi mumkin (jarima oluvchi). */
export const DIGITAL_COLLECTOR_ROLES: UserRole[] = [
  UserRole.DRIVER,
  UserRole.ON_SITE_WASHER,
];
