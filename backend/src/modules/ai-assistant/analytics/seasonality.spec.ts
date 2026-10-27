import { season, yearAgo } from './seasonality';
import { judgeRevenue, judgeSalesTrend } from '../health/business-health-rules';
import {
  judgeNetResult,
  moneyWindows,
  type MoneyPeriod,
} from '../health/money-health-rules';
import { PayoutRhythm } from '../../../common/enums';

const rules = { warn: 15, crit: 30 };

describe('mavsum — o‘tgan yilning shu davri bilan', () => {
  it('364 kun orqaga — hafta kuni saqlanadi', () => {
    expect(yearAgo('2026-10-26')).toBe('2025-10-27'); // ikkalasi ham dushanba
  });

  it('o‘tgan yil ham shuncha tushgan — mavsum, topilma yo‘q', () => {
    const s = season({
      cur: 70,
      prev: 100,
      lyCur: 72,
      lyPrev: 100,
      hasYear: true,
    });
    expect(s).toMatchObject({ known: true, lastYearPct: -28, adjustedPct: -2 });
    expect(
      judgeSalesTrend({ orders: 70, prevOrders: 100 }, rules, s),
    ).toBeNull();
  });

  it('o‘tgan yildan ko‘proq tushgan — mavsumdan tashqari qism bilan hukm', () => {
    const s = season({
      cur: 50,
      prev: 100,
      lyCur: 90,
      lyPrev: 100,
      hasYear: true,
    });
    const f = judgeSalesTrend({ orders: 50, prevOrders: 100 }, rules, s)!;
    expect(f.severity).toBe('critical');
    expect(f.facts).toContain(
      'O‘tgan yil shu payt ham 10% kamaygan edi — bu yil odatdagidan 40 punkt ko‘proq tushdi',
    );
  });

  it('o‘tgan yil ma’lumoti yo‘q — «jiddiy» emas va ochiq aytiladi', () => {
    const s = season({
      cur: 50,
      prev: 100,
      lyCur: 0,
      lyPrev: 0,
      hasYear: false,
    });
    const f = judgeRevenue({ revenue: 50, prevRevenue: 100 }, rules, s)!;
    expect(f.severity).toBe('warning');
    expect(f.facts).toContain(
      'O‘tgan yil ma’lumoti yo‘q — bu mavsumiy pasayish bo‘lishi mumkin',
    );
  });

  it('o‘tgan yil davrida namuna kichik — mavsum noma’lum', () => {
    expect(
      season({ cur: 5, prev: 10, lyCur: 2, lyPrev: 4, hasYear: true }),
    ).toEqual({
      known: false,
    });
  });

  it('mavsum uzatilmasa — eski xatti-harakat (chat, testlar)', () => {
    expect(
      judgeSalesTrend({ orders: 50, prevOrders: 100 }, rules)!.severity,
    ).toBe('critical');
  });
});

describe('sof natija — mavsum bilan', () => {
  const w = moneyWindows(PayoutRhythm.WEEKLY, '2026-10-27');
  const p = (revenue: number): MoneyPeriod => ({
    revenue,
    labor: 6_000_000,
    expenses: 3_000_000,
    cashShortage: 0,
    byCategory: {},
  });

  it('tushum mavsumiy tushgan — «ma’lumot» darajasi, sababi aytiladi', () => {
    const s = season(
      { cur: 14, prev: 20, lyCur: 14, lyPrev: 20, hasYear: true },
      1,
    );
    const f = judgeNetResult(p(14_000_000), p(20_000_000), w, s)!;
    expect(f.severity).toBe('info');
    expect(f.facts).toContain(
      'O‘tgan yil shu payt ham 30% kamaygan edi — pasayish mavsumiy',
    );
  });

  it('zarar — mavsum bo‘lsa ham jiddiy', () => {
    const s = season(
      { cur: 8, prev: 20, lyCur: 8, lyPrev: 20, hasYear: true },
      1,
    );
    expect(judgeNetResult(p(8_000_000), p(20_000_000), w, s)!.severity).toBe(
      'critical',
    );
  });

  it('tarix yo‘q — «jiddiy» emas, «mavsumiy bo‘lishi mumkin»', () => {
    const f = judgeNetResult(p(14_000_000), p(20_000_000), w, {
      known: false,
    })!;
    expect(f.severity).toBe('warning');
    expect(f.facts).toContain(
      'O‘tgan yil ma’lumoti yo‘q — bu mavsumiy pasayish bo‘lishi mumkin',
    );
  });
});
