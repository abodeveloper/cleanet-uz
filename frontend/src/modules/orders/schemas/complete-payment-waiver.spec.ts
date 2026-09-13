import { describe, expect, it } from 'vitest';
import { makeCompletePaymentSchema } from '../schemas/order.schema';

describe('makeCompletePaymentSchema — kechish turi', () => {
  const base = {
    lines: [{ paymentMethod: 'cash' as const, amount: '10000' }],
  };

  it('limit ichida tur majburiy emas', () => {
    const schema = makeCompletePaymentSchema(5000);
    const result = schema.safeParse({
      ...base,
      waiveAmount: '1837.5',
    });
    expect(result.success).toBe(true);
  });

  it('limitdan ortiq tur majburiy', () => {
    const schema = makeCompletePaymentSchema(5000);
    const missing = schema.safeParse({
      ...base,
      waiveAmount: '6000',
    });
    expect(missing.success).toBe(false);
    if (!missing.success) {
      expect(missing.error.issues.some((i) => i.path.includes('waiveType'))).toBe(
        true,
      );
    }

    const ok = schema.safeParse({
      ...base,
      waiveAmount: '6000',
      waiveType: 'goodwill',
    });
    expect(ok.success).toBe(true);
  });
});
