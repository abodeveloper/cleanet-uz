import { OrderFulfillmentMode, OrderType } from '../enums';
import { businessDateKey, businessHour } from '../utils/business-time.util';
import { computePromisedAt } from '../utils/promise-deadline.util';
import { resolveAllTimings } from './timing-rules';
import {
  isWorkingDate,
  withWorkCalendar,
  workCalendarOf,
} from './work-calendar';

/**
 * Tayyor bo'lish muddati sexning ISH kunlarini sanaydi. Kalendar
 * kiritilmagan korxonada bugungidek har kun sanaladi.
 */
describe('sexning ish kalendari', () => {
  const timings = resolveAllTimings(null); // standart 3, tezkor 1, soat 18
  const sixDays = { workDays: [1, 2, 3, 4, 5, 6], holidays: [] as string[] };
  const at = (iso: string) => new Date(iso);
  const promise = (
    pickedUpAt: string,
    cal: { workDays: number[]; holidays: string[] } | null,
    orderType = OrderType.STANDARD,
    t = timings,
  ) =>
    computePromisedAt(
      {
        orderType,
        fulfillmentMode: OrderFulfillmentMode.WORKSHOP,
        pickedUpAt: at(pickedUpAt),
      },
      t,
      cal,
    )!;

  it('kiritilmagan kalendar — null (har kun sanaladi)', () => {
    expect(workCalendarOf(null)).toBeNull();
    expect(workCalendarOf({ workStart: 540 })).toBeNull();
    expect(workCalendarOf({ workDays: [1, 2, 3, 4, 5] })?.workDays).toEqual([
      1, 2, 3, 4, 5,
    ]);
  });

  it('faqat bayram kiritilgan — haftaning hamma kuni ish kuni', () => {
    const cal = workCalendarOf({
      holidays: [{ date: '2026-03-21', name: 'Navro‘z' }],
    });
    expect(cal?.workDays).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(isWorkingDate(cal, '2026-03-21')).toBe(false);
  });

  it('kalendarsiz — eski xatti-harakat (kalendar kuni)', () => {
    // 2026-03-07 — shanba.
    expect(businessDateKey(promise('2026-03-07T06:00:00Z', null))).toBe(
      '2026-03-10',
    );
  });

  it('yakshanba sanalmaydi: shanba + 3 ish kuni = chorshanba', () => {
    const p = promise('2026-03-07T06:00:00Z', sixDays);
    expect(businessDateKey(p)).toBe('2026-03-11');
    expect(businessHour(p)).toBe(18);
  });

  it('bayram o‘tkazib yuboriladi', () => {
    // 2026-03-19 payshanba + 1 ish kuni; 20 — bayram, 21 — shanba.
    const cal = { workDays: sixDays.workDays, holidays: ['2026-03-20'] };
    const p = promise('2026-03-19T06:00:00Z', cal, OrderType.EXPRESS);
    expect(businessDateKey(p)).toBe('2026-03-21');
  });

  it('o‘sha kuni sozlamasida dam olish kuni olingan gilam — keyingi ish kuni', () => {
    const sameDay = resolveAllTimings({ express_lead_days: 0 });
    // 2026-03-08 — yakshanba.
    const p = promise(
      '2026-03-08T06:00:00Z',
      sixDays,
      OrderType.EXPRESS,
      sameDay,
    );
    expect(businessDateKey(p)).toBe('2026-03-09');
  });

  it('kech olingan va ertasi dam olish — keyingi ish kuniga', () => {
    const sameDay = resolveAllTimings({ express_lead_days: 0 });
    // Shanba 19:00 — shanba 18:00 o'tgan, yakshanba dam, dushanba.
    const p = promise(
      '2026-03-07T14:00:00Z',
      sixDays,
      OrderType.EXPRESS,
      sameDay,
    );
    expect(businessDateKey(p)).toBe('2026-03-09');
  });

  it('kalendarni yozish davomatning boshqa qoidalariga tegmaydi', () => {
    const next = withWorkCalendar(
      { workStart: 480, location: { lat: 1, lng: 2, radius: 100 } },
      {
        workDays: [1, 2, 3, 4, 5],
        holidays: [{ date: '2026-01-01', name: 'Yangi yil' }],
      },
    );
    expect(next.workStart).toBe(480);
    expect(next.location).toEqual({ lat: 1, lng: 2, radius: 100 });
    expect(next.workDays).toEqual([1, 2, 3, 4, 5]);
    expect(next.holidays).toEqual([{ date: '2026-01-01', name: 'Yangi yil' }]);
  });
});
