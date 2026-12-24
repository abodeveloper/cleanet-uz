import { describe, expect, it } from 'vitest';
import type { Promotion } from '@/modules/promotions';
import { promotionWarning, sortLivePromotions } from './promotion-attention';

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

const none = { endsInDays: null, limitLeft: null, unused: null };

describe('promotionWarning', () => {
  it('tugash Toshkent KUNI bilan: 5-dekabr 23:59 — 2 kun qoldi', () => {
    expect(promotionWarning(promo({ endsAt: '2026-12-05T18:59:00Z' }), NOW)).toEqual({ ...none, endsInDays: 2 });
  });

  it('bugun tugaydigani ham, 4 kundan keyingisi yo‘q', () => {
    expect(promotionWarning(promo({ endsAt: '2026-12-03T18:59:00Z' }), NOW)?.endsInDays).toBe(0);
    expect(promotionWarning(promo({ endsAt: '2026-12-07T18:59:00Z' }), NOW)).toBeNull();
  });

  it('kod 2 haftadan ko‘p ishlatilmasa — «hech qachon» va «… dan beri» farqlanadi', () => {
    const old = { createdAt: '2026-10-01T00:00:00Z' };
    expect(promotionWarning(promo({ createdAt: '2026-11-10T00:00:00Z' }), NOW)?.unused).toEqual({ weeks: 3, never: true });
    expect(promotionWarning(promo({ ...old, stats: { lastUsedAt: '2026-11-18T00:00:00Z' } }), NOW)?.unused).toEqual({ weeks: 2, never: false });
    expect(promotionWarning(promo({ ...old, stats: { lastUsedAt: '2026-11-25T00:00:00Z' } }), NOW)).toBeNull();
  });

  it('kech boshlanadigan aksiya boshlanish kunidan sanaladi', () => {
    expect(promotionWarning(promo({ createdAt: '2026-10-01T00:00:00Z', startsAt: '2026-11-25T00:00:00Z' }), NOW)).toBeNull();
  });

  it('bonus va tavsiya «ishlatilmadi» demaydi — ular mijozga o‘zi ko‘rinadi', () => {
    expect(promotionWarning(promo({ kind: 'channel', code: null, createdAt: '2026-09-01T00:00:00Z' }), NOW)).toBeNull();
  });

  it('muddat va limit birga tugasa — BITTA ogohlantirish; faol bo‘lmagan aksiya jim', () => {
    const both = promo({ endsAt: '2026-12-04T18:59:00Z', totalLimit: 10, stats: { used: 8, orders: 8, lastUsedAt: '2026-12-02T00:00:00Z' } });
    expect(promotionWarning(both, NOW)).toEqual({ ...none, endsInDays: 1, limitLeft: 2 });
    expect(promotionWarning({ ...both, status: 'paused' }, NOW)).toBeNull();
  });

  it('ish talab qilgani oldin, boshlanmagani oxirida', () => {
    const list = [
      promo({ id: 'later', status: 'scheduled' }),
      promo({ id: 'ok' }),
      promo({ id: 'unused', createdAt: '2026-10-01T00:00:00Z' }),
      promo({ id: 'ending', endsAt: '2026-12-04T18:59:00Z' }),
    ];
    expect(sortLivePromotions(list, NOW).map((p) => p.id)).toEqual(['ending', 'unused', 'ok', 'later']);
  });
});
