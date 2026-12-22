import {
  forecastDayOf,
  forecastDays,
  forecastLine,
  roomTodayOf,
  usualPerDay,
  type ForecastItem,
} from './workshop-forecast';

const calendar = { workDays: [1, 2, 3, 4, 5, 6], holidays: [] };
const at = (day: number, time = '18:00') =>
  new Date(`2026-12-${day}T${time}:00+05:00`);
const many = (
  day: number,
  count: number,
  over: Partial<ForecastItem> = {},
): ForecastItem[] =>
  Array.from({ length: count }, () => ({
    day,
    kindName: 'Gilam',
    canToday: true,
    ...over,
  }));

describe('usualPerDay', () => {
  it('10 kundan kam bo‘lsa aytilmaydi', () => {
    expect(usualPerDay(Array(9).fill(6))).toBeNull();
    expect(usualPerDay([...Array(9).fill(6), 0, 0])).toBeNull();
  });
  it('mediana: bitta katta kun odatni o‘zgartirmaydi', () => {
    expect(usualPerDay([...Array(9).fill(6), 40])).toBe(6);
  });
});

describe('forecastDays va forecastDayOf', () => {
  // 25-dekabr 2026 — juma.
  const days = forecastDays(calendar, '2026-12-25');

  it('yakshanba ustun emas', () => {
    expect(days).toEqual([
      '2026-12-25',
      '2026-12-26',
      '2026-12-28',
      '2026-12-29',
    ]);
  });

  it('muddati o‘tgani bugun, yakshanbaniki shanba, uzoqdagisi kirmaydi', () => {
    const of = (d: Date) => forecastDayOf(d, days, calendar);
    expect(of(at(20))).toBe(0);
    expect(of(at(25))).toBe(0);
    expect(of(at(27))).toBe(1);
    expect(of(at(28))).toBe(2);
    expect(of(at(30))).toBeNull();
  });

  it('ish kunlari kiritilmagan — hamma kun', () => {
    expect(forecastDays(null, '2026-12-26')[1]).toBe('2026-12-27');
  });
});

describe('roomTodayOf: bugun yana nechta sig‘adi', () => {
  const clock = { hours: { start: 540, end: 1080 }, calendar };
  // 23-dekabr — chorshanba, 27-dekabr — yakshanba.
  const room = (
    now: Date,
    done = 0,
    c = clock as Parameters<typeof roomTodayOf>[0],
  ) => roomTodayOf(c, now, 6, done);

  it('kunning qolgan qismiga: ertalab 6, tushda 3, ishdan keyin 0', () => {
    expect(room(at(23, '08:00'))).toBe(6);
    expect(room(at(23, '13:30'))).toBe(3);
    expect(room(at(23, '19:00'))).toBe(0);
  });
  it('bugun chiqqani ayriladi, dam olish kuni 0', () => {
    expect(room(at(23, '08:00'), 5)).toBe(1);
    expect(room(at(23, '08:00'), 9)).toBe(0);
    expect(room(at(27, '10:00'))).toBe(0);
  });
  it('ish vaqti kiritilmagan — noma’lum', () => {
    expect(
      room(at(23, '19:00'), 0, { hours: null, calendar: null }),
    ).toBeNull();
  });
});

describe('forecastLine', () => {
  it('ortiqchasi bugungi bo‘sh vaqtga sig‘adi', () => {
    const { counts, warning } = forecastLine(
      [...many(0, 4), ...many(1, 8), ...many(2, 5)],
      6,
      6,
    );
    expect(counts).toEqual([4, 8, 5, 0]);
    expect(warning).toEqual({
      day: 1,
      count: 8,
      excess: 2,
      kindName: 'Gilam',
      advice: 'today',
    });
  });

  it('bugun vaqt qolmagan yoki quritish sig‘maydi — va’da berilmaydi', () => {
    const items = [...many(0, 4), ...many(1, 8)];
    expect(forecastLine(items, 6, 5).warning?.advice).toBe('full');
    expect(
      forecastLine(
        [...many(0, 1), ...many(1, 7, { canToday: false }), ...many(1, 1)],
        6,
        6,
      ).warning?.advice,
    ).toBe('full');
  });

  it('keyingi kunniki — oldingi kunlarning bo‘sh joyiga', () => {
    const items = [...many(0, 6), ...many(1, 4), ...many(2, 8)];
    expect(forecastLine(items, 6, 6).warning).toMatchObject({
      day: 2,
      excess: 2,
      advice: 'earlier',
    });
    expect(
      forecastLine([...many(1, 6), ...many(2, 8)], 6, 0).warning?.advice,
    ).toBe('full');
  });

  it('bugun qancha vaqt qolgani noma’lum — «ulguradi» deyilmaydi', () => {
    expect(forecastLine(many(1, 8), 6, null).warning?.advice).toBe('start');
    // Bugungi vaqt noma'lum, ertangi bo'sh joy esa ma'lum.
    expect(
      forecastLine([...many(1, 4), ...many(2, 8)], 6, null).warning?.advice,
    ).toBe('earlier');
  });

  it('turlar aralash — nomi aytilmaydi', () => {
    expect(
      forecastLine([...many(1, 5), ...many(1, 3, { kindName: 'Ko‘rpa' })], 6, 6)
        .warning?.kindName,
    ).toBeNull();
  });

  it('odatdagi son noma’lum yoki oshmagan — ogohlantirish yo‘q', () => {
    expect(forecastLine(many(1, 8), null, 0).warning).toBeNull();
    expect(forecastLine(many(1, 6), 6, 6).warning).toBeNull();
    // Bugungi ortiqcha «Qaror kerak» da buyurtmalar bilan aytiladi.
    expect(forecastLine(many(0, 9), 6, 6).warning).toBeNull();
  });
});
