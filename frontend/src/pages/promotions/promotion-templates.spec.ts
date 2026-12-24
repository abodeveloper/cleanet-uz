import { describe, expect, it } from 'vitest';
import { codePercentMismatch, codeSuggestions, durationEndKey, promotionMaxSpend, promotionTemplates, seasonOf } from './promotion-templates';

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

  it('band kodga «-2» emas, o‘qiladigan taklif: QISH20 → QISH25, QISH2026', () => {
    const now = new Date('2026-12-02T10:00:00Z');
    expect(codeSuggestions('QISH20', ['qish20'], now)).toEqual(['QISH25', 'QISH2026']);
    // Band takliflar o'tkaziladi.
    expect(codeSuggestions('QISH20', ['QISH20', 'QISH25'], now)).toEqual(['QISH2026', 'QISH30']);
    // Raqamsiz kod — yil qo'shiladi.
    expect(codeSuggestions('SALOM', ['SALOM'], now)).toEqual(['SALOM2026', 'SALOM26']);
    // Koddagi son foizning o'zi — boshqa foiz va'da qilinmaydi.
    expect(codeSuggestions('SALOM15', ['SALOM15'], now, 15)).toEqual(['SALOM2026', 'SALOM2027']);
  });

  it('kod va chegirma foizi mos emasligi aytiladi', () => {
    expect(codePercentMismatch('SALOM15', 'percent', '20')).toBe(15);
    expect(codePercentMismatch('SALOM15', 'percent', '15')).toBeNull();
    expect(codePercentMismatch('SALOM2026', 'percent', '15')).toBeNull();
    expect(codePercentMismatch('SALOM15', 'amount', '20000')).toBeNull();
  });

  it('«1 hafta» — bugun bilan 7 kun, oxirgi kun ham kiradi', () => {
    // Toshkentda 2-dekabr → oxirgi kun 8-dekabr.
    expect(durationEndKey('week', new Date('2026-12-02T10:00:00Z'))).toBe('2026-12-08');
    expect(durationEndKey('none', new Date())).toBeNull();
  });

  it('eng ko‘p xarajat: limit × bitta buyurtmaga eng ko‘pi; chegarasizda null', () => {
    const base = { kind: 'code' as const, rewardType: 'percent' as const, rewardValue: '20', maxDiscount: '100000', totalLimit: '50', referrerRewardAmount: '' };
    expect(promotionMaxSpend(base)).toBe(5_000_000);
    expect(promotionMaxSpend({ ...base, maxDiscount: '' })).toBeNull();
    expect(promotionMaxSpend({ ...base, totalLimit: '' })).toBeNull();
    expect(promotionMaxSpend({ ...base, kind: 'referral', rewardType: 'amount', rewardValue: '20000', referrerRewardAmount: '30000', totalLimit: '10' })).toBe(500_000);
  });
});

describe('durationEndKey', () => {
  const now = new Date('2026-12-24T07:00:00Z');

  it('muddat bugundan, boshlanishi kelajakda bo‘lsa — boshlanish kunidan sanaladi', () => {
    expect(durationEndKey('week', now)).toBe('2026-12-30');
    expect(durationEndKey('week', now, '2027-01-05')).toBe('2027-01-11');
    expect(durationEndKey('week', now, '2026-12-01')).toBe('2026-12-30');
    expect(durationEndKey('none', now, '2027-01-05')).toBeNull();
    // Oy — kalendar bo'yicha, 30 kun emas.
    expect(durationEndKey('month', now)).toBe('2027-01-23');
    expect(durationEndKey('threeMonths', now)).toBe('2027-03-23');
    expect(durationEndKey('month', now, '2027-01-31')).toBe('2027-02-27');
  });
});
