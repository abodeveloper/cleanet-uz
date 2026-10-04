import { toNumberValue } from '@/lib/number-format';
import { fromDateLocalValue } from '@/lib/format-date';
import type { CompletePaymentFormData } from '../schemas/order.schema';

/**
 * To'lov formasidan (aralash tender qatorlari) backend payloadiga aylantiradi.
 * Yetkazishda yig'ish va ofisda yopishda bir xil ishlatiladi.
 */
export function buildPaymentPayload(data: CompletePaymentFormData) {
  return {
    lines: data.lines
      .filter((l) => (toNumberValue(l.amount) ?? 0) > 0)
      .map((l) => ({
        paymentMethod: l.paymentMethod,
        amount: toNumberValue(l.amount) ?? 0,
        receiptUrl:
          l.paymentMethod !== 'cash' ? l.receiptUrl || undefined : undefined,
        placeId: l.paymentMethod === 'click' ? l.placeId || undefined : undefined,
      })),
    debtDueAt: fromDateLocalValue(data.debtDueAt),
    waiveAmount: toNumberValue(data.waiveAmount ?? '') ?? 0,
    waiveType: data.waiveType || undefined,
    waiveReason: data.waiveReason?.trim() || undefined,
  };
}
