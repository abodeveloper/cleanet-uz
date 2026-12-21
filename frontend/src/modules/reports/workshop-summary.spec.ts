import { describe, expect, it } from 'vitest';
import type { WorkforceRow } from './api/analytics.api';
import { workshopSummary } from './workshop-summary';

const row = (p: Partial<WorkforceRow>): WorkforceRow =>
  ({
    earned: '0',
    workCount: '0',
    measureSqm: '0',
    measureKg: '0',
    itemsCounted: 0,
    itemsReturned: 0,
    ordersStored: 0,
    ...p,
  }) as WorkforceRow;

describe('«Tsex xodimi» kartalari', () => {
  it('yuvuvchi va qadoqlovchi qatorlari qo‘shiladi', () => {
    const s = workshopSummary([
      row({ role: 'washer', earned: '100000', workCount: '3.5', measureSqm: '20', itemsCounted: 8, itemsReturned: 2 }),
      row({ role: 'packager', earned: '50000', workCount: '4', measureKg: '3', itemsCounted: 10, ordersStored: 4 }),
    ]);
    expect(s).toEqual({
      workerCount: 2,
      totalPay: '150000.00',
      workShare: '7.50',
      itemsParticipated: 18,
      measureSqm: '20.00',
      measureKg: '3.00',
      // 2 ÷ (18 + 2), o'rtachalar o'rtachasi (10% va 0%) emas.
      avgRewashRate: '10.0',
      ordersStored: 4,
    });
  });

  it('ish yo‘q — nol', () => {
    expect(workshopSummary([]).avgRewashRate).toBe('0.0');
  });
});
