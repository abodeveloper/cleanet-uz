import { parseEskizMonths, smsProfit, type SmsProfitInput } from './sms-profit';

describe('parseEskizMonths', () => {
  it('reads the real 2026-12-07 response shape', () => {
    const m = parseEskizMonths({
      data: [
        {
          year: 2026,
          month: 12,
          ad_parts: 4,
          ad_spent: 1370,
          parts: 24,
          spent: 3795,
          total_parts: 28,
          total_spent: 5165,
        },
        { year: 2026, month: 9, ad_spent: 340, spent: 0, total_parts: 1 },
      ],
    });
    expect(m?.get('2026-12')).toEqual({
      total: 5165,
      ad: 1370,
      service: 3795,
      parts: 28,
    });
    // `total_spent` yo'q — reklama + xizmat.
    expect(m?.get('2026-09')?.total).toBe(340);
    expect(m?.has('2026-10')).toBe(false);
  });

  it('unknown shape is null, empty year is an empty map', () => {
    expect(parseEskizMonths(null)).toBeNull();
    expect(parseEskizMonths({ status: 'error' })).toBeNull();
    expect(parseEskizMonths({ data: [] })?.size).toBe(0);
  });
});

describe('smsProfit', () => {
  const base: SmsProfitInput = {
    charged: 2_310_000,
    chargedEskiz: 1_520_000,
    chargedApprox: false,
    freeParts: 1_320,
    codeParts: 100,
    servicePartPrice: 170,
    eskizTotal: 1_520_000 + 224_400 + 17_000 + 6_800,
    pendingEskiz: 0,
    pendingHeld: 0,
    gift: 40_000,
    clickTopups: 1_000_000,
    clickFeePct: 1.5,
  };

  it('every cost row is subtracted once; net = charged − Eskiz − gift − Click', () => {
    const p = smsProfit(base);
    expect(p).toMatchObject({
      markup: 790_000,
      freeCost: 224_400,
      codesCost: 17_000,
      other: 6_800,
      clickFee: 15_000,
      approx: false,
      clickFeeMissing: false,
    });
    expect(p.net).toBe(
      base.charged - (base.eskizTotal as number) - base.gift - 15_000,
    );
  });

  it('«other» is signed — our estimate above Eskiz shows as a negative row', () => {
    const p = smsProfit({ ...base, eskizTotal: 1_700_000 });
    expect(p.other).toBe(1_700_000 - 1_520_000 - 224_400 - 17_000);
    expect(p.other).toBeLessThan(0);
    expect(p.net).toBe(base.charged - 1_700_000 - base.gift - 15_000);
  });

  it('a loss is a negative number, not clamped', () => {
    const p = smsProfit({
      ...base,
      charged: 0,
      chargedEskiz: 0,
      eskizTotal: 241_400,
      gift: 20_000,
      clickTopups: 0,
    });
    expect(p.net).toBe(-261_400);
    expect(p.markup).toBe(0);
  });

  it('Eskiz unknown: no «other» row, net from our own estimates, ≈', () => {
    const p = smsProfit({ ...base, eskizTotal: null });
    expect(p.other).toBeNull();
    expect(p.net).toBe(790_000 - 224_400 - 17_000 - 40_000 - 15_000);
    expect(p.approx).toBe(true);
  });

  it('unsettled announcements: their Eskiz cost leaves the total, result ≈', () => {
    const p = smsProfit({
      ...base,
      eskizTotal: (base.eskizTotal as number) + 50_000,
      pendingEskiz: 50_000,
      pendingHeld: 60_000,
    });
    expect(p.other).toBe(6_800);
    expect(p.pendingHeld).toBe(60_000);
    expect(p.approx).toBe(true);
  });

  it('Click payments without a fee percent are flagged, not guessed', () => {
    const p = smsProfit({ ...base, clickFeePct: null });
    expect(p.clickFee).toBe(0);
    expect(p.clickFeeMissing).toBe(true);
    expect(
      smsProfit({ ...base, clickFeePct: null, clickTopups: 0 }).clickFeeMissing,
    ).toBe(false);
  });
});
