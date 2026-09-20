import { businessDayEdge } from './date-range.util';

/**
 * Guard: ish haqi davri chegarasi BIZNES MINTAQASIDA (Toshkent, UTC+5).
 *
 * Ilgari `parsePeriod` mijozdan kelgan `2026-09-19T23:59:59` satrini
 * `new Date()` bilan o'qirdi. Jarayon UTC da ishlagani uchun
 * (`timezone.setup.ts`) chegara Toshkent yarim tuniga emas, ERTALABKI 05:00
 * ga tushardi:
 *  - 1-sentabr 00:00–05:00 dagi ish davrga kirmasdi;
 *  - 20-sentabr 00:00–05:00 dagi ish «19 gacha» yopilgan davrga kirardi;
 *  - SALARY chiqimi (`spentAt = to`) bir kun keyinga yozilardi;
 *  - ekranda davr oxiri bir kun oldinga surilib ko'rinardi.
 */
describe('businessDayEdge — davr chegarasi Toshkent kuni bo‘yicha', () => {
  it('kalendar kuni: 00:00 va 23:59:59.999 (Toshkent)', () => {
    expect(businessDayEdge('2026-09-01', 'start')?.toISOString()).toBe(
      '2026-08-31T19:00:00.000Z',
    );
    expect(businessDayEdge('2026-09-19', 'end')?.toISOString()).toBe(
      '2026-09-19T18:59:59.999Z',
    );
  });

  it('eski mijozning mintaqasiz satri ham SHU kunga tushadi', () => {
    // Aynan shu shakl davrni 5 soatga surib yuborgan edi.
    expect(businessDayEdge('2026-09-19T23:59:59', 'end')?.toISOString()).toBe(
      '2026-09-19T18:59:59.999Z',
    );
    expect(businessDayEdge('2026-09-01T00:00:00', 'start')?.toISOString()).toBe(
      '2026-08-31T19:00:00.000Z',
    );
  });

  it('haqiqiy instant Toshkent kuniga o‘tkaziladi', () => {
    // 2026-08-31 19:00Z = Toshkentda 1-sentabr 00:00 → kun = 1-sentabr.
    expect(businessDayEdge('2026-08-31T19:00:00.000Z', 'end')?.toISOString())
      .toBe('2026-09-01T18:59:59.999Z');
    // Date ob'ekti ham xuddi shunday.
    expect(
      businessDayEdge(new Date('2026-08-31T19:00:00.000Z'), 'start')
        ?.toISOString(),
    ).toBe('2026-08-31T19:00:00.000Z');
  });

  it('chegara 5 soatga surilmaydi — kun oxiri ertangi kunga o‘tmaydi', () => {
    const end = businessDayEdge('2026-09-19', 'end')!;
    const tashkent = new Date(end.getTime() + 5 * 60 * 60 * 1000);
    expect(tashkent.getUTCDate()).toBe(19);
    expect(tashkent.getUTCHours()).toBe(23);
  });

  it('yaroqsiz qiymat — null', () => {
    expect(businessDayEdge('salom', 'start')).toBeNull();
    expect(businessDayEdge(new Date('x'), 'end')).toBeNull();
  });
});
