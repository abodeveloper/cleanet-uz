import { describe, expect, it } from 'vitest';
import type { HandoverShort, PendingHandoverPayment } from '../api/payments.api';
import { cashStage, ownerCashFacts } from './cash-in-hand';

const short = (over: Partial<HandoverShort>) =>
  ({ id: 's', answer: null, decision: null, ...over }) as HandoverShort;
const pay = (over: Partial<PendingHandoverPayment>) =>
  ({ id: 'p', amount: '100', paymentMethod: 'cash', ...over }) as PendingHandoverPayment;

describe('yig‘ilgan naqd qaysi bosqichda', () => {
  it('oddiy, topshirilgan va Click', () => {
    expect(cashStage(pay({}))).toBe('hand');
    expect(cashStage(pay({ handedOverAt: '2027-01-02T10:00:00Z' }))).toBe('handed');
    expect(cashStage(pay({ paymentMethod: 'click' }))).toBe('digital');
  });
  it('kam qabul: javob → rahbar → kassir', () => {
    expect(cashStage(pay({ short: short({}) }))).toBe('answer');
    expect(cashStage(pay({ short: short({ answer: 'disputed' }) }))).toBe('disputed');
    expect(cashStage(pay({ short: short({ answer: 'disputed', decision: 'cashier' }) }))).toBe('atCashier');
  });
  it('rozi bo‘lgan yoki rahbar xodimda degan pul yana topshiriladi', () => {
    expect(cashStage(pay({ short: short({ answer: 'agreed' }) }))).toBe('hand');
    expect(cashStage(pay({ short: short({ answer: 'disputed', decision: 'worker' }) }))).toBe('hand');
  });
});

describe('rahbar ro‘yxati', () => {
  const now = Date.parse('2027-01-02T12:00:00Z');
  it('bir soatdan oshgan topshirish va bahs sanaladi, yangisi — yo‘q', () => {
    const facts = ownerCashFacts(
      [
        pay({ id: 'a', handedOverAt: '2027-01-02T10:00:00Z', collectedBy: { id: 'd1', fullName: 'A' } }),
        pay({ id: 'b', handedOverAt: '2027-01-02T10:30:00Z', collectedBy: { id: 'd1', fullName: 'A' } }),
        pay({ id: 'c', handedOverAt: '2027-01-02T11:50:00Z', collectedBy: { id: 'd2', fullName: 'B' } }),
        pay({ id: 'd', short: short({ answer: 'disputed' }) }),
      ],
      now,
    );
    expect(facts).toEqual({ cashDisputes: 1, handedCash: { count: 1, total: '200' } });
  });
});
