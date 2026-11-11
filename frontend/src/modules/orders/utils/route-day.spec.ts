import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { groupByRouteDay, routeDayOf } from './route-day';

const now = new Date('2026-10-28T23:40:00+05:00');
const root = resolve(__dirname, '../../../../..');

describe('reys kuni (server `routeDayOf` bilan bir xil holatlar)', () => {
  it('bugun va o‘tgan kunlar — bugungi reys (kechikkan ham)', () => {
    expect(routeDayOf('2026-10-28T14:00:00+05:00', now)).toBe('today');
    expect(routeDayOf('2026-10-25T10:00:00+05:00', now)).toBe('today');
  });
  it('ertaga — «kun davomida» boshi (UTC da hali bugun) ham', () => {
    expect(routeDayOf('2026-10-28T19:00:00.000Z', now, 'day')).toBe('tomorrow');
    expect(routeDayOf('2026-10-29T09:00:00+05:00', now)).toBe('tomorrow');
    // Yarim tundan keyingi aniq vaqt — shu kechaning ishi (reys kuni 04:00 da).
    expect(routeDayOf('2026-10-29T00:05:00+05:00', now)).toBe('today');
  });
  it('keyinroq va vaqtsiz', () => {
    expect(routeDayOf('2026-11-02T10:00:00+05:00', now)).toBe('later');
    expect(routeDayOf(null, now)).toBe('unscheduled');
  });
  it('bo‘limlar tartibi bugun → ertaga → keyinroq → vaqtsiz, ichida kelgan tartib', () => {
    const task = (id: string, at: string | null) => ({ id, pickupScheduledAt: at });
    const groups = groupByRouteDay(
      [
        task('a', null),
        task('b', '2026-10-29T10:00:00+05:00'),
        task('c', '2026-10-28T20:00:00+05:00'),
        task('d', '2026-10-27T09:00:00+05:00'),
      ],
      'pickup',
      now,
    );
    expect(groups.map((g) => [g.day, g.tasks.map((x) => x.id)])).toEqual([
      ['today', ['c', 'd']],
      ['tomorrow', ['b']],
      ['unscheduled', ['a']],
    ]);
  });
  it('server ham reysni shu qoida bilan cheklaydi («Optimal tartib»)', () => {
    const read = (p: string) => readFileSync(resolve(root, p), 'utf8');
    expect(read('backend/src/common/utils/time-window.util.ts')).toMatch(
      /export function routeDayOf[\s\S]*?if \(day <= today\) return 'today'/,
    );
    for (const f of ['order-intake.service.ts', 'order-delivery.service.ts']) {
      expect(read(`backend/src/modules/orders/${f}`)).toMatch(/routeDayOf\([^)]*\)[^;]*=== 'today'/);
    }
  });
});
