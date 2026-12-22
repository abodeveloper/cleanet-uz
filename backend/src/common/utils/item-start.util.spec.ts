import type { ItemPathStep } from './item-path.util';
import { itemStartOf, sortByStart, startView } from './item-start.util';
import {
  buildWorkshopPace,
  subtractWorkMinutes,
  workClockOf,
  workMinutesBetween,
  type PaceJob,
  type PaceSample,
} from './workshop-pace.util';

/** 2026-12-22 — seshanba, 23 — chorshanba, 26 — shanba, 27 — yakshanba. */
const at = (day: number, time: string) =>
  new Date(`2026-12-${day}T${time}:00+05:00`);
const clock = workClockOf({
  workStart: 9 * 60,
  workEnd: 18 * 60,
  workDays: [1, 2, 3, 4, 5, 6],
});
const always = workClockOf({});

const norm = (kind: string, job: PaceJob, minutes: number): PaceSample[] =>
  Array.from({ length: 5 }, (_, i) => ({
    itemId: `${kind}${job}${i}`,
    kind,
    job,
    readyAt: null,
    startedAt: at(18, '10:00'),
    completedAt: new Date(at(18, '10:00').getTime() + minutes * 60_000),
  }));
const samples = ['gilam', 'korpa'].flatMap((k) => [
  ...norm(k, 'wash', 40),
  ...norm(k, 'pack', 15),
]);
const pace = buildWorkshopPace(clock, samples);
const bare = buildWorkshopPace(always, []);

const path = (...kinds: ItemPathStep['kind'][]): ItemPathStep[] =>
  kinds.map((kind, i) => ({ kind, name: null, state: i ? 'next' : 'now' }));
const full = path('wash', 'dry', 'pack');
const now = at(22, '09:10');
const start = (over: Partial<Parameters<typeof itemStartOf>[0]> = {}) =>
  itemStartOf({
    order: { promisedAt: at(23, '18:00') },
    path: full,
    kind: 'gilam',
    pace,
    dryingMinutes: 6 * 60,
    now,
    ...over,
  });

describe('subtractWorkMinutes', () => {
  it('tun va dam olish kunidan sakraydi', () => {
    expect(subtractWorkMinutes(clock, at(23, '09:20'), 40)).toEqual(
      at(22, '17:40'),
    );
    expect(subtractWorkMinutes(clock, at(28, '09:10'), 30)).toEqual(
      at(26, '17:40'),
    );
  });
  it('0 daqiqa ham ish vaqtiga tushadi', () => {
    expect(subtractWorkMinutes(clock, at(23, '03:00'), 0)).toEqual(
      at(22, '18:00'),
    );
    expect(subtractWorkMinutes(always, at(23, '03:00'), 0)).toEqual(
      at(23, '03:00'),
    );
  });
});

describe('subtractWorkMinutes — har xil ish vaqti', () => {
  const night = workClockOf({ workStart: 20 * 60, workEnd: 6 * 60 });
  const daysOnly = workClockOf({ workDays: [1, 2, 3, 4, 5, 6] });

  it('tungi smena: ertalabdan kechagi smenaga o‘tadi', () => {
    expect(subtractWorkMinutes(night, at(23, '05:00'), 60)).toEqual(
      at(23, '04:00'),
    );
    expect(subtractWorkMinutes(night, at(23, '12:00'), 60)).toEqual(
      at(23, '05:00'),
    );
    expect(subtractWorkMinutes(night, at(23, '20:30'), 60)).toEqual(
      at(23, '05:30'),
    );
  });

  it.each([
    ['kunduzgi', clock],
    ['tungi', night],
    ['faqat ish kunlari', daysOnly],
    ['sozlanmagan', always],
  ])('%s: orqaga sanalgan ish oldinga sanalganiga teng', (_, c) => {
    for (const to of [at(23, '03:00'), at(23, '14:30'), at(28, '09:10')]) {
      for (const m of [0, 25, 480, 1500]) {
        expect(workMinutesBetween(c, subtractWorkMinutes(c, to, m), to)).toBe(
          m,
        );
      }
    }
  });
});

