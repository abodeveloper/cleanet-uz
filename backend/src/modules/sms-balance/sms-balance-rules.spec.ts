import {
  canReserve,
  companyBalanceAlert,
  eskizShortfall,
  estimatePromoCost,
  markupFor,
  parseSmsPrice,
  settleDelta,
  smsBillingOf,
  topupBlock,
  withMarkup,
} from './sms-balance-rules';

const cfg = {
  markupPct: 20,
  topupMin: 100000,
  serviceReserve: 300000,
  topupEnabled: true,
};

describe('SMS balansi qoidalari', () => {
  it('ustama: 350 × 1,2 = 420', () => {
    expect(withMarkup(350, 20)).toBe(420);
    expect(
      estimatePromoCost({ parts: 1000, eskizPartPrice: 350, markupPct: 20 }),
    ).toBe(420000);
  });

  it('to‘ldirish: o‘chiq, bekor shartnoma, ruxsatsiz, kichik summa — sabab bilan', () => {
    const base = {
      amount: 150000,
      config: cfg,
      smsAllowed: true,
      contractCancelled: false,
    };
    expect(topupBlock(base)).toBeNull();
    expect(
      topupBlock({ ...base, config: { ...cfg, topupEnabled: false } }),
    ).toBe('disabled');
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

  it('tannarx rejimi: ustama 0; noma’lum qiymat — `included`', () => {
    expect(markupFor('at_cost', 20)).toBe(0);
    expect(markupFor('included', 20)).toBe(20);
    expect(smsBillingOf('at_cost')).toBe('at_cost');
    expect(smsBillingOf(null)).toBe('included');
    expect(smsBillingOf('x')).toBe('included');
  });

  it('`status_by_id` narxi faqat yakuniy holatda (hujjat shakli)', () => {
    expect(
      parseSmsPrice({
        data: {
          status: 'DELIVERED',
          total_price: 230,
          price: 115,
          parts_count: 2,
        },
      }),
    ).toBe(230);
    expect(
      parseSmsPrice({
        data: { status: 'UNDELIVERED', price: 115, parts_count: 2 },
      }),
    ).toBe(230);
    expect(
      parseSmsPrice({ data: { status: 'TRANSMTD', total_price: 0 } }),
    ).toBeNull();
    expect(parseSmsPrice({ data: { status: 'DELIVERED' } })).toBeNull();
    // Hujjat namunasi: DELIVERED, narx 0 — narx hali ma'lum emas (pul qaytmasin).
    expect(
      parseSmsPrice({
        data: { status: 'DELIVERED', price: 0, total_price: 0, parts_count: 1 },
      }),
    ).toBeNull();
    expect(parseSmsPrice(null)).toBeNull();
    expect(parseSmsPrice({ status: 'error' })).toBeNull();
  });

  it('rahbar ogohlantirishi: ketmagan bo‘lsa «tugadi», kam bo‘lsa «kam»', () => {
    expect(companyBalanceAlert({ balance: 50_000, noBalanceToday: 2 })).toBe(
      'empty',
    );
    expect(companyBalanceAlert({ balance: 19_999, noBalanceToday: 0 })).toBe(
      'low',
    );
    expect(
      companyBalanceAlert({ balance: 20_000, noBalanceToday: 0 }),
    ).toBeNull();
  });

  it('Eskiz yetishmovchiligi = zaxira + tannarxdagilar balansi − Eskiz', () => {
    expect(
      eskizShortfall({
        eskiz: 400_000,
        reserve: 300_000,
        atCostTotal: 150_000,
      }),
    ).toBe(50_000);
    expect(
      eskizShortfall({
        eskiz: 500_000,
        reserve: 300_000,
        atCostTotal: 150_000,
      }),
    ).toBe(0);
  });
});
