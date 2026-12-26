import {
  replyClockOf,
  replyOpen,
  replyTimes,
  warnLead,
  type ReplyClock,
} from './reply-deadline';

/** Toshkent soati (2026-12-28 — dushanba). */
const at = (day: number, hhmm: string) =>
  new Date(`2026-12-${day}T${hhmm}:00+05:00`);
const clock = (over: Partial<ReplyClock> = {}): ReplyClock => ({
  minutes: 15,
  hours: { open: 540, close: 1080, days: [1, 2, 3, 4, 5, 6] },
  calendar: null,
  ...over,
});
const by = (since: Date, c = clock()) => {
  const { warnAt, replyBy } = replyTimes(since, c);
  return [warnAt, replyBy].map((x) => (x ? new Date(x).getTime() : null));
};

describe('javob muddati — faqat ish vaqtida', () => {
  it('ish vaqtida: 10 daqiqada operator, 15 daqiqada rahbar', () => {
    expect(by(at(28, '14:00'))).toEqual([
      at(28, '14:10').getTime(),
      at(28, '14:15').getTime(),
    ]);
  });

  it('kechasi yozgan — vaqti ertalab ochilganda ketadi', () => {
    expect(by(at(28, '23:30'))[1]).toBe(at(29, '09:15').getTime());
    expect(by(at(29, '03:00'))[1]).toBe(at(29, '09:15').getTime());
  });

  it('yopilishga 10 daqiqa qolganda yozgan — qolgani ertasiga', () => {
    expect(by(at(28, '17:50'))).toEqual([
      at(28, '18:00').getTime(),
      at(29, '09:05').getTime(),
    ]);
  });

  it('dam olish kuni va bayram o‘tkazib yuboriladi', () => {
    // 26-dekabr — shanba, 27 — yakshanba.
    expect(by(at(26, '19:00'))[1]).toBe(at(28, '09:15').getTime());
    const holiday = clock({
      calendar: { workDays: [1, 2, 3, 4, 5, 6, 7], holidays: ['2026-12-28'] },
    });
    expect(by(at(26, '19:00'), holiday)[1]).toBe(at(29, '09:15').getTime());
  });

  it('muddat o‘chiq yoki kutish yo‘q — payt ham yo‘q', () => {
    expect(replyTimes(at(28, '14:00'), clock({ minutes: 0 }))).toEqual({
      warnAt: null,
      replyBy: null,
    });
    expect(replyTimes(null, clock()).replyBy).toBeNull();
  });

  it('ish vaqti kiritilmagan korxona: 9:00–20:00, standart muddat 15 daqiqa', () => {
    const c = replyClockOf({});
    expect(c.minutes).toBe(15);
    expect(by(at(27, '21:00'), c)[1]).toBe(at(28, '09:15').getTime());
    expect(replyOpen(at(27, '03:00'), c)).toBe(false);
    expect(replyOpen(at(27, '12:00'), c)).toBe(true);
    expect(
      replyClockOf({ timingRules: { lead_response_minutes: 0 } }).minutes,
    ).toBe(0);
  });

  it('qisqa muddatda ogohlantirish ham qisqaroq oldin', () => {
    expect([1, 3, 6, 15, 60].map(warnLead)).toEqual([1, 1, 2, 5, 5]);
  });
});
