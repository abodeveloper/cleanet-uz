import { readFileSync } from 'fs';
import { join } from 'path';
import { describe, expect, it } from 'vitest';
import {
  isPayoutDue,
  isoWeekdayOfKey,
  nextPayoutDay,
  PAYOUT_RHYTHMS,
  resolvePayoutRhythm,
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

  it('maosh turiga qarab: kunlik — har kuni, oylik — oyda bir marta', () => {
    const base = { planRhythm: null, workOnlyRhythm: 'weekly' as const };
    expect(resolvePayoutRhythm({ ...base, wageType: 'daily' })).toBe('daily');
    expect(resolvePayoutRhythm({ ...base, wageType: 'monthly' })).toBe(
      'monthly',
    );
    // «Faqat ish» — korxona sozlamasidan.
    expect(resolvePayoutRhythm({ ...base, wageType: 'none' })).toBe('weekly');
    // Qo'lda tanlangan istisno ustun, eski «so'raganda» avtomatikka qaytadi.
    expect(
      resolvePayoutRhythm({ ...base, planRhythm: 'monthly', wageType: 'daily' }),
    ).toBe('monthly');
    expect(
      resolvePayoutRhythm({ ...base, planRhythm: 'on_demand', wageType: 'daily' }),
    ).toBe('daily');
  });

  it('keyingi to‘lov kuni topiladi (bugun ham bo‘lishi mumkin)', () => {
    const s = { weekday: 1, dayOfMonth: 5 };
    expect(nextPayoutDay('monthly', '2026-09-05', s)).toBe('2026-09-05');
    expect(nextPayoutDay('monthly', '2026-09-06', s)).toBe('2026-10-05');
    expect(nextPayoutDay('daily', '2026-09-06', s)).toBe('2026-09-06');
  });

  it('tanlov ro‘yxati backenddagi SELECTABLE_PAYOUT_RHYTHMS bilan bir xil', () => {
    const backend = readFileSync(
      join(__dirname, '../../../../backend/src/common/enums/index.ts'),
      'utf8',
    );
    const start = backend.indexOf('export const SELECTABLE_PAYOUT_RHYTHMS');
    const block = backend.slice(start, backend.indexOf('];', start));
    const values = [...block.matchAll(/PayoutRhythm\.([A-Z_]+)/g)].map((m) =>
      m[1]!.toLowerCase(),
    );
    // Ro'yxatda bo'lmagan qiymat — sozlamada tanlab bo'lmaydigan
    // «ko'rinmas» ritm; ortiqchasi — server rad etadigan tanlov.
    expect(values.sort()).toEqual([...PAYOUT_RHYTHMS].sort());
    expect(PAYOUT_RHYTHMS).not.toContain('on_demand' as never);
  });
});
