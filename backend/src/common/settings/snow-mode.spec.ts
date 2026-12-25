import { DEFAULT_SNOW_MODE, isSnowingNow, sanitizeSnowMode } from './snow-mode';

/** Toshkent vaqtidagi lahza. */
const at = (iso: string) => new Date(`${iso}+05:00`);

describe('bayram qori sozlamasi', () => {
  it('sozlanmagan bo‘lsa 25-dekabrdan 5-yanvargacha yog‘adi', () => {
    expect(isSnowingNow(null, at('2026-12-24T23:59:00'))).toBe(false);
    expect(isSnowingNow(null, at('2026-12-25T00:00:00'))).toBe(true);
    expect(isSnowingNow(null, at('2026-12-31T23:59:00'))).toBe(true);
    expect(isSnowingNow(null, at('2027-01-01T00:00:00'))).toBe(true);
    expect(isSnowingNow(null, at('2027-01-05T23:59:00'))).toBe(true);
    expect(isSnowingNow(null, at('2027-01-06T00:00:00'))).toBe(false);
  });

  it('bir yil ichidagi davr va bitta kun ham ishlaydi', () => {
    const jan = { enabled: true, from: '01-10', to: '02-20' };
    expect(isSnowingNow(jan, at('2027-01-09T12:00:00'))).toBe(false);
    expect(isSnowingNow(jan, at('2027-01-10T12:00:00'))).toBe(true);
    expect(isSnowingNow(jan, at('2027-02-21T12:00:00'))).toBe(false);
    const day = { enabled: true, from: '12-31', to: '12-31' };
    expect(isSnowingNow(day, at('2026-12-31T12:00:00'))).toBe(true);
    expect(isSnowingNow(day, at('2027-01-01T12:00:00'))).toBe(false);
  });

  it('o‘chirilgan bo‘lsa davr ichida ham yog‘maydi', () => {
    expect(isSnowingNow({ enabled: false }, at('2026-12-31T12:00:00'))).toBe(
      false,
    );
  });

  it('noto‘g‘ri qiymat odatiyga qaytadi, to‘g‘risi saqlanadi', () => {
    expect(sanitizeSnowMode(undefined)).toEqual(DEFAULT_SNOW_MODE);
    expect(
      sanitizeSnowMode({ enabled: 'ha', from: '13-01', to: '02-30' }),
    ).toEqual(DEFAULT_SNOW_MODE);
    expect(
      sanitizeSnowMode({ enabled: false, from: '12-01', to: '02-29' }),
    ).toEqual({ enabled: false, from: '12-01', to: '02-29' });
  });
});
