import { describe, expect, it } from 'vitest';
import type { Promotion } from '@/modules/promotions';
import { promotionAttention } from './promotion-attention';

const NOW = new Date('2026-12-03T07:00:00Z'); // Toshkent: 3-dekabr 12:00

function promo(over: Partial<Omit<Promotion, 'stats'>> & { stats?: Partial<Promotion['stats']> } = {}): Promotion {
  const { stats, ...rest } = over;
  return {
    id: 'p1',
    name: 'Kuz aksiyasi',
    kind: 'code',
    code: 'KUZ20',
    rewardType: 'percent',
    rewardValue: '20',
    maxDiscount: null,
    minOrderAmount: null,
    startsAt: null,
    endsAt: null,
    totalLimit: null,
    perCustomerLimit: 1,
    newCustomersOnly: false,
    channels: null,
    referrerRewardAmount: null,
    referrerValidDays: null,
    isActive: true,
    createdAt: '2026-12-01T00:00:00Z',
    status: 'active',
    ...rest,
    stats: { orders: 0, completed: 0, discountGiven: 0, used: 0, lastUsedAt: null, ...stats },
  };
}

describe('promotionAttention', () => {
  it('tugash Toshkent KUNI bilan: 5-dekabr 23:59 — 2 kun qoldi', () => {
    const p = promo({ endsAt: '2026-12-05T18:59:00Z' });
    expect(promotionAttention([p], NOW)).toEqual([{ kind: 'ending', promotion: p, daysLeft: 2 }]);
  });

  it('bugun tugaydigani ham, 4 kundan keyingisi yo‘q', () => {
    const today = promo({ id: 'a', endsAt: '2026-12-03T18:59:00Z' });
    const later = promo({ id: 'b', endsAt: '2026-12-07T18:59:00Z' });
    expect(promotionAttention([today, later], NOW).map((x) => x.promotion.id)).toEqual(['a']);
  });

  it('kod 2 haftadan ko‘p ishlatilmasa — «hech qachon» va «… dan beri» farqlanadi', () => {
    const never = promo({ id: 'n', createdAt: '2026-11-10T00:00:00Z' });
    const stale = promo({ id: 's', createdAt: '2026-10-01T00:00:00Z', stats: { lastUsedAt: '2026-11-18T00:00:00Z' } });
    const fresh = promo({ id: 'f', createdAt: '2026-10-01T00:00:00Z', stats: { lastUsedAt: '2026-11-25T00:00:00Z' } });
    expect(promotionAttention([never, stale, fresh], NOW)).toEqual([
      { kind: 'unused', promotion: never, weeks: 3, never: true },
      { kind: 'unused', promotion: stale, weeks: 2, never: false },
    ]);
  });

  it('kech boshlanadigan aksiya boshlanish kunidan sanaladi', () => {
    const p = promo({ createdAt: '2026-10-01T00:00:00Z', startsAt: '2026-11-25T00:00:00Z' });
    expect(promotionAttention([p], NOW)).toEqual([]);
  });

  it('bonus va tavsiya «ishlatilmadi» demaydi — ular mijozga o‘zi ko‘rinadi', () => {
    const p = promo({ kind: 'channel', code: null, createdAt: '2026-09-01T00:00:00Z' });
    expect(promotionAttention([p], NOW)).toEqual([]);
  });

  it('limitning 80% i band — qolgani aytiladi; faol bo‘lmagan aksiya jim', () => {
    const near = promo({ id: 'l', totalLimit: 10, stats: { used: 8, orders: 8, lastUsedAt: '2026-12-02T00:00:00Z' } });
    const paused = promo({ id: 'x', status: 'paused', endsAt: '2026-12-04T18:59:00Z' });
    expect(promotionAttention([near, paused], NOW)).toEqual([{ kind: 'limitNear', promotion: near, left: 2 }]);
  });
});
