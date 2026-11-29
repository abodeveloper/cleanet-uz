import { canReserve, estimatePromoCost, settleDelta, topupBlock, withMarkup } from './sms-balance-rules';

const cfg = { markupPct: 20, topupMin: 100000, serviceReserve: 300000, topupEnabled: true };

describe('SMS balansi qoidalari', () => {
  it('ustama: 350 × 1,2 = 420', () => {
    expect(withMarkup(350, 20)).toBe(420);
    expect(estimatePromoCost({ parts: 1000, eskizPartPrice: 350, markupPct: 20 })).toBe(420000);
  });

  it('to‘ldirish: o‘chiq, bekor shartnoma, ruxsatsiz, kichik summa — sabab bilan', () => {
    const base = { amount: 150000, config: cfg, smsAllowed: true, contractCancelled: false };
    expect(topupBlock(base)).toBeNull();
    expect(topupBlock({ ...base, config: { ...cfg, topupEnabled: false } })).toBe('disabled');
    expect(topupBlock({ ...base, contractCancelled: true })).toBe('cancelled');
    expect(topupBlock({ ...base, smsAllowed: false })).toBe('not_allowed');
    expect(topupBlock({ ...base, amount: 50000 })).toBe('too_small');
  });

  it('band qilish faqat balans yetsa', () => {
    expect(canReserve(100000, 100000)).toBe(true);
    expect(canReserve(99999, 100000)).toBe(false);
    expect(canReserve(100000, 0)).toBe(false);
  });

  it('yakun: band − haqiqiy (qaytim musbat, qo‘shimcha yechim manfiy)', () => {
    expect(settleDelta(100000, 60000)).toBe(40000);
    expect(settleDelta(100000, 120000)).toBe(-20000);
  });
});
