import { describe, expect, it } from 'vitest';
import { officeTodo } from './office-todo';

const t = (key: string, p?: Record<string, string | number>) => `${key}${p?.count ?? ''}`;

describe('kassirning o‘ziga pul so‘rovi rahbar ro‘yxatida', () => {
  it('birinchi qatorda, «Maosh berish»ga olib boradi', () => {
    const { rows } = officeTodo(
      { selfPayouts: { count: 1, total: '300000' }, payday: { count: 2, total: '5' } },
      t,
      (h) => h,
    );
    expect(rows[0]).toMatchObject({ key: 'selfPayouts', tone: 'red', to: '/payroll/payday' });
  });
  it('xodim olmagan pul «Maosh berish»ga olib boradi', () => {
    expect(officeTodo({ unpaid: 1 }, t, (h) => h).rows).toMatchObject([
      { key: 'unpaid', tone: 'red', to: '/payroll/payday' },
    ]);
  });
  it('kelishilmagan va kutib qolgan naqd «To‘lov qabul qilish»ga olib boradi', () => {
    const { rows } = officeTodo(
      { cashDisputes: 2, handedCash: { count: 1, total: '200' } },
      t,
      (h) => h,
    );
    expect(rows.map((r) => [r.key, r.tone, r.to])).toEqual([
      ['cashDisputes', 'red', '/cash-handover'],
      ['handedCash', 'amber', '/cash-handover'],
    ]);
  });
  it('so‘rov bo‘lmasa qator yo‘q', () => {
    expect(officeTodo({ selfPayouts: { count: 0, total: '0' } }, t, (h) => h).rows).toEqual([]);
  });
});
