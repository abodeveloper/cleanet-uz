import { describe, expect, it } from 'vitest';
import { joinLabels, joinSentences, lowerFirst, withRole } from './join-text';

describe('join-text', () => {
  it('yorliqlar vergul bilan, gap ichida kichik harfda', () => {
    expect(joinLabels(['Jamoa rejasi', null, 'Kunlik', '', 'Har m² uchun'])).toBe('Jamoa rejasi, kunlik, har m² uchun');
    expect(joinLabels(['Balans', 'SMS 5 ta', 'Йиғилди'])).toBe('Balans, SMS 5 ta, йиғилди');
    expect(joinLabels([])).toBe('');
  });
  it('to‘liq gaplar nuqta bilan, nuqta ikkilanmaydi', () => {
    expect(joinSentences(['Yopdi: Umid.', false, 'Izoh: yetmadi'])).toBe('Yopdi: Umid. Izoh: yetmadi');
  });
  it('raqam va belgi o‘zgarmaydi', () => {
    expect(lowerFirst('№ 12')).toBe('№ 12');
    expect(lowerFirst('')).toBe('');
  });
  it('ism va lavozim', () => {
    expect(withRole('Umid Qodirov', 'Yuvuvchi')).toBe('Umid Qodirov (Yuvuvchi)');
    expect([withRole(null, 'Yuvuvchi'), withRole('Umid', null), withRole(null, null)]).toEqual(['Yuvuvchi', 'Umid', '']);
  });
});
