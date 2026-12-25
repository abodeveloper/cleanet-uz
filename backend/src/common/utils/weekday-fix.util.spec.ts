import { fixWeekdays } from './weekday-fix.util';

const now = new Date('2026-12-25T07:00:00Z'); // juma

describe('sana yonidagi hafta kuni', () => {
  it.each([
    [
      'To‘lov — **28-dekabr** (yakshanba).',
      'To‘lov — **28-dekabr** (dushanba).',
    ],
    ['26-dekabr, juma kuni', '26-dekabr, shanba kuni'],
    ['Yakshanba, 28-dekabr', 'Dushanba, 28-dekabr'],
    ['1-yanvar (shanba)', '1-yanvar (juma)'],
    ['28-декабр (якшанба)', '28-декабр (душанба)'],
    ['28 декабря (воскресенье)', '28 декабря (понедельник)'],
  ])('%s', (said, want) => expect(fixWeekdays(said, now)).toBe(want));

  it.each([
    '28-dekabr (dushanba)',
    'dushanba kuni kelasiz',
    'har juma kuni 28-dekabrgacha',
    '15-iyul (seshanba)',
    '12 ta buyurtma, juma',
  ])('tegilmaydi: %s', (said) => expect(fixWeekdays(said, now)).toBe(said));
});
