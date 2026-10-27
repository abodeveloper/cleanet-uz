import { FORECAST_MIN_DAYS, forecast } from './forecast-rules';

/** Hafta kuni naqshi: ish kunlari 10, yakshanba 2. */
const weekly = (days: number, extra = (_i: number) => 0) =>
  Array.from({ length: days }, (_, i) => (i % 7 === 6 ? 2 : 10) + extra(i));

describe('prognoz (Holt-Winters)', () => {
  it('tarix kam — prognoz yo‘q', () => {
    expect(forecast(weekly(FORECAST_MIN_DAYS - 1), 7)).toBeNull();
  });

  it('hamma kun nol — prognoz yo‘q (soxta «0» bermaydi)', () => {
    expect(forecast(new Array(70).fill(0), 7)).toBeNull();
  });

  it('barqaror haftalik naqshni takrorlaydi', () => {
    const f = forecast(weekly(84), 7)!;
    // 84 kun = 12 to‘liq hafta; keyingi hafta yana 6 × 10 + 2.
    expect(f.total(7).value).toBeGreaterThanOrEqual(60);
    expect(f.total(7).value).toBeLessThanOrEqual(64);
    // Yakshanba kuni boshqa kunlardan aniq past.
    expect(f.daily[6]).toBeLessThan(f.daily[0]);
  });

  it('oraliq ufq bilan kengayadi va pastki chegara 0 dan kichik emas', () => {
    const noisy = weekly(84, (i) => ((i * 7919) % 5) - 2);
    const f = forecast(noisy, 30)!;
    const w = f.total(7);
    const m = f.total(30);
    expect(w.low).toBeLessThanOrEqual(w.value);
    expect(w.high).toBeGreaterThanOrEqual(w.value);
    expect(m.high - m.low).toBeGreaterThan(w.high - w.low);
    expect(m.low).toBeGreaterThanOrEqual(0);
  });

  it('kunlik oraliq — nuqtali prognoz atrofida, ufq bilan kengaymaydi', () => {
    const noisy = weekly(84, (i) => ((i * 7919) % 5) - 2);
    const f = forecast(noisy, 30)!;
    const d0 = f.day(0);
    const d20 = f.day(20);
    expect(d0.value).toBe(Math.round(f.daily[0]));
    expect(d0.low).toBeLessThanOrEqual(d0.value);
    expect(d0.high).toBeGreaterThanOrEqual(d0.value);
    expect(
      Math.abs(d20.high - d20.value - (d0.high - d0.value)),
    ).toBeLessThanOrEqual(1);
  });

  it('o‘sish trendini ushlaydi, lekin so‘ndiradi', () => {
    const growing = weekly(84, (i) => i * 0.1);
    const f = forecast(growing, 30)!;
    const lastWeek = growing.slice(-7).reduce((s, v) => s + v, 0);
    expect(f.total(7).value).toBeGreaterThan(lastWeek - 3);
    // Chiziqli cho‘zilganda 30 kun ~ 30 × 0.1 × 30 qo‘shilardi — so‘ndirilgan.
    expect(f.total(30).value).toBeLessThan(lastWeek * (30 / 7) + 40);
  });
});