describe('itemStartOf', () => {
  it('muddati bir xil: gilam ertaga, 24 soat quriydigan ko‘rpa bugun', () => {
    const carpet = start();
    const quilt = start({ kind: 'korpa', dryingMinutes: 24 * 60 });
    expect(carpet).toMatchObject({ group: 'later', startBy: at(23, '11:05') });
    expect(quilt).toMatchObject({ group: 'today', startBy: at(22, '17:05') });
    expect(startView(quilt, now)).toMatchObject({
      startBy: at(22, '17:00').toISOString(),
      dryingMinutes: 1440,
    });
  });

  it('o‘tib ketgan soat ko‘rsatilmaydi', () => {
    const quilt = start({ kind: 'korpa', dryingMinutes: 24 * 60 });
    expect(startView(quilt, at(22, '17:30'))).toMatchObject({
      startBy: null,
      passed: true,
    });
  });

  it('me‘yor yoki ish vaqti yo‘q — soat aytilmaydi, tartib muddatga qaraydi', () => {
    const s = start({ pace: bare });
    expect(s).toMatchObject({ exact: false, startBy: at(23, '12:00') });
    expect(startView(s, now).startBy).toBeNull();
    expect(start({ pace: buildWorkshopPace(clock, []) }).exact).toBe(false);
  });

  it('ish vaqti yo‘q: ertaga tongda boshlanishi kerak bo‘lgani — bugun', () => {
    expect(start({ pace: bare, dryingMinutes: 12 * 60 }).group).toBe('today');
    expect(start({ pace: bare, dryingMinutes: 8 * 60 }).group).toBe('later');
  });

  it('shoshilinch va muddati o‘tgan hisobdan oldin turadi', () => {
    const order = { promisedAt: at(21, '18:00') };
    expect(start({ order }).group).toBe('overdue');
    expect(start({ order: { ...order, isUrgent: true } }).group).toBe('urgent');
  });

  it('muddati yo‘q — oxirida, muddati bugun — bugun', () => {
    expect(start({ order: {} })).toMatchObject({
      group: 'later',
      startBy: null,
      exact: false,
    });
    expect(start({ order: { promisedAt: at(22, '18:00') } }).group).toBe(
      'today',
    );
  });

  it('tugagan bosqich va o‘tgan quritish sanalmaydi', () => {
    const s = start({
      path: [
        { kind: 'wash', name: null, state: 'done' },
        { kind: 'dry', name: null, state: 'done' },
        { kind: 'pack', name: null, state: 'now' },
      ],
    });
    expect(s).toMatchObject({ startBy: at(23, '17:45'), dryingMinutes: null });
  });

  it('dam olish kunidan keyingi muddat shanbada boshlanadi', () => {
    const s = start({
      order: { promisedAt: at(28, '18:00') },
      dryingMinutes: 24 * 60,
      now: at(26, '10:00'),
    });
    expect(s).toMatchObject({ group: 'today', startBy: at(26, '17:20') });
  });
});

describe('sortByStart', () => {
  const row = (
    id: string,
    order: string,
    dryingMinutes: number,
    over: object = {},
  ) => ({
    shortId: id,
    start: start({ dryingMinutes }),
    order: { id: order, createdAt: at(20, '10:00') },
    ...over,
  });
  const sorted = (rows: ReturnType<typeof row>[]) =>
    sortByStart(rows, (r) => r).map((r) => r.shortId);

  it('ko‘proq quriydigani oldin, buyurtma buyumlari yonma-yon', () => {
    expect(
      sorted([row('1-1', 'a', 240), row('2-1', 'b', 180), row('1-2', 'a', 60)]),
    ).toEqual(['1-1', '1-2', '2-1']);
  });

  it('vaqti teng: tezkor, qayta yuviladigan, keyin eng eski', () => {
    expect(
      sorted([
        row('1-1', 'a', 240),
        row('2-1', 'b', 240, { isRewash: true }),
        row('3-1', 'c', 240, {
          order: { id: 'c', orderType: 'express', createdAt: at(21, '10:00') },
        }),
        row('4-1', 'd', 240, {
          order: { id: 'd', createdAt: at(19, '09:00') },
        }),
      ]),
    ).toEqual(['3-1', '2-1', '4-1', '1-1']);
  });
});
