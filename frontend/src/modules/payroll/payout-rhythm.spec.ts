import { readFileSync } from 'fs';
import { join } from 'path';
import { describe, expect, it } from 'vitest';
import {
  isPayoutDue,
  isoWeekdayOfKey,
  nextPayoutDay,
  PAYOUT_RHYTHMS,
} from './payout-rhythm';

/**
 * To'lov ritmi — backend `common/utils/payout-rhythm.util.ts` ning ko'zgusi.
 * Ikkisi ajralib ketsa sozlamalar oynasida ko'rsatilgan «keyingi to'lov»
 * kassirning ro'yxatidan farq qilardi va buni faqat pul berish kuni
 * sezilardi.
 */
describe("to'lov ritmi (web/mobil ko'zgusi)", () => {
  it('kunlik — har kuni', () => {
    expect(isPayoutDue('daily', '2026-09-20')).toBe(true);
  });

  it('haftalik — faqat tanlangan kunda', () => {
    expect(isoWeekdayOfKey('2026-09-21')).toBe(1);
    expect(
      isPayoutDue('weekly', '2026-09-21', { weekday: 1, dayOfMonth: 5 }),
    ).toBe(true);
    expect(
      isPayoutDue('weekly', '2026-09-22', { weekday: 1, dayOfMonth: 5 }),
    ).toBe(false);
  });

  it('oyda ikki marta — 15 va oyning oxirgi kuni', () => {
    expect(isPayoutDue('semi_monthly', '2026-09-15')).toBe(true);
    expect(isPayoutDue('semi_monthly', '2026-09-30')).toBe(true);
    expect(isPayoutDue('semi_monthly', '2026-02-28')).toBe(true);
    expect(isPayoutDue('semi_monthly', '2026-09-29')).toBe(false);
  });

  it('oylik 31-kun qisqa oyda oxirgi kunga qisiladi', () => {
    const s = { weekday: 1, dayOfMonth: 31 };
    expect(isPayoutDue('monthly', '2026-02-28', s)).toBe(true);
    expect(isPayoutDue('monthly', '2026-09-30', s)).toBe(true);
  });

  it('so‘raganda — hech qachon ro‘yxatda emas', () => {
    expect(isPayoutDue('on_demand', '2026-09-05')).toBe(false);
    expect(nextPayoutDay('on_demand', '2026-09-05')).toBeNull();
  });

  it('keyingi to‘lov kuni topiladi (bugun ham bo‘lishi mumkin)', () => {
    const s = { weekday: 1, dayOfMonth: 5 };
    expect(nextPayoutDay('monthly', '2026-09-05', s)).toBe('2026-09-05');
    expect(nextPayoutDay('monthly', '2026-09-06', s)).toBe('2026-10-05');
    expect(nextPayoutDay('daily', '2026-09-06', s)).toBe('2026-09-06');
  });

  it('backend bilan BIR XIL ritmlar ro‘yxati', () => {
    const backend = readFileSync(
      join(__dirname, '../../../../backend/src/common/enums/index.ts'),
      'utf8',
    );
    const block = backend.slice(
      backend.indexOf('export enum PayoutRhythm'),
      backend.indexOf('}', backend.indexOf('export enum PayoutRhythm')),
    );
    for (const rhythm of PAYOUT_RHYTHMS) {
      expect(block).toContain(`'${rhythm}'`);
    }
    // Backendda bor, lekin bu yerda yo'q qiymat — sozlamada tanlab
    // bo'lmaydigan «ko'rinmas» ritm bo'lib qolardi.
    const values = [...block.matchAll(/= '([a-z_]+)'/g)].map((m) => m[1]);
    expect(values.sort()).toEqual([...PAYOUT_RHYTHMS].sort());
  });
});
