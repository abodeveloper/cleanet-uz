import { emptyDay, summarizePeriod } from './business-stats-rules';
import {
  acceptBrief,
  fallbackBrief,
  isWeeklyBriefTime,
  lastFullWeeks,
  numbersGrounded,
  numbersIn,
} from './weekly-brief-rules';

describe('haftalik xulosa', () => {
  it('o‘tgan to‘liq hafta — dushanbadan yakshanbagacha', () => {
    // 2026-10-26 — dushanba.
    expect(lastFullWeeks('2026-10-26')).toEqual({
      week: { from: '2026-10-19', to: '2026-10-25' },
      prev: { from: '2026-10-12', to: '2026-10-18' },
    });
    // Haftaning o‘rtasida ham o‘sha o‘tgan hafta.
    expect(lastFullWeeks('2026-10-29').week).toEqual({
      from: '2026-10-19',
      to: '2026-10-25',
    });
  });

  it('faqat dushanba, eslatma soatidan keyingi 3 soatda', () => {
    expect(isWeeklyBriefTime('2026-10-26', 9, 9)).toBe(true);
    expect(isWeeklyBriefTime('2026-10-26', 12, 9)).toBe(false);
    expect(isWeeklyBriefTime('2026-10-27', 9, 9)).toBe(false);
  });

  it('raqamlarni bir xil shaklga keltiradi', () => {
    expect(
      numbersIn('Tushum 1 240 000 so‘m, vaqt 36,8 soat, 7 kun 12 ta'),
    ).toEqual(['1240000', '36.8', '7', '12']);
  });

  it('ma’lumotda yo‘q raqam — rad etiladi', () => {
    const facts = 'Yangi buyurtmalar: 74 ta (+12%). Tushum: 21 400 000 so‘m';
    expect(numbersGrounded('• Buyurtmalar 74 ta, 12% o‘sdi', facts)).toBe(true);
    expect(numbersGrounded('• Tushum 21 400 000 so‘m', facts)).toBe(true);
    expect(numbersGrounded('• Buyurtmalar 80 ta', facts)).toBe(false);
    // Kichik butun son — matn tuzilishi.
    expect(numbersGrounded('• 3 ta muhim narsa', facts)).toBe(true);
  });

  it('juda qisqa yoki juda uzun javob qabul qilinmaydi', () => {
    expect(acceptBrief('Yaxshi', 'x')).toBe(false);
    expect(acceptBrief('• '.padEnd(1600, 'a'), 'x')).toBe(false);
  });

  it('zaxira matn — menejerga tushum yo‘q', () => {
    const s = summarizePeriod([
      { ...emptyDay('a'), ordersCreated: 10, revenue: 1_000_000 },
    ]);
    expect(fallbackBrief(s, s, [], true)).toContain('Tushum');
    expect(fallbackBrief(s, s, [], false)).not.toContain('Tushum');
    expect(fallbackBrief(s, s, ['Kechikish'], false)).toContain('Kechikish');
  });
});
