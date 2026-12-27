import { describe, expect, it } from 'vitest';
import type { OnSiteTask } from '@/modules/orders';
import type { PendingHandoverPayment } from '@/modules/payments';
import { handoversByPerson } from './handovers-by-person';
import { onSiteDay, onSiteDue } from './on-site-day';

const NOW = Date.parse('2026-12-27T07:00:00Z');
const task = (id: string, at: string | null, extra: Partial<OnSiteTask> = {}) =>
  ({ id, onSiteScheduledAt: at, ...extra }) as OnSiteTask;

describe('joyida yuvuvchining kuni', () => {
  it('hamkasbning ishi o‘ziniki emas; ertangi mijoz bugungi ro‘yxatga kirmaydi', () => {
    const day = onSiteDay(
      {
        working: [task('birovniki', null), task('meniki', null, { isMyWash: true })],
        enRoute: [],
        assigned: [task('kecha', '2026-12-26T09:00:00Z'), task('bugun', '2026-12-27T09:00:00Z'), task('ertaga', '2026-12-28T09:00:00Z'), task('vaqtsiz', null)],
      },
      NOW,
    );
    expect(day.today.map((v) => v.task.id)).toEqual(['meniki', 'kecha', 'bugun', 'vaqtsiz']);
    expect(day.next?.task.id).toBe('meniki');
  });

  it('bugun ish yo‘q, ertaga bor — keyingisi ertangisi', () => {
    const day = onSiteDay({ working: [], enRoute: [], assigned: [task('ertaga', '2026-12-28T09:00:00Z')] }, NOW);
    expect(day.today).toEqual([]);
    expect(day.next?.task.id).toBe('ertaga');
  });

  it('to‘laydigan puli: hisoblanmagan, qolgani, to‘langan', () => {
    expect(onSiteDue(task('a', null, { totalAmount: '0' }))).toBeNull();
    expect(onSiteDue(task('a', null, { totalAmount: '300000', paidAmount: '100000', waivedAmount: '20000' }))).toBe(180000);
    expect(onSiteDue(task('a', null, { totalAmount: '300000', paidAmount: '300000' }))).toBe(0);
  });
});

describe('kassir: kimdan qancha pul olinadi', () => {
  const pay = (id: string | null, amount: string, createdAt: string) =>
    ({ id: amount, amount, createdAt, collectedBy: id ? { id, fullName: id, role: 'driver' } : null }) as PendingHandoverPayment;

  it('har odam bitta qator, ko‘p puli birinchi, eng eski to‘lovi bilan', () => {
    const rows = handoversByPerson([
      pay('Shoxrux', '180000', '2026-12-27T06:00:00Z'),
      pay('Bekzod', '240000', '2026-12-27T05:00:00Z'),
      pay('Bekzod', '100000', '2026-12-26T05:00:00Z'),
      pay(null, '5000', '2026-12-27T05:00:00Z'),
    ]);
    expect(rows.map((r) => [r.name, r.amount, r.count])).toEqual([['Bekzod', 340000, 2], ['Shoxrux', 180000, 1], [null, 5000, 1]]);
    expect(rows[0].oldest).toBe('2026-12-26T05:00:00Z');
  });
});
