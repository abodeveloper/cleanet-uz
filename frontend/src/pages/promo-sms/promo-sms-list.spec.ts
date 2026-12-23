import { describe, expect, it } from 'vitest';
import type { PromoSmsCampaign } from '@/modules/promo-sms';
import { campaignOutcome, campaignProgress, splitCampaigns } from './promo-sms-list';

const c = (x: Partial<PromoSmsCampaign>) =>
  ({ id: 'x', status: 'sent', total: 0, sent: 0, delivered: 0, cost: null, sendAt: null, ...x }) as PromoSmsCampaign;

describe('SMS xabarnoma ro‘yxati', () => {
  it('ketayotgani birinchi, keyin eng yaqin rejadagi; bekor qilingani tarixda', () => {
    const { active, past } = splitCampaigns([
      c({ id: 'keyin', status: 'scheduled', sendAt: '2026-12-30T05:00:00Z' }),
      c({ id: 'ertaga', status: 'scheduled', sendAt: '2026-12-24T05:00:00Z' }),
      c({ id: 'hozir', status: 'sending', sendAt: '2026-12-31T05:00:00Z' }),
      c({ id: 'bekor', status: 'cancelled' }),
      c({ id: 'eski' }),
    ]);
    expect(active.map((x) => x.id)).toEqual(['hozir', 'ertaga', 'keyin']);
    expect(past.map((x) => x.id)).toEqual(['bekor', 'eski']);
  });

  it('yuborish chizig‘i hamma odamga nisbatan, yetganiga emas', () => {
    expect(campaignProgress({ total: 86, sent: 60 })).toEqual({ total: 86, sent: 60, pct: 70 });
    expect(campaignProgress({ total: 0, sent: 0 }).pct).toBe(0);
  });

  it('natija ketganidan hisoblanadi — natija sahifasi bilan bir xil', () => {
    expect(campaignOutcome(c({ total: 76, sent: 74, delivered: 71, cost: 100 }))).toEqual({
      kind: 'arrived',
      total: 74,
      pct: 96,
    });
  });

  it('hisobot kelmagan bo‘lsa «0 tasiga yetdi» emas; yakunlangach nol — haqiqiy nol', () => {
    expect(campaignOutcome(c({ total: 5, sent: 5 })).kind).toBe('checking');
    expect(campaignOutcome(c({ total: 5, sent: 5, cost: 500 })).kind).toBe('arrived');
  });

  it('bekor qilingan: hech kimga ketmagan bo‘lsa natija yo‘q, yarmi ketgan bo‘lsa bor', () => {
    expect(campaignOutcome(c({ status: 'cancelled', total: 5 })).kind).toBe('none');
    expect(campaignOutcome(c({ status: 'cancelled', total: 5, sent: 2, delivered: 1 })).kind).toBe('arrived');
  });
});
