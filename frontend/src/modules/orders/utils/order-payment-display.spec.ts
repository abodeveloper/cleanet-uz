import { describe, expect, it } from 'vitest';
import {
  resolveOrderPaymentCaption,
  resolveOrderPaymentDisplay,
} from './order-payment-display';

describe('resolveOrderPaymentDisplay', () => {
  it('kechish bilan yopilgan buyurtmani qarz deb ko‘rsatmaydi', () => {
    const payment = resolveOrderPaymentDisplay({
      totalAmount: 100_000,
      paidAmount: 40_000,
      waivedAmount: 60_000,
    });
    expect(payment.remaining).toBe(0);
    expect(payment.state).toBe('paid');
    expect(resolveOrderPaymentCaption(payment)).toEqual({ kind: 'paid' });
  });

  it('faqat kechilganda waived holatini qaytaradi', () => {
    const payment = resolveOrderPaymentDisplay({
      totalAmount: 50_000,
      paidAmount: 0,
      waivedAmount: 50_000,
    });
    expect(payment.state).toBe('waived');
    expect(resolveOrderPaymentCaption(payment)).toEqual({ kind: 'waived' });
  });

  it('qisman to‘lovda qoldiqni ko‘rsatadi', () => {
    const payment = resolveOrderPaymentDisplay({
      totalAmount: 51_280,
      paidAmount: 40_000,
      waivedAmount: 0,
    });
    expect(payment.state).toBe('due');
    expect(payment.remaining).toBe(11_280);
    expect(resolveOrderPaymentCaption(payment)).toEqual({
      kind: 'due',
      remaining: 11_280,
    });
  });

  it('o‘lchamsiz buyurtmani unpriced deb belgilaydi', () => {
    const payment = resolveOrderPaymentDisplay({
      totalAmount: 0,
      paidAmount: 0,
      waivedAmount: 0,
    });
    expect(payment.state).toBe('unpriced');
  });
});
