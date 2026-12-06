import {
  canReserve,
  companyBalanceAlert,
  eskizShortfall,
  estimatePromoCost,
  markupFor,
  parseSmsPrice,
  promoServiceKeep,
  promoSpendable,
  PROMO_SERVICE_KEEP,
  quotaAlert,
  servicePayer,
  settleDelta,
  smsBillingOf,
  topupBlock,
  withMarkup,
  ledgerRows,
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
        prepaidTotal: 150_000,
      }),
    ).toBe(50_000);
    expect(
      eskizShortfall({
        eskiz: 500_000,
        reserve: 300_000,
        prepaidTotal: 150_000,
      }),
    ).toBe(0);
  });

  it('ustama: korxonaning o‘z foizi birinchi, bo‘lmasa rejim bo‘yicha', () => {
    expect(markupFor('included', 20, null)).toBe(20);
    expect(markupFor('at_cost', 20, null)).toBe(0);
    expect(markupFor('at_cost', 20, 10)).toBe(10);
    expect(markupFor('included', 20, 0)).toBe(0);
  });

  it('xizmat SMS: avval tekin qism, tugagach balans; tannarxda doim balans', () => {
    expect(servicePayer({ billing: 'included', limit: 300, used: 299 })).toBe(
      'quota',
    );
    expect(servicePayer({ billing: 'included', limit: 300, used: 300 })).toBe(
      'balance',
    );
    // 0 — cheklanmagan tekin qism.
    expect(servicePayer({ billing: 'included', limit: 0, used: 9999 })).toBe(
      'quota',
    );
    expect(servicePayer({ billing: 'at_cost', limit: 0, used: 0 })).toBe(
      'balance',
    );
  });

  it('aksiya xizmat SMS zaxirasini yemaydi', () => {
    expect(canReserve(50_000, 30_000, 20_000)).toBe(true);
    expect(canReserve(50_000, 30_001, 20_000)).toBe(false);
    expect(promoSpendable(50_000, 20_000)).toBe(30_000);
    expect(promoSpendable(10_000, 20_000)).toBe(0);
  });

  it('tekin SMS ogohlantirishi: 80 % dan «near», tugaganda «used», cheklanmaganda yo‘q', () => {
    expect(quotaAlert(239, 300)).toBeNull();
    expect(quotaAlert(240, 300)).toBe('near');
    expect(quotaAlert(300, 300)).toBe('used');
    expect(quotaAlert(5000, 0)).toBeNull();
  });
});

describe('promoServiceKeep', () => {
  const base = {
    off: null,
    groups: ['order'],
    billing: 'included' as const,
    limit: 500,
  };
  it('xizmat SMS balansdan to‘lanishi mumkin — zaxira bor', () => {
    expect(promoServiceKeep(base, true)).toBe(PROMO_SERVICE_KEEP);
    expect(
      promoServiceKeep({ ...base, billing: 'at_cost', limit: 0 }, true),
    ).toBe(PROMO_SERVICE_KEEP);
  });
  it('hamma guruh o‘chiq yoki SMS o‘chiq — pul qotib qolmaydi', () => {
    expect(promoServiceKeep({ ...base, groups: [] }, true)).toBe(0);
    expect(promoServiceKeep({ ...base, off: 'company' }, true)).toBe(0);
  });
  it('korxona hali pul kiritmagan (faqat sovg‘a) — zaxira yo‘q', () => {
    expect(promoServiceKeep(base, false)).toBe(0);
  });
  it('cheklanmagan tekin qism — zaxira kerak emas', () => {
    expect(promoServiceKeep({ ...base, limit: 0 }, true)).toBe(0);
  });
});

describe('ledgerRows — bitta yuborish, bitta qator', () => {
  const at = (h: number) => new Date(Date.UTC(2026, 11, 6, h));
  const e = (
    id: string,
    kind: string,
    amount: number,
    ref: string | null,
    h: number,
  ) => ({
    id,
    kind,
    amount,
    ref,
    note: kind === 'reserve' ? 'SMS xabarnoma' : null,
    at: at(h),
  });

  it('yakunlangan yuborish — sof narx bitta qatorda', () => {
    const rows = ledgerRows([
      e('s1', 'settle', 55, 'c1', 9),
      e('r1', 'reserve', -814, 'c1', 8),
    ]);
    expect(rows).toEqual([
      {
        id: 'r1',
        kind: 'spent',
        amount: -759,
        note: 'SMS xabarnoma',
        at: at(8),
      },
    ]);
  });

  it('hali yakunlanmagani — ushlab turilibdi', () => {
    expect(ledgerRows([e('r2', 'reserve', -370, 'c2', 10)])).toEqual([
      {
        id: 'r2',
        kind: 'held',
        amount: -370,
        note: 'SMS xabarnoma',
        at: at(10),
      },
    ]);
  });

  it('qaytarilgani chiqmaydi, boshqa qatorlar joyida', () => {
    const rows = ledgerRows([
      e('x', 'release', 400, 'c3', 12),
      e('t', 'topup', 50000, null, 11),
      e('y', 'reserve', -400, 'c3', 10),
    ]);
    expect(rows.map((r) => [r.kind, r.amount])).toEqual([['topup', 50000]]);
  });
});
