import { describe, expect, it } from 'vitest';
import { durationEndKey, freeCode, promotionTemplates, seasonOf } from './promotion-templates';

describe('promotion templates', () => {
  it('fasl Toshkent vaqti bilan: 30-noyabr 20:00 UTC — allaqachon dekabr (qish)', () => {
    expect(seasonOf(new Date('2026-11-30T20:00:00Z'))).toBe('winter');
    expect(seasonOf(new Date('2026-04-10T10:00:00Z'))).toBe('spring');
    expect(seasonOf(new Date('2026-07-10T10:00:00Z'))).toBe('summer');
    expect(seasonOf(new Date('2026-10-10T10:00:00Z'))).toBe('autumn');
  });

  it('mavsumiy kod faslga mos, do‘st tavsiyasida mijoz limiti yo‘q', () => {
    const list = promotionTemplates(new Date('2026-12-02T10:00:00Z'));
    expect(list.find((x) => x.id === 'seasonal')!.draft.code).toBe('QISH20');
    expect(list.find((x) => x.id === 'referral')!.draft.perCustomerLimit).toBe('');
    expect(list.at(-1)!.id).toBe('custom');
  });

  it('band kodga raqam qo‘shiladi', () => {
    expect(freeCode('BAHOR20', [])).toBe('BAHOR20');
    expect(freeCode('BAHOR20', ['bahor20', 'BAHOR20-2'])).toBe('BAHOR20-3');
  });

  it('«1 hafta» — bugun bilan 7 kun, oxirgi kun ham kiradi', () => {
    // Toshkentda 2-dekabr → oxirgi kun 8-dekabr.
    expect(durationEndKey('week', new Date('2026-12-02T10:00:00Z'))).toBe('2026-12-08');
    expect(durationEndKey('none', new Date())).toBeNull();
  });
});
