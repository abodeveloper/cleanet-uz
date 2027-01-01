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
  it('so‘rov bo‘lmasa qator yo‘q', () => {
    expect(officeTodo({ selfPayouts: { count: 0, total: '0' } }, t, (h) => h).rows).toEqual([]);
  });
});
